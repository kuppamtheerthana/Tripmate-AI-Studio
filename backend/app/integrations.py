from __future__ import annotations

import logging
import re
from datetime import datetime
from typing import Any

import httpx
from pydantic import BaseModel

from .config import get_settings

logger = logging.getLogger("tripmate.integrations")

CITY_TO_IATA: dict[str, str] = {
    "new york": "JFK",
    "nyc": "JFK",
    "newark": "EWR",
    "london": "LHR",
    "manchester": "MAN",
    "paris": "CDG",
    "nice": "NCE",
    "tokyo": "HND",
    "narita": "NRT",
    "kyoto": "KIX",
    "osaka": "KIX",
    "bali": "DPS",
    "denpasar": "DPS",
    "jakarta": "CGK",
    "singapore": "SIN",
    "dubai": "DXB",
    "abu dhabi": "AUH",
    "doha": "DOH",
    "sydney": "SYD",
    "melbourne": "MEL",
    "auckland": "AKL",
    "rome": "FCO",
    "milan": "MXP",
    "venice": "VCE",
    "florence": "FLR",
    "amalfi": "NAP",
    "naples": "NAP",
    "zurich": "ZRH",
    "geneva": "GVA",
    "swiss alps": "ZRH",
    "switzerland": "ZRH",
    "bangkok": "BKK",
    "phuket": "HKT",
    "chiang mai": "CNX",
    "seoul": "ICN",
    "hong kong": "HKG",
    "taipei": "TPE",
    "kuala lumpur": "KUL",
    "hanoi": "HAN",
    "ho chi minh": "SGN",
    "san francisco": "SFO",
    "los angeles": "LAX",
    "chicago": "ORD",
    "boston": "BOS",
    "miami": "MIA",
    "seattle": "SEA",
    "washington": "IAD",
    "atlanta": "ATL",
    "dallas": "DFW",
    "denver": "DEN",
    "las vegas": "LAS",
    "toronto": "YYZ",
    "vancouver": "YVR",
    "montreal": "YUL",
    "delhi": "DEL",
    "new delhi": "DEL",
    "mumbai": "BOM",
    "bengaluru": "BLR",
    "bangalore": "BLR",
    "hyderabad": "HYD",
    "chennai": "MAA",
    "kolkata": "CCU",
    "pune": "PNQ",
    "kochi": "COK",
    "goa": "GOI",
    "jaipur": "JAI",
    "ahmedabad": "AMD",
    "barcelona": "BCN",
    "madrid": "MAD",
    "seville": "SVQ",
    "lisbon": "LIS",
    "porto": "OPO",
    "athens": "ATH",
    "santorini": "JTR",
    "mykonos": "JMK",
    "istanbul": "IST",
    "amsterdam": "AMS",
    "brussels": "BRU",
    "vienna": "VIE",
    "prague": "PRG",
    "budapest": "BUD",
    "berlin": "BER",
    "munich": "MUC",
    "frankfurt": "FRA",
    "dublin": "DUB",
    "edinburgh": "EDI",
    "reykjavik": "KEF",
    "copenhagen": "CPH",
    "stockholm": "ARN",
    "oslo": "OSL",
    "cairo": "CAI",
    "marrakech": "RAK",
    "cape town": "CPT",
    "johannesburg": "JNB",
    "maldives": "MLE",
    "male": "MLE",
    "mauritius": "MRU",
    "colombo": "CMB",
    "kathmandu": "KTM",
    "mexico city": "MEX",
    "cancun": "CUN",
    "rio": "GIG",
    "sao paulo": "GRU",
    "buenos aires": "EZE",
    "lima": "LIM",
    "cusco": "CUZ",
}


class TavilySource(BaseModel):
    title: str
    url: str
    snippet: str


class LiveFlightSample(BaseModel):
    airline: str
    flight_number: str
    departure_airport: str
    arrival_airport: str
    departure_time: str
    arrival_time: str
    status: str


def guess_iata_code(city: str) -> str:
    """Resolve a city name to a best-effort 3-letter IATA airport code."""
    normalized = city.lower().strip()
    # Accept an explicit 3-letter airport code (e.g., "JFK", "LHR")
    if re.fullmatch(r"[a-z]{3}", normalized):
        return normalized.upper()
    for key, code in CITY_TO_IATA.items():
        if key in normalized:
            return code
    letters = re.sub(r"[^a-zA-Z]", "", city).upper()
    return letters[:3] if len(letters) >= 3 else "JFK"


