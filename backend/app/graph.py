from __future__ import annotations

import math
import operator
import time
from datetime import date, datetime, timedelta, timezone
from typing import Annotated, Any, Callable, TypedDict

from langgraph.graph import END, START, StateGraph

from .budget import calculate_budget_breakdown
from .integrations import (
    fetch_aviationstack_flights,
    fetch_tavily_destination,
    fetch_tavily_hotels,
)
from .llm import generate_structured_output
from .schemas import (
    AgentStepRecord,
    BudgetBreakdown,
    DestinationResearchOutput,
    ExternalSource,
    FlightOption,
    FlightResearchOutput,
    HotelOption,
    HotelResearchOutput,
    ItineraryDay,
    ItineraryPlanOutput,
    TravelPlan,
    TripGenerateRequest,
)

ProgressCallback = Callable[[dict[str, Any]], None]


def _add_days(date_str: str, days_to_add: int) -> str:
    try:
        base = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        base = datetime.now(timezone.utc) + timedelta(days=21)
    return (base + timedelta(days=days_to_add)).strftime("%Y-%m-%d")


def _diff_days(start_date: str, end_date: str) -> int:
    try:
        s = datetime.strptime(start_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        e = datetime.strptime(end_date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
        if e < s:
            return 5
        return max(1, min(14, (e - s).days + 1))
    except ValueError:
        return 5


class TravelGraphState(TypedDict, total=False):
    """JSON-serializable LangGraph state (safe for LANGGRAPH_STRICT_MSGPACK=true)."""

    request: dict[str, Any]
    thread_id: str
    owner_uid: str
    resolved_origin: str
    resolved_destination: str
    start_date: str
    end_date: str
    days: int
    travelers: int
    budget_target: float
    preferences: list[str]
    destination_info: dict[str, Any] | None
    external_sources: Annotated[list[dict[str, str]], operator.add]
    flights: list[dict[str, Any]]
    hotels: list[dict[str, Any]]
    selected_flight_id: str
    selected_hotel_id: str
    itinerary: list[dict[str, Any]]
    budget: dict[str, Any] | None
    optimization_notes: list[str]
    engine_used: str
    steps: Annotated[list[dict[str, Any]], operator.add]
    final_plan: dict[str, Any] | None


def build_initial_state(req: TripGenerateRequest, thread_id: str) -> TravelGraphState:
    today = date.today()
    start_date = req.startDate or (today + timedelta(days=21)).isoformat()
    if req.days is not None:
        days = max(1, min(14, int(req.days)))
    elif req.endDate:
        days = _diff_days(start_date, req.endDate)
    else:
        days = 5
    end_date = req.endDate or _add_days(start_date, days - 1)

    return {
        "request": req.model_dump(by_alias=True),
        "thread_id": thread_id,
        "owner_uid": (req.ownerUid or "").strip(),
        "resolved_origin": req.origin.strip() or "New York",
        "resolved_destination": req.destination.strip(),
        "start_date": start_date,
        "end_date": end_date,
        "days": days,
        "travelers": max(1, min(12, int(req.travelers or 2))),
        "budget_target": float(max(400, round(req.budget or 3000))),
        "preferences": list(req.preferences or []),
        "destination_info": None,
        "external_sources": [],
        "flights": [],
        "hotels": [],
        "selected_flight_id": "",
        "selected_hotel_id": "",
        "itinerary": [],
        "budget": None,
        "optimization_notes": [],
        "engine_used": "Groq",
        "steps": [],
        "final_plan": None,
    }


def _dedupe_sources(sources: list[dict[str, str]]) -> list[ExternalSource]:
    seen: set[str] = set()
    result: list[ExternalSource] = []
    for item in sources:
        url = (item.get("url") or "").strip()
        if not url or url in seen:
            continue
        seen.add(url)
        result.append(ExternalSource(title=item.get("title") or "Source", url=url))
    return result


def build_travel_graph(
    checkpointer: Any = None,
    emit_progress: ProgressCallback | None = None,
):
    """Build and compile the 7-agent TripMate AI LangGraph StateGraph."""

    def emit(event: dict[str, Any]) -> None:
        if emit_progress is None:
            return
        try:
            emit_progress(event)
        except Exception:
            pass

    # Agent 1: Destination Research Agent (with Tavily web search)
    async def destination_research_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        req = state.get("request") or {}
        dest_hint = (req.get("destination") or "").strip() or "infer from prompt"
        origin_hint = (req.get("origin") or "").strip() or "infer from prompt or default New York"
        preferences = list(req.get("preferences") or state.get("preferences") or [])

        emit(
            {
                "type": "agent_start",
                "agentName": "Destination Research Agent",
                "stepIndex": 1,
                "summary": "Researching destination facts, attractions, climate, and safety notes.",
            }
        )

        tavily_sources = (
            await fetch_tavily_destination(req["destination"].strip(), preferences)
            if (req.get("destination") or "").strip()
            else []
        )
        tavily_context = (
            "\nWeb Research Snippets (Tavily):\n"
            + "\n".join(f"- {s.title}: {s.snippet}" for s in tavily_sources)
            if tavily_sources
            else ""
        )

        user_prompt = (
            f'User Request: "{req.get("prompt") or f"Plan a trip to {dest_hint}"}"\n'
            "Explicit Fields:\n"
            f"- Destination: {dest_hint}\n"
            f"- Departure Location: {origin_hint}\n"
            f'- Dates: {state["start_date"]} to {state["end_date"]} ({state["days"]} days)\n'
            f'- Travelers: {req.get("travelers") or state["travelers"]}\n'
            f'- Budget Target (USD total): {req.get("budget") or state["budget_target"]}\n'
            f'- Preferences: {", ".join(preferences) or "balanced sightseeing and culture"}'
            f"{tavily_context}\n\n"
            "Return accurate latitude/longitude coordinates for the destination city center and "
            "each attraction (6-8 attractions). Clamp days 1-14, travelers 1-12, budget 400-50000."
        )

        data, engine = await generate_structured_output(
            system_instruction=(
                "You are the Destination Research Agent in TripMate AI. Extract structured trip "
                "parameters and research accurate destination facts, GPS coordinates, 6-8 top "
                "attractions, practical travel tips, and safety notes."
            ),
            user_prompt=user_prompt,
            schema_model=DestinationResearchOutput,
            temperature=0.25,
        )

        days = max(1, min(14, int(req.get("days") or data.days or state["days"])))
        travelers = max(1, min(12, int(req.get("travelers") or data.travelers or 2)))
        budget_target = float(max(400, round(req.get("budget") or data.budgetTarget or 3000)))
        end_date = _add_days(state["start_date"], days - 1)

        if not tavily_sources:
            tavily_sources = await fetch_tavily_destination(data.destination, preferences or data.preferences)

        sources_dicts = [{"title": s.title, "url": s.url} for s in tavily_sources]
        dest_dict = data.model_dump(by_alias=True)
        dest_dict["days"] = days
        dest_dict["travelers"] = travelers
        dest_dict["budgetTarget"] = budget_target

        summary = (
            f"Researched {data.destination}, {data.country} with {len(data.attractions)} attractions"
            + (f" and {len(sources_dicts)} live Tavily web sources." if sources_dicts else ".")
        )
        duration_ms = int((time.monotonic() - started) * 1000)

        emit(
            {
                "type": "agent_complete",
                "agentName": "Destination Research Agent",
                "stepIndex": 1,
                "status": "completed",
                "summary": summary,
            }
        )

        return {
            "destination_info": dest_dict,
            "resolved_destination": data.destination,
            "resolved_origin": data.origin or state["resolved_origin"],
            "days": days,
            "end_date": end_date,
            "travelers": travelers,
            "budget_target": budget_target,
            "preferences": preferences if preferences else list(data.preferences),
            "external_sources": sources_dicts,
            "engine_used": engine,
            "steps": [
                AgentStepRecord(
                    agentName="Destination Research Agent",
                    stepIndex=1,
                    status="completed",
                    summary=summary,
                    durationMs=duration_ms,
                ).model_dump(by_alias=True)
            ],
        }

    # Agent 2: Flight Research Agent (AviationStack + LLM fare estimates)
    async def flight_research_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        origin = state["resolved_origin"]
        destination = state["resolved_destination"]

        emit(
            {
                "type": "agent_start",
                "agentName": "Flight Research Agent",
                "stepIndex": 2,
                "summary": f"Comparing flight routes from {origin} to {destination} via AviationStack.",
            }
        )

        live_flights = await fetch_aviationstack_flights(origin, destination)
        live_context = (
            "\nLive AviationStack Flights Found:\n"
            + "\n".join(
                f"- {f.airline} {f.flight_number}: {f.departure_airport} ({f.departure_time}) "
                f"-> {f.arrival_airport} ({f.arrival_time}) [{f.status}]"
                for f in live_flights
            )
            if live_flights
            else ""
        )
        source_label = "AviationStack + Estimate" if live_flights else "Route Estimate"

        data, _ = await generate_structured_output(
            system_instruction=(
                "You are the Flight Research Agent in TripMate AI. Return 3 realistic round-trip "
                "flight options (1 value/budget, 1 balanced nonstop/recommended, 1 premium comfort) "
                "using authentic airlines and IATA airport codes. Round-trip pricePerPerson should "
                "be realistic USD estimates."
            ),
            user_prompt=(
                f"Route: {origin} to {destination}\n"
                f'Dates: {state["start_date"]} to {state["end_date"]}\n'
                f'Travelers: {state["travelers"]}\n'
                f'Target Total Budget: ${state["budget_target"]}'
                f"{live_context}\n\n"
                f'Return 3 distinct flights with ids "flight-1", "flight-2", "flight-3". '
                f'Set source to "{source_label}".'
            ),
            schema_model=FlightResearchOutput,
            temperature=0.2,
        )

        flights: list[dict[str, Any]] = []
        for idx, f in enumerate(data.flights):
            updated = f.model_copy(
                update={
                    "id": f.id or f"flight-{idx + 1}",
                    "pricePerPerson": max(95, round(f.pricePerPerson)),
                    "source": source_label,
                }
            )
            flights.append(updated.model_dump(by_alias=True))

        recommended = next((f for f in flights if f.get("recommended")), flights[0] if flights else None)
        summary = (
            f"Found {len(flights)} flight options enriched with {len(live_flights)} live AviationStack schedules."
            if live_flights
            else f"Compared {len(flights)} estimated flight options from {origin} to {destination}."
        )
        status = "completed" if live_flights else "fallback"
        duration_ms = int((time.monotonic() - started) * 1000)

        emit(
            {
                "type": "agent_complete",
                "agentName": "Flight Research Agent",
                "stepIndex": 2,
                "status": "completed",
                "summary": summary,
            }
        )

        return {
            "flights": flights,
            "selected_flight_id": recommended["id"] if recommended else "flight-1",
            "steps": [
                AgentStepRecord(
                    agentName="Flight Research Agent",
                    stepIndex=2,
                    status=status,
                    summary=summary,
                    durationMs=duration_ms,
                ).model_dump(by_alias=True)
            ],
        }

    # Agent 3: Hotel Research Agent (with dedicated Tavily live hotel search!)
    async def hotel_research_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        destination = state["resolved_destination"]
        dest_info = state.get("destination_info") or {}
        nights = max(1, state["days"] - 1)
        center = dest_info.get("coordinates") or {"lat": 35.6762, "lng": 139.6503}

        emit(
            {
                "type": "agent_start",
                "agentName": "Hotel Research Agent",
                "stepIndex": 3,
                "summary": f"Searching live hotel options across budget tiers in {destination} via Tavily.",
            }
        )

        hotel_sources = await fetch_tavily_hotels(
            destination=destination,
            budget_target=state["budget_target"],
            days=state["days"],
            preferences=state.get("preferences") or [],
        )
        tavily_hotel_context = (
            "\nLive Tavily Hotel Research Results:\n"
            + "\n".join(f"- {s.title}: {s.snippet}" for s in hotel_sources)
            if hotel_sources
            else ""
        )

        data, _ = await generate_structured_output(
            system_instruction=(
                "You are the Hotel Research Agent in TripMate AI. Suggest 4 realistic accommodations "
                "(one Budget, one Mid-Range, one Boutique, one Luxury) in prime neighborhoods of the "
                "destination with accurate nearby GPS coordinates. Ground picks in the Tavily research "
                "snippets whenever provided."
            ),
            user_prompt=(
                f'Destination: {destination}, {dest_info.get("country", "")}\n'
                f'Center Coordinates: lat {center["lat"]}, lng {center["lng"]}\n'
                f'Stay: {nights} nights ({state["start_date"]} to {state["end_date"]}), {state["travelers"]} travelers\n'
                f'Budget Target (total trip): ${state["budget_target"]}\n'
                f'Preferences: {", ".join(state.get("preferences") or []) or "central, well-reviewed"}'
                f"{tavily_hotel_context}\n\n"
                f'Return 4 hotels with unique ids ("hotel-1" through "hotel-4"), realistic pricePerNight in USD, '
                f"totalPrice = pricePerNight * {nights}, and mark one recommended hotel aligned with the budget."
            ),
            schema_model=HotelResearchOutput,
            temperature=0.25,
        )

        rooms_needed = max(1, math.ceil(state["travelers"] / 2))
        hotels: list[dict[str, Any]] = []
        for idx, h in enumerate(data.hotels):
            ppn = max(45, round(h.pricePerNight))
            updated = h.model_copy(
                update={
                    "id": h.id or f"hotel-{idx + 1}",
                    "pricePerNight": ppn,
                    "totalPrice": ppn * nights * rooms_needed,
                    "rating": min(5.0, max(3.4, round(h.rating, 1))),
                }
            )
            hotels.append(updated.model_dump(by_alias=True))

        recommended = (
            next((h for h in hotels if h.get("recommended")), None)
            or (hotels[1] if len(hotels) > 1 else (hotels[0] if hotels else None))
        )
        summary = (
            f"Shortlisted {len(hotels)} accommodations grounded in {len(hotel_sources)} live Tavily hotel sources."
            if hotel_sources
            else f"Shortlisted {len(hotels)} accommodations across neighborhoods in {destination}."
        )
        duration_ms = int((time.monotonic() - started) * 1000)

        emit(
            {
                "type": "agent_complete",
                "agentName": "Hotel Research Agent",
                "stepIndex": 3,
                "status": "completed",
                "summary": summary,
            }
        )

        return {
            "hotels": hotels,
            "selected_hotel_id": recommended["id"] if recommended else "hotel-1",
            "external_sources": [{"title": s.title, "url": s.url} for s in hotel_sources],
            "steps": [
                AgentStepRecord(
                    agentName="Hotel Research Agent",
                    stepIndex=3,
                    status="completed" if hotel_sources else "fallback",
                    summary=summary,
                    durationMs=duration_ms,
                ).model_dump(by_alias=True)
            ],
        }

    # Agent 4: Itinerary Planning Agent
    async def itinerary_planning_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        destination = state["resolved_destination"]
        dest_info = state.get("destination_info") or {}
        days = state["days"]
        req = state.get("request") or {}

        emit(
            {
                "type": "agent_start",
                "agentName": "Itinerary Planning Agent",
                "stepIndex": 4,
                "summary": f"Building a personalized {days}-day itinerary balancing pacing, dining, and sights.",
            }
        )

        attractions_list = "\n".join(
            f'- {a["name"]} ({a["category"]}, ~${a["estimatedCost"]}, '
            f'lat:{a["coordinates"]["lat"]}, lng:{a["coordinates"]["lng"]})'
            for a in (dest_info.get("attractions") or [])
        )

        data, _ = await generate_structured_output(
            system_instruction=(
                "You are the Itinerary Planning Agent in TripMate AI. Design a thoughtful, "
                "geographically grouped day-by-day itinerary with 3-4 activities per day "
                "(morning, midday/lunch, afternoon, evening). Keep coordinates accurate near "
                "the destination city."
            ),
            user_prompt=(
                f'Destination: {destination}, {dest_info.get("country", "")}\n'
                f'Duration: {days} days ({state["start_date"]} to {state["end_date"]})\n'
                f'Travelers: {state["travelers"]}\n'
                f'Preferences: {", ".join(state.get("preferences") or []) or "culture, food, iconic sights"}\n'
                f'User Request: "{req.get("prompt", "")}"\n'
                f"Key Attractions to incorporate:\n{attractions_list}\n\n"
                f'For each day 1..{days}, include date (starting {state["start_date"]}), theme, short summary, '
                '3-4 activities with time (e.g. "09:00 AM"), title, location, description, category '
                '("Sightseeing", "Dining", "Culture", "Nature", "Adventure", "Shopping", or "Relaxation"), '
                "estimatedCost per person in USD, duration, and accurate coordinates."
            ),
            schema_model=ItineraryPlanOutput,
            temperature=0.3,
        )

        itinerary: list[dict[str, Any]] = []
        for idx, day in enumerate(data.itinerary):
            sum_pp = sum(max(0.0, a.estimatedCost or 0.0) for a in day.activities)
            updated_day = day.model_copy(
                update={
                    "day": idx + 1,
                    "date": _add_days(state["start_date"], idx),
                    "dailyCost": round(sum_pp * state["travelers"]),
                }
            )
            itinerary.append(updated_day.model_dump(by_alias=True))

        total_stops = sum(len(d.get("activities") or []) for d in itinerary)
        summary = f"Crafted {len(itinerary)} curated days with {total_stops} scheduled stops."
        duration_ms = int((time.monotonic() - started) * 1000)

        emit(
            {
                "type": "agent_complete",
                "agentName": "Itinerary Planning Agent",
                "stepIndex": 4,
                "status": "completed",
                "summary": summary,
            }
        )

        return {
            "itinerary": itinerary,
            "steps": [
                AgentStepRecord(
                    agentName="Itinerary Planning Agent",
                    stepIndex=4,
                    status="completed",
                    summary=summary,
                    durationMs=duration_ms,
                ).model_dump(by_alias=True)
            ],
        }

    # Agent 5: Budget Calculation Agent (deterministic math)
    async def budget_calculation_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        emit(
            {
                "type": "agent_start",
                "agentName": "Budget Calculation Agent",
                "stepIndex": 5,
                "summary": "Calculating flights, hotel nights, meals, sightseeing, transit, and contingency totals.",
            }
        )

        flights = [FlightOption.model_validate(f) for f in (state.get("flights") or [])]
        hotels = [HotelOption.model_validate(h) for h in (state.get("hotels") or [])]
        itinerary = [ItineraryDay.model_validate(d) for d in (state.get("itinerary") or [])]

        selected_flight = next(
            (f for f in flights if f.id == state.get("selected_flight_id")),
            flights[0] if flights else None,
        )
        selected_hotel = next(
            (h for h in hotels if h.id == state.get("selected_hotel_id")),
            hotels[0] if hotels else None,
        )

        budget = calculate_budget_breakdown(
            travelers=state["travelers"],
            days=state["days"],
            budget_target=state["budget_target"],
            selected_flight=selected_flight,
            selected_hotel=selected_hotel,
            itinerary=itinerary,
        )

        summary = (
            f"Estimated total: ${int(budget.total):,} (${int(budget.perPerson):,}/person) "
            f"— {budget.status}."
        )
        duration_ms = int((time.monotonic() - started) * 1000)

        emit(
            {
                "type": "agent_complete",
                "agentName": "Budget Calculation Agent",
                "stepIndex": 5,
                "status": "completed",
                "summary": summary,
            }
        )

        return {
            "budget": budget.model_dump(by_alias=True),
            "steps": [
                AgentStepRecord(
                    agentName="Budget Calculation Agent",
                    stepIndex=5,
                    status="completed",
                    summary=summary,
                    durationMs=duration_ms,
                ).model_dump(by_alias=True)
            ],
        }

    # Agent 6: Travel Optimization Agent (conditional)
    async def travel_optimization_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        emit(
            {
                "type": "agent_start",
                "agentName": "Travel Optimization Agent",
                "stepIndex": 6,
                "summary": "Optimizing flight and hotel selections to align closer to your target budget.",
            }
        )

        flights = [FlightOption.model_validate(f) for f in (state.get("flights") or [])]
        hotels = [HotelOption.model_validate(h) for h in (state.get("hotels") or [])]
        itinerary = [ItineraryDay.model_validate(d) for d in (state.get("itinerary") or [])]

        selected_flight_id = state.get("selected_flight_id") or (flights[0].id if flights else "flight-1")
        selected_hotel_id = state.get("selected_hotel_id") or (hotels[0].id if hotels else "hotel-1")

        prev_flight = next((f for f in flights if f.id == selected_flight_id), None)
        prev_hotel = next((h for h in hotels if h.id == selected_hotel_id), None)

        notes: list[str] = []
        if flights:
            cheapest_flight = min(flights, key=lambda f: f.pricePerPerson)
            if prev_flight and cheapest_flight.pricePerPerson < prev_flight.pricePerPerson:
                saved = round((prev_flight.pricePerPerson - cheapest_flight.pricePerPerson) * state["travelers"])
                selected_flight_id = cheapest_flight.id
                notes.append(
                    f"Switched flight to {cheapest_flight.airline} {cheapest_flight.flightNumber} "
                    f"to save ~${saved:,}."
                )

        if hotels:
            cheapest_hotel = min(hotels, key=lambda h: h.pricePerNight)
            if prev_hotel and cheapest_hotel.pricePerNight < prev_hotel.pricePerNight:
                nights = max(1, state["days"] - 1)
                rooms = max(1, math.ceil(state["travelers"] / 2))
                saved = round((prev_hotel.pricePerNight - cheapest_hotel.pricePerNight) * nights * rooms)
                selected_hotel_id = cheapest_hotel.id
                notes.append(
                    f"Selected {cheapest_hotel.name} ({cheapest_hotel.tier}) to save ~${saved:,} on stays."
                )

        updated_budget = calculate_budget_breakdown(
            travelers=state["travelers"],
            days=state["days"],
            budget_target=state["budget_target"],
            selected_flight=next((f for f in flights if f.id == selected_flight_id), flights[0] if flights else None),
            selected_hotel=next((h for h in hotels if h.id == selected_hotel_id), hotels[0] if hotels else None),
            itinerary=itinerary,
            savings_tips=[
                *notes,
                "Choose neighborhood eateries and local rail passes to save 15-20% on daily spending.",
                "Reserve free walking tours and municipal museum free-entry hours early.",
            ],
        )

        if updated_budget.total > state["budget_target"]:
            notes.append(
                f"Optimized total is ${int(updated_budget.total):,}. Consider shortening by 1 night "
                "or asking the assistant to swap paid tours for free landmarks."
            )

        summary = (
            f"Applied {len(notes)} budget optimization(s); new total is ${int(updated_budget.total):,}."
            if notes
            else "Reviewed options — current selections already represent best value."
        )
        duration_ms = int((time.monotonic() - started) * 1000)

        emit(
            {
                "type": "agent_complete",
                "agentName": "Travel Optimization Agent",
                "stepIndex": 6,
                "status": "completed",
                "summary": summary,
            }
        )

        return {
            "selected_flight_id": selected_flight_id,
            "selected_hotel_id": selected_hotel_id,
            "budget": updated_budget.model_dump(by_alias=True),
            "optimization_notes": notes,
            "steps": [
                AgentStepRecord(
                    agentName="Travel Optimization Agent",
                    stepIndex=6,
                    status="completed",
                    summary=summary,
                    durationMs=duration_ms,
                ).model_dump(by_alias=True)
            ],
        }

    # Agent 7: Final Recommendation Agent
    async def final_recommendation_node(state: TravelGraphState) -> dict[str, Any]:
        started = time.monotonic()
        emit(
            {
                "type": "agent_start",
                "agentName": "Final Recommendation Agent",
                "stepIndex": 7,
                "summary": "Assembling your personalized multi-agent travel plan, map pins, and budget summary.",
            }
        )

        dest = state.get("destination_info") or {}
        budget = BudgetBreakdown.model_validate(state["budget"])
        step_map: dict[int, AgentStepRecord] = {}
        for raw_step in state.get("steps") or []:
            parsed_step = AgentStepRecord.model_validate(raw_step)
            step_map[parsed_step.stepIndex] = parsed_step

        if 6 not in step_map:
            step_map[6] = AgentStepRecord(
                agentName="Travel Optimization Agent",
                stepIndex=6,
                status="skipped",
                summary="Budget target met — no cost reductions required.",
            )

        duration_ms = int((time.monotonic() - started) * 1000)
        final_step = AgentStepRecord(
            agentName="Final Recommendation Agent",
            stepIndex=7,
            status="completed",
            summary=f'Finalized {state["days"]}-day plan for {state["resolved_destination"]} ({budget.status}).',
            durationMs=duration_ms,
        )
        step_map[7] = final_step

        checkpoints = [step_map[k] for k in sorted(step_map.keys())]
        sources = _dedupe_sources(state.get("external_sources") or [])

        final_plan = TravelPlan(
            title=dest.get("title") or f'{state["days"]}-Day {state["resolved_destination"]} Escape',
            destination=state["resolved_destination"],
            country=dest.get("country") or "",
            origin=state["resolved_origin"],
            startDate=state["start_date"],
            endDate=state["end_date"],
            days=state["days"],
            travelers=state["travelers"],
            budgetTarget=state["budget_target"],
            currency="USD",
            preferences=state.get("preferences") or [],
            overview=dest.get("overview")
            or f'A thoughtfully paced {state["days"]}-day itinerary exploring {state["resolved_destination"]}.',
            bestSeason=dest.get("bestSeason") or "Spring & Autumn",
            climateNote=dest.get("climateNote") or "Check local forecast before packing.",
            language=dest.get("language") or "Local language / English widely spoken",
            localCurrency=dest.get("localCurrency") or "Local Currency",
            coordinates=dest.get("coordinates") or {"lat": 35.6762, "lng": 139.6503},
            attractions=dest.get("attractions") or [],
            flights=state.get("flights") or [],
            hotels=state.get("hotels") or [],
            selectedFlightId=state.get("selected_flight_id") or "flight-1",
            selectedHotelId=state.get("selected_hotel_id") or "hotel-1",
            itinerary=state.get("itinerary") or [],
            budget=budget,
            travelTips=dest.get("travelTips") or [],
            safetyNotes=dest.get("safetyNotes") or [],
            optimizationNotes=state.get("optimization_notes") or [],
            externalSources=sources,
            agentSteps=checkpoints,
            engineUsed=state.get("engine_used") or "Groq",
        )

        emit(
            {
                "type": "agent_complete",
                "agentName": "Final Recommendation Agent",
                "stepIndex": 7,
                "status": "completed",
                "summary": f"Plan ready for {final_plan.destination}.",
            }
        )

        return {
            "final_plan": final_plan.model_dump(by_alias=True),
            "steps": [final_step.model_dump(by_alias=True)],
        }

    def should_optimize_route(state: TravelGraphState) -> str:
        budget = state.get("budget") or {}
        if float(budget.get("total", 0)) > float(state.get("budget_target", 3000)) * 1.04:
            return "travel_optimization"
        emit(
            {
                "type": "agent_complete",
                "agentName": "Travel Optimization Agent",
                "stepIndex": 6,
                "status": "skipped",
                "summary": "Budget target met — no cost reductions required.",
            }
        )
        return "final_recommendation"

    workflow = StateGraph(TravelGraphState)
    workflow.add_node("destination_research", destination_research_node)
    workflow.add_node("flight_research", flight_research_node)
    workflow.add_node("hotel_research", hotel_research_node)
    workflow.add_node("itinerary_planning", itinerary_planning_node)
    workflow.add_node("budget_calculation", budget_calculation_node)
    workflow.add_node("travel_optimization", travel_optimization_node)
    workflow.add_node("final_recommendation", final_recommendation_node)

    workflow.add_edge(START, "destination_research")
    workflow.add_edge("destination_research", "flight_research")
    workflow.add_edge("destination_research", "hotel_research")
    workflow.add_edge("flight_research", "itinerary_planning")
    workflow.add_edge("hotel_research", "itinerary_planning")
    workflow.add_edge("itinerary_planning", "budget_calculation")
    workflow.add_conditional_edges(
        "budget_calculation",
        should_optimize_route,
        {
            "travel_optimization": "travel_optimization",
            "final_recommendation": "final_recommendation",
        },
    )
    workflow.add_edge("travel_optimization", "final_recommendation")
    workflow.add_edge("final_recommendation", END)

    return workflow.compile(checkpointer=checkpointer)
