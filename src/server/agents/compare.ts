import type { DestinationComparison } from '../../types/travel.ts';
import { generateStructuredJson } from './llm.ts';

export async function compareDestinations(params: {
  first: string;
  second: string;
  origin?: string;
  travelers?: number;
  budget?: number;
  preferences?: string[];
}): Promise<DestinationComparison> {
  const { data } = await generateStructuredJson<DestinationComparison>({
    systemInstruction:
      'You are a senior travel strategist for TripMate AI. Compare two travel destinations objectively across cost, flight duration, culture, food, scenery, family suitability, and value. Provide realistic numeric comparison metrics on a 1-100 scale for charting.',
    prompt: `Compare "${params.first}" vs "${params.second}"
Departure: ${params.origin || 'New York'}
Travelers: ${params.travelers ?? 2}
Target Budget: $${params.budget ?? 3500}
Interests: ${(params.preferences ?? []).join(', ') || 'culture, food, sightseeing'}

Provide realistic estimatedCostPerPerson (USD for a 5-day trip), flight duration string, bestSeason, idealDays, highlights (3-4 each), considerations (2-3 each), coordinates, and 5 category metrics ("Value", "Food & Dining", "Culture & History", "Nature & Scenery", "Ease of Transit") scored 0-100.`,
    schema: {
      type: 'object',
      properties: {
        summary: { type: 'string' },
        winnerRecommendation: { type: 'string' },
        destinations: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              country: { type: 'string' },
              bestFor: { type: 'string' },
              estimatedCostPerPerson: { type: 'number' },
              flightDuration: { type: 'string' },
              bestSeason: { type: 'string' },
              idealDays: { type: 'integer' },
              highlights: { type: 'array', items: { type: 'string' } },
              considerations: { type: 'array', items: { type: 'string' } },
              coordinates: {
                type: 'object',
                properties: { lat: { type: 'number' }, lng: { type: 'number' } },
                required: ['lat', 'lng'],
              },
            },
            required: [
              'name',
              'country',
              'bestFor',
              'estimatedCostPerPerson',
              'flightDuration',
              'bestSeason',
              'idealDays',
              'highlights',
              'considerations',
              'coordinates',
            ],
          },
        },
        categories: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              metric: { type: 'string' },
              firstValue: { type: 'number' },
              secondValue: { type: 'number' },
              firstLabel: { type: 'string' },
              secondLabel: { type: 'string' },
            },
            required: ['metric', 'firstValue', 'secondValue', 'firstLabel', 'secondLabel'],
          },
        },
      },
      required: ['summary', 'winnerRecommendation', 'destinations', 'categories'],
    },
    thinkingLevel: 'low',
  });

  return data;
}
