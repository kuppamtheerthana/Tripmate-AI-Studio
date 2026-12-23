import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type {
  AgentStepRecord,
  AttractionItem,
  BudgetBreakdown,
  Coordinates,
  FlightOption,
  HotelOption,
  ItineraryDay,
  TravelPlan,
  TripRequestPayload,
} from '../../types/travel.ts';
import { fetchAviationStackFlights, fetchTavilyResearch } from './integrations.ts';
import { generateStructuredJson } from './llm.ts';

function addDays(dateStr: string, daysToAdd: number): string {
  const date = new Date(dateStr + 'T12:00:00Z');
  if (Number.isNaN(date.getTime())) {
    const fallback = new Date();
    fallback.setUTCDate(fallback.getUTCDate() + 14 + daysToAdd);
    return fallback.toISOString().slice(0, 10);
  }
  date.setUTCDate(date.getUTCDate() + daysToAdd);
  return date.toISOString().slice(0, 10);
}

function diffDays(startDate: string, endDate: string): number {
  const start = new Date(startDate + 'T12:00:00Z').getTime();
  const end = new Date(endDate + 'T12:00:00Z').getTime();
  if (Number.isNaN(start) || Number.isNaN(end) || end < start) return 5;
  return Math.max(1, Math.min(14, Math.round((end - start) / 86400000) + 1));
}

export function calculateBudgetBreakdown(params: {
  travelers: number;
  days: number;
  budgetTarget: number;
  selectedFlight: FlightOption | undefined;
  selectedHotel: HotelOption | undefined;
  itinerary: ItineraryDay[];
  savingsTips?: string[];
}): BudgetBreakdown {
  const travelers = Math.max(1, params.travelers);
  const days = Math.max(1, params.days);
  const nights = Math.max(1, days - 1);

  const transportation = Math.round((params.selectedFlight?.pricePerPerson ?? 450) * travelers);
  const roomsNeeded = Math.max(1, Math.ceil(travelers / 2));
  const accommodation = Math.round(
    (params.selectedHotel?.pricePerNight ?? 140) * nights * roomsNeeded,
  );

  let itineraryActivitySum = 0;
  let foodSum = 0;
  for (const day of params.itinerary) {
    for (const act of day.activities) {
      const cat = (act.category || '').toLowerCase();
      if (cat.includes('food') || cat.includes('dining') || cat.includes('cafe') || cat.includes('culinary')) {
        foodSum += Math.max(0, act.estimatedCost || 0) * travelers;
      } else {
        itineraryActivitySum += Math.max(0, act.estimatedCost || 0) * travelers;
      }
    }
  }

  const baseDailyFoodPerPerson =
    params.selectedHotel?.tier === 'Luxury'
      ? 95
      : params.selectedHotel?.tier === 'Boutique'
        ? 68
        : params.selectedHotel?.tier === 'Budget'
          ? 34
          : 52;

  const food = Math.round(Math.max(foodSum, baseDailyFoodPerPerson * days * travelers));
  const sightseeing = Math.round(Math.max(itineraryActivitySum, 35 * days * travelers));
  const localTransport = Math.round(18 * days * travelers);
  const other = Math.round((transportation + accommodation + food + sightseeing + localTransport) * 0.06);
  const total = transportation + accommodation + food + sightseeing + localTransport + other;
  const perPerson = Math.round(total / travelers);
  const budgetTarget = Math.max(200, Math.round(params.budgetTarget));

  let status: BudgetBreakdown['status'] = 'On Budget';
  if (total < budgetTarget * 0.94) status = 'Under Budget';
  else if (total > budgetTarget * 1.04) status = 'Over Budget';

  const savingsTips = params.savingsTips?.length
    ? params.savingsTips
    : [
        'Travel mid-week or shift departure by 1–2 days to reduce airfare.',
        'Book major attraction passes together for bundled admission discounts.',
        'Stay in a well-connected central neighborhood to cut daily transit fares.',
      ];

  return {
    transportation,
    accommodation,
    food,
    sightseeing,
    localTransport,
    other,
    total,
    perPerson,
    budgetTarget,
    status,
    savingsTips,
  };
}

