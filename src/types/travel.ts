export interface Coordinates {
  lat: number;
  lng: number;
}

export interface AttractionItem {
  name: string;
  category: string;
  description: string;
  bestTime: string;
  estimatedCost: number;
  coordinates: Coordinates;
}

export interface FlightOption {
  id: string;
  airline: string;
  flightNumber: string;
  departureAirport: string;
  arrivalAirport: string;
  departureTime: string;
  arrivalTime: string;
  duration: string;
  stops: string;
  cabinClass: string;
  pricePerPerson: number;
  source: string;
  recommended?: boolean;
}

export interface HotelOption {
  id: string;
  name: string;
  neighborhood: string;
  tier: 'Budget' | 'Boutique' | 'Mid-Range' | 'Luxury';
  rating: number;
  pricePerNight: number;
  totalPrice: number;
  amenities: string[];
  description: string;
  coordinates: Coordinates;
  recommended?: boolean;
}

export interface ItineraryActivity {
  time: string;
  title: string;
  location: string;
  description: string;
  category: string;
  estimatedCost: number;
  duration: string;
  coordinates: Coordinates;
}

export interface ItineraryDay {
  day: number;
  date: string;
  theme: string;
  summary: string;
  activities: ItineraryActivity[];
  dailyCost: number;
}

export interface BudgetBreakdown {
  transportation: number;
  accommodation: number;
  food: number;
  sightseeing: number;
  localTransport: number;
  other: number;
  total: number;
  perPerson: number;
  budgetTarget: number;
  status: 'Under Budget' | 'On Budget' | 'Over Budget';
  savingsTips: string[];
}

export interface AgentStepRecord {
  agentName: string;
  stepIndex: number;
  status: 'completed' | 'skipped' | 'fallback' | 'error';
  summary: string;
  durationMs?: number;
}

export interface TravelPlan {
  title: string;
  destination: string;
  country: string;
  origin: string;
  startDate: string;
  endDate: string;
  days: number;
  travelers: number;
  budgetTarget: number;
  currency: string;
  preferences: string[];
  overview: string;
  bestSeason: string;
  climateNote: string;
  language: string;
  localCurrency: string;
  coordinates: Coordinates;
  attractions: AttractionItem[];
  flights: FlightOption[];
  hotels: HotelOption[];
  selectedFlightId: string;
  selectedHotelId: string;
  itinerary: ItineraryDay[];
  budget: BudgetBreakdown;
  travelTips: string[];
  safetyNotes: string[];
  optimizationNotes: string[];
  externalSources?: { title: string; url: string }[];
  agentSteps?: AgentStepRecord[];
  engineUsed?: string;
}

export interface TripRequestPayload {
  prompt: string;
  destination?: string;
  origin?: string;
  startDate?: string;
  endDate?: string;
  days?: number;
  travelers?: number;
  budget?: number;
  preferences?: string[];
}

export interface SavedTripRecord {
  id: number;
  threadId: string;
  title: string;
  destination: string;
  origin: string;
  startDate: string;
  endDate: string;
  days: number;
  travelers: number;
  budgetTarget: number;
  estimatedTotal: number;
  currency: string;
  preferences: string[];
  prompt: string;
  status: string;
  plan: TravelPlan;
  createdAt: string;
  updatedAt: string;
}

export interface TripMessageRecord {
  id: number;
  threadId: string;
  role: 'user' | 'assistant';
  content: string;
  changesSummary: string[] | null;
  createdAt: string;
}

export interface DestinationComparison {
  summary: string;
  winnerRecommendation: string;
  destinations: Array<{
    name: string;
    country: string;
    bestFor: string;
    estimatedCostPerPerson: number;
    flightDuration: string;
    bestSeason: string;
    idealDays: number;
    highlights: string[];
    considerations: string[];
    coordinates: Coordinates;
  }>;
  categories: Array<{
    metric: string;
    firstValue: number;
    secondValue: number;
    firstLabel: string;
    secondLabel: string;
  }>;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  authProvider: 'google' | 'password';
  homeAirport: string;
  preferredCurrency: string;
  travelStyle: string;
  preferredInterests: string[];
  defaultTravelers: number;
  defaultBudget: number;
  bio: string;
  createdAt: string;
}

export interface UserProfileStats {
  totalTrips: number;
  totalDaysPlanned: number;
  totalEstimatedSpend: number;
  destinationsCount: number;
  averageTripCost: number;
  budgetHeadroom: number;
}
