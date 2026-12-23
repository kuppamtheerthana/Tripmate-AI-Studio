from __future__ import annotations

import math

from .schemas import BudgetBreakdown, FlightOption, HotelOption, ItineraryDay


def calculate_budget_breakdown(
    *,
    travelers: int,
    days: int,
    budget_target: float,
    selected_flight: FlightOption | None,
    selected_hotel: HotelOption | None,
    itinerary: list[ItineraryDay],
    savings_tips: list[str] | None = None,
) -> BudgetBreakdown:
    """Deterministic trip expense calculation mirroring src/server/agents/graph.ts."""
    safe_travelers = max(1, travelers)
    safe_days = max(1, days)
    nights = max(1, safe_days - 1)
    rooms = max(1, math.ceil(safe_travelers / 2))

    flight_pp = selected_flight.pricePerPerson if selected_flight else 450.0
    hotel_ppn = selected_hotel.pricePerNight if selected_hotel else 140.0

    transportation = round(flight_pp * safe_travelers)
    accommodation = round(hotel_ppn * nights * rooms)

    itinerary_activity_sum = 0.0
    food_sum = 0.0
    for day in itinerary:
        for act in day.activities:
            cat = (act.category or "").lower()
            cost = max(0.0, act.estimatedCost or 0.0) * safe_travelers
            if any(k in cat for k in ("food", "dining", "cafe", "culinary")):
                food_sum += cost
            else:
                itinerary_activity_sum += cost

    tier = selected_hotel.tier if selected_hotel else "Mid-Range"
    base_daily_food = (
        95 if tier == "Luxury" else 68 if tier == "Boutique" else 34 if tier == "Budget" else 52
    )

    food = round(max(food_sum, base_daily_food * safe_days * safe_travelers))
    sightseeing = round(max(itinerary_activity_sum, 35 * safe_days * safe_travelers))
    local_transport = round(18 * safe_days * safe_travelers)
    other = round((transportation + accommodation + food + sightseeing + local_transport) * 0.06)
    total = transportation + accommodation + food + sightseeing + local_transport + other
    per_person = round(total / safe_travelers)
    target = max(200, round(budget_target))

    if total < target * 0.94:
        status = "Under Budget"
    elif total > target * 1.04:
        status = "Over Budget"
    else:
        status = "On Budget"

    tips = savings_tips if savings_tips else [
        "Travel mid-week or shift departure by 1-2 days to reduce airfare.",
        "Book major attraction passes together for bundled admission discounts.",
        "Stay in a well-connected central neighborhood to cut daily transit fares.",
    ]

    return BudgetBreakdown(
        transportation=transportation,
        accommodation=accommodation,
        food=food,
        sightseeing=sightseeing,
        localTransport=local_transport,
        other=other,
        total=total,
        perPerson=per_person,
        budgetTarget=target,
        status=status,
        savingsTips=tips,
    )
