import type { TravelPlan } from '../../types/travel.ts';
import { calculateBudgetBreakdown } from './graph.ts';
import { generateStructuredJson } from './llm.ts';

interface AssistantUpdateResult {
  reply: string;
  changesSummary: string[];
  updatedPlan: TravelPlan;
}

export async function runTravelAssistantUpdate(params: {
  message: string;
  currentPlan: TravelPlan;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<AssistantUpdateResult> {
  const { message, currentPlan, history } = params;
  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'User' : 'Assistant'}: ${h.content}`)
    .join('\n');

  const compactPlan = {
    title: currentPlan.title,
    destination: currentPlan.destination,
    country: currentPlan.country,
    origin: currentPlan.origin,
    startDate: currentPlan.startDate,
    endDate: currentPlan.endDate,
    days: currentPlan.days,
    travelers: currentPlan.travelers,
    budgetTarget: currentPlan.budgetTarget,
    preferences: currentPlan.preferences,
    selectedFlightId: currentPlan.selectedFlightId,
    selectedHotelId: currentPlan.selectedHotelId,
    flights: currentPlan.flights,
    hotels: currentPlan.hotels,
    itinerary: currentPlan.itinerary,
    budgetTotal: currentPlan.budget.total,
    travelTips: currentPlan.travelTips,
  };

  const { data } = await generateStructuredJson<{
    reply: string;
    changesSummary: string[];
    title: string;
    days: number;
    travelers: number;
    budgetTarget: number;
    preferences: string[];
    selectedFlightId: string;
    selectedHotelId: string;
    hotels: TravelPlan['hotels'];
    itinerary: TravelPlan['itinerary'];
    travelTips: string[];
    optimizationNotes: string[];
    shouldUpdatePlan: boolean;
  }>({
    systemInstruction:
      'You are the TripMate AI conversational travel planner assistant. When the user asks to modify the current trip (reduce budget, cheaper hotels, add attractions, change number of days, family-friendly pacing, swap activities), ACTUALLY MODIFY the structured travel plan directly and summarize the exact changes. If they ask a comparison or general advice question without changing the plan, set shouldUpdatePlan=false and keep the existing itinerary intact while giving a crisp, practical answer.',
    prompt: `Recent Conversation:
${recentHistory || 'None yet.'}

Current Travel Plan (JSON):
${JSON.stringify(compactPlan)}

User Message: "${message}"

Instructions:
- Keep coordinates valid and near ${currentPlan.destination}.
- Keep unique ids for hotels and flights.
- If adding days, append realistic new days with dates continuing from ${currentPlan.startDate}. If shortening days, trim cleanly.
- If reducing budget or asking for cheaper hotels, select or add a lower-cost hotel option and adjust paid activities/budgetTarget accordingly.
- Provide 2-4 crisp bullet strings in changesSummary describing what changed.`,
    schema: {
      type: 'object',
      properties: {
        reply: { type: 'string' },
        changesSummary: { type: 'array', items: { type: 'string' } },
        shouldUpdatePlan: { type: 'boolean' },
        title: { type: 'string' },
        days: { type: 'integer' },
        travelers: { type: 'integer' },
        budgetTarget: { type: 'number' },
        preferences: { type: 'array', items: { type: 'string' } },
        selectedFlightId: { type: 'string' },
        selectedHotelId: { type: 'string' },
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
        travelTips: { type: 'array', items: { type: 'string' } },
        optimizationNotes: { type: 'array', items: { type: 'string' } },
      },
      required: [
        'reply',
        'changesSummary',
        'shouldUpdatePlan',
        'title',
        'days',
        'travelers',
        'budgetTarget',
        'preferences',
        'selectedFlightId',
        'selectedHotelId',
        'hotels',
        'itinerary',
        'travelTips',
        'optimizationNotes',
      ],
    },
    thinkingLevel: 'low',
  });

  if (!data.shouldUpdatePlan) {
    return {
      reply: data.reply,
      changesSummary: data.changesSummary ?? [],
      updatedPlan: currentPlan,
    };
  }

  const days = Math.max(1, Math.min(14, Math.round(data.days || data.itinerary.length || currentPlan.days)));
  const travelers = Math.max(1, Math.min(12, Math.round(data.travelers || currentPlan.travelers)));
  const budgetTarget = Math.max(400, Math.round(data.budgetTarget || currentPlan.budgetTarget));
  const nights = Math.max(1, days - 1);
  const rooms = Math.max(1, Math.ceil(travelers / 2));

  const updatedHotels = (data.hotels?.length ? data.hotels : currentPlan.hotels).map((h) => ({
    ...h,
    pricePerNight: Math.max(40, Math.round(h.pricePerNight)),
    totalPrice: Math.max(40, Math.round(h.pricePerNight)) * nights * rooms,
  }));

  const startDateObj = new Date(currentPlan.startDate + 'T12:00:00Z');
  const getDateOffset = (offset: number) => {
    const d = new Date(startDateObj.getTime());
    if (Number.isNaN(d.getTime())) return currentPlan.startDate;
    d.setUTCDate(d.getUTCDate() + offset);
    return d.toISOString().slice(0, 10);
  };

  const normalizedItinerary = (data.itinerary?.length ? data.itinerary : currentPlan.itinerary)
    .slice(0, days)
    .map((day, idx) => {
      const activities = day.activities ?? [];
      const sum = activities.reduce((acc, a) => acc + Math.max(0, a.estimatedCost || 0), 0);
      return {
        ...day,
        day: idx + 1,
        date: getDateOffset(idx),
        dailyCost: Math.round(sum * travelers),
      };
    });

  const selectedFlight =
    currentPlan.flights.find((f) => f.id === data.selectedFlightId) ??
    currentPlan.flights.find((f) => f.id === currentPlan.selectedFlightId) ??
    currentPlan.flights[0];

  const selectedHotel =
    updatedHotels.find((h) => h.id === data.selectedHotelId) ??
    updatedHotels.find((h) => h.id === currentPlan.selectedHotelId) ??
    updatedHotels[0];

  const updatedBudget = calculateBudgetBreakdown({
    travelers,
    days,
    budgetTarget,
    selectedFlight,
    selectedHotel,
    itinerary: normalizedItinerary,
    savingsTips: currentPlan.budget.savingsTips,
  });

  const updatedPlan: TravelPlan = {
    ...currentPlan,
    title: data.title || currentPlan.title,
    days,
    endDate: getDateOffset(days - 1),
    travelers,
    budgetTarget,
    preferences: data.preferences?.length ? data.preferences : currentPlan.preferences,
    selectedFlightId: selectedFlight?.id || currentPlan.selectedFlightId,
    selectedHotelId: selectedHotel?.id || currentPlan.selectedHotelId,
    hotels: updatedHotels,
    itinerary: normalizedItinerary,
    budget: updatedBudget,
    travelTips: data.travelTips?.length ? data.travelTips : currentPlan.travelTips,
    optimizationNotes: data.optimizationNotes?.length
      ? data.optimizationNotes
      : currentPlan.optimizationNotes,
  };

  return {
    reply: data.reply,
    changesSummary: data.changesSummary ?? [],
    updatedPlan,
  };
}