interface DestinationResearchOutput {
  title: string;
  destination: string;
  country: string;
  origin: string;
  days: number;
  travelers: number;
  budgetTarget: number;
  preferences: string[];
  overview: string;
  bestSeason: string;
  climateNote: string;
  language: string;
  localCurrency: string;
  coordinates: Coordinates;
  attractions: AttractionItem[];
  travelTips: string[];
  safetyNotes: string[];
}

const TravelGraphState = Annotation.Root({
  request: Annotation<TripRequestPayload>,
  threadId: Annotation<string>,
  resolvedOrigin: Annotation<string>({
    reducer: (_, next) => next,
    default: () => 'New York',
  }),
  resolvedDestination: Annotation<string>({
    reducer: (_, next) => next,
    default: () => '',
  }),
  startDate: Annotation<string>({
    reducer: (_, next) => next,
    default: () => addDays(new Date().toISOString().slice(0, 10), 21),
  }),
  endDate: Annotation<string>({
    reducer: (_, next) => next,
    default: () => addDays(new Date().toISOString().slice(0, 10), 25),
  }),
  days: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 5,
  }),
  travelers: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 2,
  }),
  budgetTarget: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 3000,
  }),
  preferences: Annotation<string[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  destinationInfo: Annotation<DestinationResearchOutput | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  externalSources: Annotation<Array<{ title: string; url: string }>>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  flights: Annotation<FlightOption[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  hotels: Annotation<HotelOption[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  selectedFlightId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => '',
  }),
  selectedHotelId: Annotation<string>({
    reducer: (_, next) => next,
    default: () => '',
  }),
  itinerary: Annotation<ItineraryDay[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  budget: Annotation<BudgetBreakdown | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
  optimizationNotes: Annotation<string[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  engineUsed: Annotation<string>({
    reducer: (_, next) => next,
    default: () => 'Gemini',
  }),
  steps: Annotation<AgentStepRecord[]>({
    reducer: (prev, next) => [...prev, ...next],
    default: () => [],
  }),
  finalPlan: Annotation<TravelPlan | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});

export type TravelGraphStateType = typeof TravelGraphState.State;

export type AgentProgressEvent = {
  type: 'agent_start' | 'agent_complete';
  agentName: string;
  stepIndex: number;
  summary: string;
  status?: AgentStepRecord['status'];
};

export async function runTravelPlanningWorkflow(
  request: TripRequestPayload,
  threadId: string,
  onProgress?: (event: AgentProgressEvent) => void,
): Promise<{ plan: TravelPlan; checkpoints: AgentStepRecord[] }> {
  const defaultStart = request.startDate || addDays(new Date().toISOString().slice(0, 10), 21);
  const initialDays = request.days
    ? Math.max(1, Math.min(14, Math.round(request.days)))
    : request.endDate
      ? diffDays(defaultStart, request.endDate)
      : 5;
  const defaultEnd = request.endDate || addDays(defaultStart, initialDays - 1);

  const emit = (event: AgentProgressEvent) => {
    try {
      onProgress?.(event);
    } catch {
      // Never break workflow on SSE write issue
    }
  };

  // Agent 1: Destination Research Agent
  const destinationResearchNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Destination Research Agent',
      stepIndex: 1,
      summary: 'Analyzing travel request, researching attractions, climate, and local safety guidance.',
    });

    const destHint = state.request.destination?.trim() || 'infer from prompt';
    const originHint = state.request.origin?.trim() || 'infer from prompt or default New York';
    const tavilySources = state.request.destination?.trim()
      ? await fetchTavilyResearch(state.request.destination.trim(), state.request.preferences ?? [])
      : [];

    const tavilyContext = tavilySources.length
      ? `\nWeb Research Snippets:\n${tavilySources.map((s) => `- ${s.title}: ${s.snippet}`).join('\n')}`
      : '';

    const { data, engine } = await generateStructuredJson<DestinationResearchOutput>({
      systemInstruction:
        'You are the Destination Research Agent in TripMate AI. Extract structured trip parameters from the user prompt and explicit form fields, then research accurate destination facts, GPS coordinates, 6-8 top attractions, practical travel tips, and safety notes.',
      prompt: `User Request: "${state.request.prompt || `Plan a trip to ${destHint}`}"
Explicit Fields:
- Destination: ${destHint}
- Departure Location: ${originHint}
- Dates: ${state.startDate} to ${state.endDate} (${state.days} days)
- Travelers: ${state.request.travelers ?? 2}
- Budget Target (USD total): ${state.request.budget ?? 3000}
- Preferences: ${(state.request.preferences ?? []).join(', ') || 'balanced sightseeing and culture'}${tavilyContext}

Return accurate latitude/longitude coordinates for the destination city center and each attraction. Prefer explicit field values when provided, otherwise infer sensibly from the user's natural-language request (clamp days between 1 and 14, travelers between 1 and 12, budget between 400 and 50000).`,
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          destination: { type: 'string' },
          country: { type: 'string' },
          origin: { type: 'string' },
          days: { type: 'integer' },
          travelers: { type: 'integer' },
          budgetTarget: { type: 'number' },
          preferences: { type: 'array', items: { type: 'string' } },
          overview: { type: 'string' },
          bestSeason: { type: 'string' },
          climateNote: { type: 'string' },
          language: { type: 'string' },
          localCurrency: { type: 'string' },
          coordinates: {
            type: 'object',
            properties: { lat: { type: 'number' }, lng: { type: 'number' } },
            required: ['lat', 'lng'],
          },
          attractions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                category: { type: 'string' },
                description: { type: 'string' },
                bestTime: { type: 'string' },
                estimatedCost: { type: 'number' },
                coordinates: {
                  type: 'object',
                  properties: { lat: { type: 'number' }, lng: { type: 'number' } },
                  required: ['lat', 'lng'],
                },
              },
              required: ['name', 'category', 'description', 'bestTime', 'estimatedCost', 'coordinates'],
            },
          },
          travelTips: { type: 'array', items: { type: 'string' } },
          safetyNotes: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'title',
          'destination',
          'country',
          'origin',
          'days',
          'travelers',
          'budgetTarget',
          'preferences',
          'overview',
          'bestSeason',
          'climateNote',
          'language',
          'localCurrency',
          'coordinates',
          'attractions',
          'travelTips',
          'safetyNotes',
        ],
      },
    });

    const days = Math.max(1, Math.min(14, Math.round(state.request.days || data.days || state.days)));
    const travelers = Math.max(1, Math.min(12, Math.round(state.request.travelers || data.travelers || 2)));
    const budgetTarget = Math.max(400, Math.round(state.request.budget || data.budgetTarget || 3000));
    const endDate = addDays(state.startDate, days - 1);

    let sources = tavilySources.map((s) => ({ title: s.title, url: s.url }));
    if (!sources.length) {
      const fetched = await fetchTavilyResearch(data.destination, data.preferences);
      sources = fetched.map((s) => ({ title: s.title, url: s.url }));
    }

    const summary = `Researched ${data.destination}, ${data.country} with ${data.attractions.length} attractions${sources.length ? ` and ${sources.length} live web sources` : ''}.`;
    emit({
      type: 'agent_complete',
      agentName: 'Destination Research Agent',
      stepIndex: 1,
      status: 'completed',
      summary,
    });

    return {
      destinationInfo: { ...data, days, travelers, budgetTarget },
      resolvedDestination: data.destination,
      resolvedOrigin: data.origin || state.resolvedOrigin,
      days,
      endDate,
      travelers,
      budgetTarget,
      preferences: state.request.preferences?.length ? state.request.preferences : data.preferences,
      externalSources: sources,
      engineUsed: engine,
      steps: [
        {
          agentName: 'Destination Research Agent',
          stepIndex: 1,
          status: 'completed',
          summary,
          durationMs: Date.now() - startMs,
        },
      ],
    };
  };

  // Agent 2: Flight Research Agent
  const flightResearchNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Flight Research Agent',
      stepIndex: 2,
      summary: `Comparing flight routes from ${state.resolvedOrigin} to ${state.resolvedDestination}.`,
    });

    const liveFlights = await fetchAviationStackFlights(
      state.resolvedOrigin,
      state.resolvedDestination,
    );
    const liveContext = liveFlights.length
      ? `\nLive AviationStack Flights Found:\n${liveFlights
          .map(
            (f) =>
              `- ${f.airline} ${f.flightNumber}: ${f.departureAirport} (${f.departureTime}) -> ${f.arrivalAirport} (${f.arrivalTime}) [${f.status}]`,
          )
          .join('\n')}`
      : '';

    const { data } = await generateStructuredJson<{ flights: FlightOption[] }>({
      systemInstruction:
        'You are the Flight Research Agent in TripMate AI. Generate 3 realistic round-trip flight options (1 value/budget, 1 balanced nonstop/recommended, 1 premium comfort) using authentic airlines and IATA airport codes. Round-trip pricePerPerson should be realistic USD estimates.',
      prompt: `Route: ${state.resolvedOrigin} to ${state.resolvedDestination}
Dates: ${state.startDate} to ${state.endDate}
Travelers: ${state.travelers}
Target Total Budget: $${state.budgetTarget}${liveContext}

Return 3 distinct flight options with unique ids ("flight-1", "flight-2", "flight-3"). Set source to "${liveFlights.length ? 'AviationStack + Estimate' : 'Route Estimate'}".`,
      schema: {
        type: 'object',
        properties: {
          flights: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                airline: { type: 'string' },
                flightNumber: { type: 'string' },
                departureAirport: { type: 'string' },
                arrivalAirport: { type: 'string' },
                departureTime: { type: 'string' },
                arrivalTime: { type: 'string' },
                duration: { type: 'string' },
                stops: { type: 'string' },
                cabinClass: { type: 'string' },
                pricePerPerson: { type: 'number' },
                source: { type: 'string' },
                recommended: { type: 'boolean' },
              },
              required: [
                'id',
                'airline',
                'flightNumber',
                'departureAirport',
                'arrivalAirport',
                'departureTime',
                'arrivalTime',
                'duration',
                'stops',
                'cabinClass',
                'pricePerPerson',
                'source',
              ],
            },
          },
        },
        required: ['flights'],
      },
      thinkingLevel: 'minimal',
    });

    const flights = (data.flights ?? []).map((f, idx) => ({
      ...f,
      id: f.id || `flight-${idx + 1}`,
      pricePerPerson: Math.max(95, Math.round(f.pricePerPerson)),
    }));
    const recommended = flights.find((f) => f.recommended) ?? flights[0];
    const summary = liveFlights.length
      ? `Found ${flights.length} flight options enriched with ${liveFlights.length} live AviationStack schedules.`
      : `Compared ${flights.length} realistic flight options from ${state.resolvedOrigin} to ${state.resolvedDestination}.`;

    emit({
      type: 'agent_complete',
      agentName: 'Flight Research Agent',
      stepIndex: 2,
      status: 'completed',
      summary,
    });

    return {
      flights,
      selectedFlightId: recommended?.id || 'flight-1',
      steps: [
        {
          agentName: 'Flight Research Agent',
          stepIndex: 2,
          status: 'completed',
          summary,
          durationMs: Date.now() - startMs,
        },
      ],
    };
  };

  // Agent 3: Hotel Research Agent
  const hotelResearchNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Hotel Research Agent',
      stepIndex: 3,
      summary: `Curating accommodation options across Budget, Mid-Range, Boutique, and Luxury tiers in ${state.resolvedDestination}.`,
    });

    const nights = Math.max(1, state.days - 1);
    const center = state.destinationInfo?.coordinates ?? { lat: 35.6762, lng: 139.6503 };

    const { data } = await generateStructuredJson<{ hotels: HotelOption[] }>({
      systemInstruction:
        'You are the Hotel Research Agent in TripMate AI. Suggest 4 realistic, well-known style accommodations (one Budget, one Mid-Range, one Boutique, one Luxury) in prime neighborhoods of the destination with accurate nearby GPS coordinates.',
      prompt: `Destination: ${state.resolvedDestination}, ${state.destinationInfo?.country ?? ''}
Center Coordinates: lat ${center.lat}, lng ${center.lng}
Stay: ${nights} nights (${state.startDate} to ${state.endDate}), ${state.travelers} travelers
Budget Target (total trip): $${state.budgetTarget}
Preferences: ${state.preferences.join(', ') || 'central, well-reviewed'}

Return 4 hotels with unique ids ("hotel-1" through "hotel-4"), realistic pricePerNight in USD, totalPrice = pricePerNight * ${nights}, and mark one recommended hotel aligned with the budget and preferences.`,
      schema: {
        type: 'object',
        properties: {
          hotels: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                name: { type: 'string' },
                neighborhood: { type: 'string' },
                tier: { type: 'string', enum: ['Budget', 'Boutique', 'Mid-Range', 'Luxury'] },
                rating: { type: 'number' },
                pricePerNight: { type: 'number' },
                totalPrice: { type: 'number' },
                amenities: { type: 'array', items: { type: 'string' } },
                description: { type: 'string' },
                coordinates: {
                  type: 'object',
                  properties: { lat: { type: 'number' }, lng: { type: 'number' } },
                  required: ['lat', 'lng'],
                },
                recommended: { type: 'boolean' },
              },
              required: [
                'id',
                'name',
                'neighborhood',
                'tier',
                'rating',
                'pricePerNight',
                'totalPrice',
                'amenities',
                'description',
                'coordinates',
              ],
            },
          },
        },
        required: ['hotels'],
      },
      thinkingLevel: 'minimal',
    });

    const roomsNeeded = Math.max(1, Math.ceil(state.travelers / 2));
    const hotels = (data.hotels ?? []).map((h, idx) => {
      const pricePerNight = Math.max(45, Math.round(h.pricePerNight));
      return {
        ...h,
        id: h.id || `hotel-${idx + 1}`,
        pricePerNight,
        totalPrice: pricePerNight * nights * roomsNeeded,
        rating: Math.min(5, Math.max(3.4, Number(h.rating.toFixed(1)))),
      };
    });
    const recommended = hotels.find((h) => h.recommended) ?? hotels[1] ?? hotels[0];
    const summary = `Shortlisted ${hotels.length} accommodations across neighborhoods in ${state.resolvedDestination}.`;

    emit({
      type: 'agent_complete',
      agentName: 'Hotel Research Agent',
      stepIndex: 3,
      status: 'completed',
      summary,
    });

    return {
      hotels,
      selectedHotelId: recommended?.id || 'hotel-1',
      steps: [
        {
          agentName: 'Hotel Research Agent',
          stepIndex: 3,
          status: 'completed',
          summary,
          durationMs: Date.now() - startMs,
        },
      ],
    };
  };

  // Agent 4: Itinerary Planning Agent
  const itineraryPlanningNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Itinerary Planning Agent',
      stepIndex: 4,
      summary: `Building a personalized ${state.days}-day itinerary balancing pacing, dining, and top sights.`,
    });

    const attractionsList = (state.destinationInfo?.attractions ?? [])
      .map((a) => `- ${a.name} (${a.category}, ~$${a.estimatedCost}, lat:${a.coordinates.lat}, lng:${a.coordinates.lng})`)
      .join('\n');

    const { data } = await generateStructuredJson<{ itinerary: ItineraryDay[] }>({
      systemInstruction:
        'You are the Itinerary Planning Agent in TripMate AI. Design a thoughtful, geographically grouped day-by-day itinerary with 3-4 activities per day (morning, midday/lunch, afternoon, evening). Keep coordinates accurate near the destination city.',
      prompt: `Destination: ${state.resolvedDestination}, ${state.destinationInfo?.country ?? ''}
Duration: ${state.days} days (${state.startDate} to ${state.endDate})
Travelers: ${state.travelers}
Preferences: ${state.preferences.join(', ') || 'culture, food, iconic sights'}
User Request: "${state.request.prompt}"
Key Attractions to incorporate:
${attractionsList}

For each day 1..${state.days}, include date (starting ${state.startDate}), theme, short summary, 3-4 activities with time (e.g. "09:00 AM"), title, location, description, category ("Sightseeing", "Dining", "Culture", "Nature", "Adventure", "Shopping", or "Relaxation"), estimatedCost per person in USD, duration, and accurate coordinates.`,
      schema: {
        type: 'object',
        properties: {
          itinerary: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                day: { type: 'integer' },
                date: { type: 'string' },
                theme: { type: 'string' },
                summary: { type: 'string' },
                dailyCost: { type: 'number' },
                activities: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      time: { type: 'string' },
                      title: { type: 'string' },
                      location: { type: 'string' },
                      description: { type: 'string' },
                      category: { type: 'string' },
                      estimatedCost: { type: 'number' },
                      duration: { type: 'string' },
                      coordinates: {
                        type: 'object',
                        properties: { lat: { type: 'number' }, lng: { type: 'number' } },
                        required: ['lat', 'lng'],
                      },
                    },
                    required: [
                      'time',
                      'title',
                      'location',
                      'description',
                      'category',
                      'estimatedCost',
                      'duration',
                      'coordinates',
                    ],
                  },
                },
              },
              required: ['day', 'date', 'theme', 'summary', 'activities', 'dailyCost'],
            },
          },
        },
        required: ['itinerary'],
      },
      thinkingLevel: 'low',
    });

    const itinerary = (data.itinerary ?? []).map((day, idx) => {
      const activities = day.activities ?? [];
      const sumPerPerson = activities.reduce((acc, a) => acc + Math.max(0, a.estimatedCost || 0), 0);
      return {
        ...day,
        day: idx + 1,
        date: addDays(state.startDate, idx),
        activities,
        dailyCost: Math.round(sumPerPerson * state.travelers),
      };
    });

    const summary = `Crafted ${itinerary.length} curated days with ${itinerary.reduce((s, d) => s + d.activities.length, 0)} scheduled stops.`;
    emit({
      type: 'agent_complete',
      agentName: 'Itinerary Planning Agent',
      stepIndex: 4,
      status: 'completed',
      summary,
    });

    return {
      itinerary,
      steps: [
        {
          agentName: 'Itinerary Planning Agent',
          stepIndex: 4,
          status: 'completed',
          summary,
          durationMs: Date.now() - startMs,
        },
      ],
    };
  };

  // Agent 5: Budget Calculation Agent
  const budgetCalculationNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Budget Calculation Agent',
      stepIndex: 5,
      summary: 'Calculating flights, hotel nights, meals, sightseeing, transit, and contingency totals.',
    });

    const selectedFlight =
      state.flights.find((f) => f.id === state.selectedFlightId) ?? state.flights[0];
    const selectedHotel =
      state.hotels.find((h) => h.id === state.selectedHotelId) ?? state.hotels[0];

    const budget = calculateBudgetBreakdown({
      travelers: state.travelers,
      days: state.days,
      budgetTarget: state.budgetTarget,
      selectedFlight,
      selectedHotel,
      itinerary: state.itinerary,
    });

    const summary = `Estimated total: $${budget.total.toLocaleString()} ($${budget.perPerson.toLocaleString()}/person) — ${budget.status}.`;
    emit({
      type: 'agent_complete',
      agentName: 'Budget Calculation Agent',
      stepIndex: 5,
      status: 'completed',
      summary,
    });

    return {
      budget,
      steps: [
        {
          agentName: 'Budget Calculation Agent',
          stepIndex: 5,
          status: 'completed',
          summary,
          durationMs: Date.now() - startMs,
        },
      ],
    };
  };

  // Agent 6: Travel Optimization Agent (conditional)
  const travelOptimizationNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Travel Optimization Agent',
      stepIndex: 6,
      summary: 'Optimizing flight, hotel tier, and paid activities to align closer to your target budget.',
    });

    const notes: string[] = [];
    const cheapestFlight = [...state.flights].sort((a, b) => a.pricePerPerson - b.pricePerPerson)[0];
    const cheapestHotel = [...state.hotels].sort((a, b) => a.pricePerNight - b.pricePerNight)[0];
    let selectedFlightId = state.selectedFlightId;
    let selectedHotelId = state.selectedHotelId;
    const prevFlight = state.flights.find((f) => f.id === selectedFlightId);
    const prevHotel = state.hotels.find((h) => h.id === selectedHotelId);

    if (cheapestFlight && prevFlight && cheapestFlight.pricePerPerson < prevFlight.pricePerPerson) {
      const saved = (prevFlight.pricePerPerson - cheapestFlight.pricePerPerson) * state.travelers;
      selectedFlightId = cheapestFlight.id;
      notes.push(
        `Switched flight to ${cheapestFlight.airline} ${cheapestFlight.flightNumber} to save ~$${saved.toLocaleString()}.`,
      );
    }

    if (cheapestHotel && prevHotel && cheapestHotel.pricePerNight < prevHotel.pricePerNight) {
      const nights = Math.max(1, state.days - 1);
      const rooms = Math.max(1, Math.ceil(state.travelers / 2));
      const saved = (prevHotel.pricePerNight - cheapestHotel.pricePerNight) * nights * rooms;
      selectedHotelId = cheapestHotel.id;
      notes.push(
        `Selected ${cheapestHotel.name} (${cheapestHotel.tier}) to save ~$${saved.toLocaleString()} on stays.`,
      );
    }

    const updatedBudget = calculateBudgetBreakdown({
      travelers: state.travelers,
      days: state.days,
      budgetTarget: state.budgetTarget,
      selectedFlight: state.flights.find((f) => f.id === selectedFlightId) ?? state.flights[0],
      selectedHotel: state.hotels.find((h) => h.id === selectedHotelId) ?? state.hotels[0],
      itinerary: state.itinerary,
      savingsTips: [
        ...notes,
        'Choose neighborhood eateries and local rail passes to save 15–20% on daily spending.',
        'Reserve free walking tours and municipal museum free-entry hours early.',
      ],
    });

    if (updatedBudget.total > state.budgetTarget) {
      notes.push(
        `Optimized total is $${updatedBudget.total.toLocaleString()}. Consider shortening by 1 night or using the AI assistant to swap paid tours for free landmarks.`,
      );
    }

    const summary = notes.length
      ? `Applied ${notes.length} budget optimization${notes.length > 1 ? 's' : ''}; new total is $${updatedBudget.total.toLocaleString()}.`
      : 'Reviewed options — current selections already represent best value.';

    emit({
      type: 'agent_complete',
      agentName: 'Travel Optimization Agent',
      stepIndex: 6,
      status: 'completed',
      summary,
    });

    return {
      selectedFlightId,
      selectedHotelId,
      budget: updatedBudget,
      optimizationNotes: notes,
      steps: [
        {
          agentName: 'Travel Optimization Agent',
          stepIndex: 6,
          status: 'completed',
          summary,
          durationMs: Date.now() - startMs,
        },
      ],
    };
  };

  // Agent 7: Final Recommendation Agent
  const finalRecommendationNode = async (state: TravelGraphStateType) => {
    const startMs = Date.now();
    emit({
      type: 'agent_start',
      agentName: 'Final Recommendation Agent',
      stepIndex: 7,
      summary: 'Assembling your personalized multi-agent travel plan, map coordinates, and budget summary.',
    });

    const dest = state.destinationInfo;
    const budget = state.budget!;
    const completedSteps: AgentStepRecord[] = [
      ...state.steps,
      {
        agentName: 'Final Recommendation Agent',
        stepIndex: 7,
        status: 'completed',
        summary: `Finalized ${state.days}-day plan for ${state.resolvedDestination} with ${budget.status.toLowerCase()} estimate.`,
        durationMs: Date.now() - startMs,
      },
    ];

    const finalPlan: TravelPlan = {
      title: dest?.title || `${state.days}-Day ${state.resolvedDestination} Escape`,
      destination: state.resolvedDestination,
      country: dest?.country || '',
      origin: state.resolvedOrigin,
      startDate: state.startDate,
      endDate: state.endDate,
      days: state.days,
      travelers: state.travelers,
      budgetTarget: state.budgetTarget,
      currency: 'USD',
      preferences: state.preferences,
      overview: dest?.overview || `A thoughtfully paced ${state.days}-day itinerary exploring ${state.resolvedDestination}.`,
      bestSeason: dest?.bestSeason || 'Spring & Autumn',
      climateNote: dest?.climateNote || 'Check local forecast before packing.',
      language: dest?.language || 'Local language / English widely spoken',
      localCurrency: dest?.localCurrency || 'Local Currency',
      coordinates: dest?.coordinates || { lat: 35.6762, lng: 139.6503 },
      attractions: dest?.attractions || [],
      flights: state.flights,
      hotels: state.hotels,
      selectedFlightId: state.selectedFlightId || state.flights[0]?.id || 'flight-1',
      selectedHotelId: state.selectedHotelId || state.hotels[0]?.id || 'hotel-1',
      itinerary: state.itinerary,
      budget,
      travelTips: dest?.travelTips || [],
      safetyNotes: dest?.safetyNotes || [],
      optimizationNotes: state.optimizationNotes,
      externalSources: state.externalSources,
      agentSteps: completedSteps,
      engineUsed: state.engineUsed,
    };

    emit({
      type: 'agent_complete',
      agentName: 'Final Recommendation Agent',
      stepIndex: 7,
      status: 'completed',
      summary: `Plan ready for ${finalPlan.destination}.`,
    });

    return {
      finalPlan,
      steps: [completedSteps[completedSteps.length - 1]],
    };
  };

  // Conditional routing edge
  const shouldOptimizeRoute = (state: TravelGraphStateType) => {
    if (state.budget && state.budget.total > state.budgetTarget * 1.04) {
      return 'travel_optimization';
    }
    emit({
      type: 'agent_complete',
      agentName: 'Travel Optimization Agent',
      stepIndex: 6,
      status: 'skipped',
      summary: 'Budget target met — no cost reductions required.',
    });
    return 'final_recommendation';
  };

  const graph = new StateGraph(TravelGraphState)
    .addNode('destination_research', destinationResearchNode)
    .addNode('flight_research', flightResearchNode)
    .addNode('hotel_research', hotelResearchNode)
    .addNode('itinerary_planning', itineraryPlanningNode)
    .addNode('budget_calculation', budgetCalculationNode)
    .addNode('travel_optimization', travelOptimizationNode)
    .addNode('final_recommendation', finalRecommendationNode)
    .addEdge(START, 'destination_research')
    .addEdge('destination_research', 'flight_research')
    .addEdge('destination_research', 'hotel_research')
    .addEdge('flight_research', 'itinerary_planning')
    .addEdge('hotel_research', 'itinerary_planning')
    .addEdge('itinerary_planning', 'budget_calculation')
    .addConditionalEdges('budget_calculation', shouldOptimizeRoute, {
      travel_optimization: 'travel_optimization',
      final_recommendation: 'final_recommendation',
    })
    .addEdge('travel_optimization', 'final_recommendation')
    .addEdge('final_recommendation', END);

  const compiled = graph.compile();

  const result = await compiled.invoke({
    request,
    threadId,
    resolvedOrigin: request.origin?.trim() || 'New York',
    resolvedDestination: request.destination?.trim() || '',
    startDate: defaultStart,
    endDate: defaultEnd,
    days: initialDays,
    travelers: request.travelers ? Math.max(1, Math.min(12, Math.round(request.travelers))) : 2,
    budgetTarget: request.budget ? Math.max(400, Math.round(request.budget)) : 3000,
    preferences: request.preferences ?? [],
  });

  if (!result.finalPlan) {
    throw new Error('The multi-agent workflow completed without producing a travel plan.');
  }

  // Deduplicate checkpoints by stepIndex keeping latest
  const stepMap = new Map<number, AgentStepRecord>();
  for (const s of result.finalPlan.agentSteps ?? []) {
    stepMap.set(s.stepIndex, s);
  }
  if (!stepMap.has(6)) {
    stepMap.set(6, {
      agentName: 'Travel Optimization Agent',
      stepIndex: 6,
      status: 'skipped',
      summary: 'Budget target met — no cost reductions required.',
    });
  }
  const checkpoints = Array.from(stepMap.values()).sort((a, b) => a.stepIndex - b.stepIndex);
  result.finalPlan.agentSteps = checkpoints;

  return {
    plan: result.finalPlan,
    checkpoints,
  };
}
