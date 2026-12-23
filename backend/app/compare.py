from __future__ import annotations

from .llm import generate_structured_output
from .schemas import CompareRequest, CompareResponse, DestinationComparison


async def run_destination_comparison(req: CompareRequest) -> CompareResponse:
    """Compare two travel destinations objectively using Groq/LangChain (+ Gemini fallback)."""
    data, engine = await generate_structured_output(
        system_instruction=(
            "You are a senior travel strategist for TripMate AI. Compare two travel destinations "
            "objectively across cost, flight duration, culture, food, scenery, family suitability, "
            "and value. Provide realistic numeric metrics on a 0-100 scale for charting."
        ),
        user_prompt=(
            f'Compare "{req.first}" vs "{req.second}"\n'
            f'Departure: {req.origin or "New York"}\n'
            f"Travelers: {req.travelers}\n"
            f"Target Budget: ${req.budget}\n"
            f'Interests: {", ".join(req.preferences) or "culture, food, sightseeing"}\n\n'
            "Provide realistic estimatedCostPerPerson (USD for a 5-day trip), flightDuration string, "
            "bestSeason, idealDays, highlights (3-4 each), considerations (2-3 each), coordinates, "
            'and 5 category metrics ("Value", "Food & Dining", "Culture & History", '
            '"Nature & Scenery", "Ease of Transit") scored 0-100.'
        ),
        schema_model=DestinationComparison,
        temperature=0.25,
    )
    return CompareResponse(comparison=data, engineUsed=engine)
