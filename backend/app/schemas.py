from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator


class CamelModel(BaseModel):
    """Base model accepting snake_case or camelCase and serializing camelCase to match TypeScript."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")


class Coordinates(CamelModel):
    lat: float = Field(..., ge=-90, le=90, description="Latitude in decimal degrees")
    lng: float = Field(..., ge=-180, le=180, description="Longitude in decimal degrees")


class AttractionItem(CamelModel):
    name: str
    category: str
    description: str
    bestTime: str = Field(alias="bestTime")
    estimatedCost: float = Field(default=0, ge=0, alias="estimatedCost")
    coordinates: Coordinates


class FlightOption(CamelModel):
    id: str
    airline: str
    flightNumber: str = Field(alias="flightNumber")
    departureAirport: str = Field(alias="departureAirport")
    arrivalAirport: str = Field(alias="arrivalAirport")
    departureTime: str = Field(alias="departureTime")
    arrivalTime: str = Field(alias="arrivalTime")
    duration: str
    stops: str
    cabinClass: str = Field(alias="cabinClass")
    pricePerPerson: float = Field(ge=0, alias="pricePerPerson")
    source: str
    recommended: bool = False


class HotelOption(CamelModel):
    id: str
    name: str
    neighborhood: str
    tier: Literal["Budget", "Boutique", "Mid-Range", "Luxury"]
    rating: float = Field(ge=1.0, le=5.0)
    pricePerNight: float = Field(ge=0, alias="pricePerNight")
    totalPrice: float = Field(ge=0, alias="totalPrice")
    amenities: list[str] = Field(default_factory=list)
    description: str
    coordinates: Coordinates
    recommended: bool = False


class ItineraryActivity(CamelModel):
    time: str
    title: str
    location: str
    description: str
    category: str
    estimatedCost: float = Field(default=0, ge=0, alias="estimatedCost")
    duration: str
    coordinates: Coordinates


class ItineraryDay(CamelModel):
    day: int = Field(ge=1)
    date: str
    theme: str
    summary: str
    activities: list[ItineraryActivity] = Field(default_factory=list)
    dailyCost: float = Field(default=0, ge=0, alias="dailyCost")


class BudgetBreakdown(CamelModel):
    transportation: float = Field(ge=0)
    accommodation: float = Field(ge=0)
    food: float = Field(ge=0)
    sightseeing: float = Field(ge=0)
    localTransport: float = Field(ge=0, alias="localTransport")
    other: float = Field(ge=0)
    total: float = Field(ge=0)
    perPerson: float = Field(ge=0, alias="perPerson")
    budgetTarget: float = Field(ge=0, alias="budgetTarget")
    status: Literal["Under Budget", "On Budget", "Over Budget"]
    savingsTips: list[str] = Field(default_factory=list, alias="savingsTips")


class AgentStepRecord(CamelModel):
    agentName: str = Field(alias="agentName")
    stepIndex: int = Field(ge=1, le=7, alias="stepIndex")
    status: Literal["completed", "skipped", "fallback", "error"]
    summary: str
    durationMs: int | None = Field(default=None, alias="durationMs")


class ExternalSource(CamelModel):
    title: str
    url: str


class TravelPlan(CamelModel):
    title: str
    destination: str
    country: str = ""
    origin: str = "New York"
    startDate: str = Field(alias="startDate")
    endDate: str = Field(alias="endDate")
    days: int = Field(ge=1, le=14)
    travelers: int = Field(ge=1, le=12)
    budgetTarget: float = Field(ge=200, alias="budgetTarget")
    currency: str = "USD"
    preferences: list[str] = Field(default_factory=list)
    overview: str
    bestSeason: str = Field(alias="bestSeason")
    climateNote: str = Field(alias="climateNote")
    language: str
    localCurrency: str = Field(alias="localCurrency")
    coordinates: Coordinates
    attractions: list[AttractionItem] = Field(default_factory=list)
    flights: list[FlightOption] = Field(default_factory=list)
    hotels: list[HotelOption] = Field(default_factory=list)
    selectedFlightId: str = Field(alias="selectedFlightId")
    selectedHotelId: str = Field(alias="selectedHotelId")
    itinerary: list[ItineraryDay] = Field(default_factory=list)
    budget: BudgetBreakdown
    travelTips: list[str] = Field(default_factory=list, alias="travelTips")
    safetyNotes: list[str] = Field(default_factory=list, alias="safetyNotes")
    optimizationNotes: list[str] = Field(default_factory=list, alias="optimizationNotes")
    externalSources: list[ExternalSource] = Field(default_factory=list, alias="externalSources")
    agentSteps: list[AgentStepRecord] = Field(default_factory=list, alias="agentSteps")
    engineUsed: str = Field(default="Groq", alias="engineUsed")


# ---- Request Schemas ----

class TripGenerateRequest(CamelModel):
    prompt: str = Field(default="", max_length=1500)
    destination: str = Field(default="", max_length=120)
    origin: str = Field(default="", max_length=120)
    startDate: str | None = Field(default=None, max_length=20, alias="startDate")
    endDate: str | None = Field(default=None, max_length=20, alias="endDate")
    days: int | None = Field(default=None, ge=1, le=14)
    travelers: int | None = Field(default=None, ge=1, le=12)
    budget: float | None = Field(default=None, ge=200, le=100000)
    preferences: list[str] = Field(default_factory=list, max_length=12)
    threadId: str | None = Field(default=None, max_length=120, alias="threadId")
    ownerUid: str | None = Field(default=None, max_length=160, alias="ownerUid")

    @field_validator("preferences")
    @classmethod
    def sanitize_preferences(cls, items: list[str]) -> list[str]:
        return [item.strip()[:40] for item in items if item and item.strip()]


class ChatHistoryMessage(CamelModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class TripChatRequest(CamelModel):
    threadId: str | None = Field(default=None, max_length=120, alias="threadId")
    message: str = Field(min_length=1, max_length=1000)
    currentPlan: TravelPlan = Field(alias="currentPlan")
    history: list[ChatHistoryMessage] = Field(default_factory=list, max_length=20)


class TripChatResponse(CamelModel):
    reply: str
    changesSummary: list[str] = Field(default_factory=list, alias="changesSummary")
    updatedPlan: TravelPlan = Field(alias="updatedPlan")


class CompareRequest(CamelModel):
    first: str = Field(min_length=2, max_length=100)
    second: str = Field(min_length=2, max_length=100)
    origin: str | None = Field(default="New York", max_length=100)
    travelers: int = Field(default=2, ge=1, le=12)
    budget: float = Field(default=3500, ge=200, le=100000)
    preferences: list[str] = Field(default_factory=list, max_length=10)


class ComparedDestination(CamelModel):
    name: str
    country: str
    bestFor: str = Field(alias="bestFor")
    estimatedCostPerPerson: float = Field(ge=0, alias="estimatedCostPerPerson")
    flightDuration: str = Field(alias="flightDuration")
    bestSeason: str = Field(alias="bestSeason")
    idealDays: int = Field(ge=1, le=30, alias="idealDays")
    highlights: list[str] = Field(default_factory=list)
    considerations: list[str] = Field(default_factory=list)
    coordinates: Coordinates


class ComparisonCategory(CamelModel):
    metric: str
    firstValue: float = Field(ge=0, le=100, alias="firstValue")
    secondValue: float = Field(ge=0, le=100, alias="secondValue")
    firstLabel: str = Field(alias="firstLabel")
    secondLabel: str = Field(alias="secondLabel")


class DestinationComparison(CamelModel):
    summary: str
    winnerRecommendation: str = Field(alias="winnerRecommendation")
    destinations: list[ComparedDestination]
    categories: list[ComparisonCategory]


class CompareResponse(CamelModel):
    comparison: DestinationComparison
    engineUsed: str | None = Field(default=None, alias="engineUsed")


class CheckpointSummary(CamelModel):
    threadId: str = Field(alias="threadId")
    checkpointId: str | None = Field(default=None, alias="checkpointId")
    parentCheckpointId: str | None = Field(default=None, alias="parentCheckpointId")
    nextNodes: list[str] = Field(default_factory=list, alias="nextNodes")
    createdAt: str | None = Field(default=None, alias="createdAt")
    stepCount: int = Field(default=0, alias="stepCount")
    destination: str | None = None
    hasFinalPlan: bool = Field(default=False, alias="hasFinalPlan")


class CheckpointListResponse(CamelModel):
    threadId: str = Field(alias="threadId")
    checkpoints: list[CheckpointSummary] = Field(default_factory=list)
    source: Literal["postgres", "unavailable"] = "postgres"


class ResumeRequest(CamelModel):
    checkpointId: str | None = Field(default=None, max_length=120, alias="checkpointId")


# ---- Internal Agent Structured Output Schemas ----

class DestinationResearchOutput(CamelModel):
    title: str
    destination: str
    country: str
    origin: str
    days: int = Field(ge=1, le=14)
    travelers: int = Field(ge=1, le=12)
    budgetTarget: float = Field(ge=400, le=50000, alias="budgetTarget")
    preferences: list[str] = Field(default_factory=list)
    overview: str
    bestSeason: str = Field(alias="bestSeason")
    climateNote: str = Field(alias="climateNote")
    language: str
    localCurrency: str = Field(alias="localCurrency")
    coordinates: Coordinates
    attractions: list[AttractionItem]
    travelTips: list[str] = Field(default_factory=list, alias="travelTips")
    safetyNotes: list[str] = Field(default_factory=list, alias="safetyNotes")


class FlightResearchOutput(CamelModel):
    flights: list[FlightOption]


class HotelResearchOutput(CamelModel):
    hotels: list[HotelOption]


class ItineraryPlanOutput(CamelModel):
    itinerary: list[ItineraryDay]


class AssistantUpdateOutput(CamelModel):
    reply: str
    changesSummary: list[str] = Field(default_factory=list, alias="changesSummary")
    shouldUpdatePlan: bool = Field(alias="shouldUpdatePlan")
    title: str
    days: int = Field(ge=1, le=14)
    travelers: int = Field(ge=1, le=12)
    budgetTarget: float = Field(ge=400, le=100000, alias="budgetTarget")
    preferences: list[str] = Field(default_factory=list)
    selectedFlightId: str = Field(alias="selectedFlightId")
    selectedHotelId: str = Field(alias="selectedHotelId")
    hotels: list[HotelOption] = Field(default_factory=list)
    itinerary: list[ItineraryDay] = Field(default_factory=list)
    travelTips: list[str] = Field(default_factory=list, alias="travelTips")
    optimizationNotes: list[str] = Field(default_factory=list, alias="optimizationNotes")
