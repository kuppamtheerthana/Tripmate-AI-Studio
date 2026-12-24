"""Basic FastAPI endpoint and Pydantic validation tests for TripMate AI backend.

Run locally inside backend/ after installing requirements:
    pytest tests/test_api.py
"""

from fastapi.testclient import TestClient

from app.budget import calculate_budget_breakdown
from app.config import get_settings
from app.integrations import guess_iata_code
from app.main import app
from app.schemas import FlightOption, HotelOption

client = TestClient(app)
TEST_INTERNAL_TOKEN = "test-internal-service-token"


def _internal_headers(monkeypatch) -> dict[str, str]:
    monkeypatch.setenv("INTERNAL_SERVICE_TOKEN", TEST_INTERNAL_TOKEN)
    get_settings.cache_clear()
    return {"X-Internal-Service-Token": TEST_INTERNAL_TOKEN}


def test_health_endpoint():
    res = client.get("/health")
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["service"] == "tripmate-fastapi"
    assert "providers" in body


def test_generate_stream_rejects_empty_request(monkeypatch):
    headers = _internal_headers(monkeypatch)
    try:
        res = client.post("/api/trips/generate-stream", json={}, headers=headers)
        assert res.status_code == 400
        assert "travel request" in res.json()["detail"].lower()
    finally:
        get_settings.cache_clear()


def test_compare_validation_rejects_missing_fields(monkeypatch):
    headers = _internal_headers(monkeypatch)
    try:
        res = client.post("/api/trips/compare", json={}, headers=headers)
        assert res.status_code == 422
    finally:
        get_settings.cache_clear()


def test_guess_iata_code_lookup():
    assert guess_iata_code("New York") == "JFK"
    assert guess_iata_code("Kyoto") == "KIX"
    assert guess_iata_code("Mumbai") == "BOM"
    assert guess_iata_code("LHR") == "LHR"


def test_budget_calculator_deterministic():
    flight = FlightOption(
        id="f1",
        airline="TestAir",
        flightNumber="TA101",
        departureAirport="JFK",
        arrivalAirport="KIX",
        departureTime="09:00",
        arrivalTime="14:00",
        duration="13h",
        stops="Nonstop",
        cabinClass="Economy",
        pricePerPerson=600,
        source="Route Estimate",
    )
    hotel = HotelOption(
        id="h1",
        name="Test Hotel",
        neighborhood="Central",
        tier="Mid-Range",
        rating=4.5,
        pricePerNight=150,
        totalPrice=600,
        amenities=["Wi-Fi"],
        description="Comfortable central stay",
        coordinates={"lat": 35.0, "lng": 135.7},
    )
    breakdown = calculate_budget_breakdown(
        travelers=2,
        days=5,
        budget_target=3500,
        selected_flight=flight,
        selected_hotel=hotel,
        itinerary=[],
    )
    assert breakdown.transportation == 1200
    assert breakdown.accommodation == 600
    assert breakdown.total > 0
    assert breakdown.perPerson == round(breakdown.total / 2)
