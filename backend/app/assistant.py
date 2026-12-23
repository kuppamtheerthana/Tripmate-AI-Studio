from __future__ import annotations

import json
import math
from datetime import datetime, timedelta, timezone

from .budget import calculate_budget_breakdown
from .llm import generate_structured_output
from .schemas import AssistantUpdateOutput, TravelPlan, TripChatRequest, TripChatResponse


def _date_offset(start_date: str, offset: int) -> str:
    try:
        base = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        return (base + timedelta(days=offset)).strftime("%Y-%m-%d")
    except ValueError:
        return start_date


async def run_assistant_update(req: TripChatRequest) -> TripChatResponse:
    """Apply natural-language edits to an existing TravelPlan via Groq/LangChain (+ Gemini fallback)."""
    current = req.currentPlan
    recent_history = "\n".join(
        f'{"User" if m.role == "user" else "Assistant"}: {m.content}'
        for m in req.history[-6:]
    )

    compact_plan = {
        "title": current.title,
        "destination": current.destination,
        "country": current.country,
        "origin": current.origin,
        "startDate": current.startDate,
        "endDate": current.endDate,
        "days": current.days,
        "travelers": current.travelers,
        "budgetTarget": current.budgetTarget,
        "preferences": current.preferences,
        "selectedFlightId": current.selectedFlightId,
        "selectedHotelId": current.selectedHotelId,
        "flights": [f.model_dump(by_alias=True) for f in current.flights],
        "hotels": [h.model_dump(by_alias=True) for h in current.hotels],
        "itinerary": [d.model_dump(by_alias=True) for d in current.itinerary],
        "budgetTotal": current.budget.total,
        "travelTips": current.travelTips,
    }

    data, _ = await generate_structured_output(
        system_instruction=(
            "You are the TripMate AI conversational travel planner assistant. When the user asks "
            "to modify the current trip (reduce budget, cheaper hotels, add attractions, change days, "
            "family-friendly pacing), ACTUALLY MODIFY the structured travel plan directly and summarize "
            "exact changes. If they ask a general question without modifying the plan, set "
            "shouldUpdatePlan=false and keep the itinerary intact."
        ),
        user_prompt=(
            f"Recent Conversation:\n{recent_history or 'None yet.'}\n\n"
            f"Current Travel Plan (JSON):\n{json.dumps(compact_plan)}\n\n"
            f'User Message: "{req.message}"\n\n'
            f"Instructions:\n"
            f"- Keep coordinates valid and near {current.destination}.\n"
            f"- Keep unique ids for hotels and flights.\n"
            f"- If adding days, continue dates from {current.startDate}. If shortening, trim cleanly.\n"
            "- If reducing budget or asking for cheaper hotels, select or add a lower-cost hotel.\n"
            "- Provide 2-4 crisp strings in changesSummary describing what changed."
        ),
        schema_model=AssistantUpdateOutput,
        temperature=0.25,
    )

    if not data.shouldUpdatePlan:
        return TripChatResponse(
            reply=data.reply,
            changesSummary=data.changesSummary,
            updatedPlan=current,
        )

    days = max(1, min(14, int(data.days or len(data.itinerary) or current.days)))
    travelers = max(1, min(12, int(data.travelers or current.travelers)))
    budget_target = float(max(400, round(data.budgetTarget or current.budgetTarget)))
    nights = max(1, days - 1)
    rooms = max(1, math.ceil(travelers / 2))

    raw_hotels = data.hotels or current.hotels
    updated_hotels = [
        h.model_copy(
            update={
                "pricePerNight": max(40, round(h.pricePerNight)),
                "totalPrice": max(40, round(h.pricePerNight)) * nights * rooms,
            }
        )
        for h in raw_hotels
    ]

    raw_itinerary = (data.itinerary or current.itinerary)[:days]
    normalized_itinerary = []
    for idx, day in enumerate(raw_itinerary):
        sum_pp = sum(max(0.0, a.estimatedCost or 0.0) for a in day.activities)
        normalized_itinerary.append(
            day.model_copy(
                update={
                    "day": idx + 1,
                    "date": _date_offset(current.startDate, idx),
                    "dailyCost": round(sum_pp * travelers),
                }
            )
        )

    selected_flight = (
        next((f for f in current.flights if f.id == data.selectedFlightId), None)
        or next((f for f in current.flights if f.id == current.selectedFlightId), None)
        or (current.flights[0] if current.flights else None)
    )
    selected_hotel = (
        next((h for h in updated_hotels if h.id == data.selectedHotelId), None)
        or next((h for h in updated_hotels if h.id == current.selectedHotelId), None)
        or (updated_hotels[0] if updated_hotels else None)
    )

    updated_budget = calculate_budget_breakdown(
        travelers=travelers,
        days=days,
        budget_target=budget_target,
        selected_flight=selected_flight,
        selected_hotel=selected_hotel,
        itinerary=normalized_itinerary,
        savings_tips=current.budget.savingsTips,
    )

    updated_plan: TravelPlan = current.model_copy(
        update={
            "title": data.title or current.title,
            "days": days,
            "endDate": _date_offset(current.startDate, days - 1),
            "travelers": travelers,
            "budgetTarget": budget_target,
            "preferences": data.preferences or current.preferences,
            "selectedFlightId": selected_flight.id if selected_flight else current.selectedFlightId,
            "selectedHotelId": selected_hotel.id if selected_hotel else current.selectedHotelId,
            "hotels": updated_hotels,
            "itinerary": normalized_itinerary,
            "budget": updated_budget,
            "travelTips": data.travelTips or current.travelTips,
            "optimizationNotes": data.optimizationNotes or current.optimizationNotes,
        }
    )

    return TripChatResponse(
        reply=data.reply,
        changesSummary=data.changesSummary,
        updatedPlan=updated_plan,
    )