def _is_safe_http_url(url: str) -> bool:
    return bool(re.match(r"^https?://", url.strip(), flags=re.IGNORECASE))


async def _run_tavily_search(query: str, max_results: int = 5) -> list[TavilySource]:
    settings = get_settings()
    api_key = settings.tavily_api_key.strip()
    if not api_key:
        return []

    try:
        async with httpx.AsyncClient(timeout=settings.external_api_timeout_seconds) as client:
            response = await client.post(
                "https://api.tavily.com/search",
                json={
                    "api_key": api_key,
                    "query": query,
                    "search_depth": "basic",
                    "max_results": max_results,
                },
            )
        if response.status_code != 200:
            logger.warning("Tavily returned HTTP %s; skipping web snippets.", response.status_code)
            return []

        payload: dict[str, Any] = response.json()
        results: list[TavilySource] = []
        for item in payload.get("results", []):
            url = str(item.get("url") or "").strip()
            if not _is_safe_http_url(url):
                continue
            results.append(
                TavilySource(
                    title=str(item.get("title") or "Travel Source")[:140],
                    url=url,
                    snippet=str(item.get("content") or "").strip()[:300],
                )
            )
        return results
    except Exception as exc:
        logger.warning("Tavily lookup skipped (%s).", type(exc).__name__)
        return []


async def fetch_tavily_destination(
    destination: str,
    preferences: list[str],
) -> list[TavilySource]:
    """Fetch live destination attractions, travel tips, and safety notes via Tavily."""
    prefs = " ".join(preferences[:3])
    query = f"top attractions travel tips safety guide {destination} {prefs}".strip()
    return await _run_tavily_search(query, max_results=5)


async def fetch_tavily_hotels(
    destination: str,
    budget_target: float,
    days: int,
    preferences: list[str],
) -> list[TavilySource]:
    """Fetch live hotel recommendations, neighborhoods, and approximate rates via Tavily."""
    per_night_hint = max(50, int(round((budget_target * 0.35) / max(1, days - 1))))
    prefs = " ".join(preferences[:2])
    query = (
        f"best hotels in {destination} budget mid-range boutique luxury "
        f"nightly rates around ${per_night_hint} {prefs}"
    ).strip()
    return await _run_tavily_search(query, max_results=5)


def _format_scheduled_time(raw: str | None, fallback: str) -> str:
    if not raw:
        return fallback
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        return dt.strftime("%H:%M")
    except Exception:
        return fallback


async def fetch_aviationstack_flights(
    origin: str,
    destination: str,
) -> list[LiveFlightSample]:
    """Fetch live/scheduled flight routes via AviationStack when API key is configured.

    Note: AviationStack's flights endpoint provides schedules/status, not ticket fares.
    """
    settings = get_settings()
    api_key = settings.aviationstack_api_key.strip()
    if not api_key:
        return []

    dep_iata = guess_iata_code(origin)
    arr_iata = guess_iata_code(destination)

    try:
        async with httpx.AsyncClient(timeout=settings.external_api_timeout_seconds) as client:
            response = await client.get(
                "https://api.aviationstack.com/v1/flights",
                params={
                    "access_key": api_key,
                    "dep_iata": dep_iata,
                    "arr_iata": arr_iata,
                    "limit": 4,
                },
            )
        if response.status_code != 200:
            logger.warning(
                "AviationStack returned HTTP %s; falling back to LLM estimates.",
                response.status_code,
            )
            return []

        payload: dict[str, Any] = response.json()
        samples: list[LiveFlightSample] = []
        for item in payload.get("data") or []:
            airline = (item.get("airline") or {}).get("name") or "Partner Airline"
            flight_num = (item.get("flight") or {}).get("iata") or "FL100"
            dep = item.get("departure") or {}
            arr = item.get("arrival") or {}
            samples.append(
                LiveFlightSample(
                    airline=str(airline),
                    flight_number=str(flight_num),
                    departure_airport=str(dep.get("iata") or dep_iata),
                    arrival_airport=str(arr.get("iata") or arr_iata),
                    departure_time=_format_scheduled_time(dep.get("scheduled"), "09:30"),
                    arrival_time=_format_scheduled_time(arr.get("scheduled"), "14:15"),
                    status=str(item.get("flight_status") or "scheduled"),
                )
            )
        return samples
    except Exception as exc:
        logger.warning("AviationStack lookup skipped (%s).", type(exc).__name__)
        return []
