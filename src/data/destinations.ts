export interface PopularDestination {
  id: string;
  name: string;
  country: string;
  tagline: string;
  avgBudget: number;
  bestDays: number;
  season: string;
  image: string;
  preferences: string[];
  prompt: string;
  gradientFallback: string;
}

export const HERO_IMAGE = '/src/assets/images/hero_travel_vista_1798017284976.jpg';

export const POPULAR_DESTINATIONS: PopularDestination[] = [
  {
    id: 'kyoto',
    name: 'Kyoto',
    country: 'Japan',
    tagline: 'Centuries-old temples, bamboo groves, and serene tea houses.',
    avgBudget: 3200,
    bestDays: 6,
    season: 'Mar – May, Oct – Nov',
    image: '/src/assets/images/dest_kyoto_1798017284828.jpg',
    preferences: ['Temples', 'Nature', 'Relaxation'],
    prompt:
      'Plan a 6-day cultural trip to Kyoto for 2 travelers focused on temples, scenic walks, quiet tea houses, and great local dining.',
    gradientFallback: 'from-sky-100 via-blue-50 to-slate-100',
  },
  {
    id: 'bali',
    name: 'Bali',
    country: 'Indonesia',
    tagline: 'Terraced rice valleys, sacred water temples, and warm coastal breezes.',
    avgBudget: 2400,
    bestDays: 7,
    season: 'Apr – Oct',
    image: '/src/assets/images/dest_bali_1798017285170.jpg',
    preferences: ['Beaches', 'Nature', 'Temples', 'Relaxation'],
    prompt:
      'Create a relaxing 7-day getaway to Ubud and coastal Bali for 2 travelers with emerald rice terraces, water temples, spa time, and beaches.',
    gradientFallback: 'from-emerald-50 via-sky-50 to-blue-100',
  },
  {
    id: 'swiss-alps',
    name: 'Swiss Alps',
    country: 'Switzerland',
    tagline: 'Glacier-fed turquoise lakes, panoramic alpine trains, and timber villages.',
    avgBudget: 4400,
    bestDays: 5,
    season: 'Jun – Sep, Dec – Feb',
    image: '/src/assets/images/dest_swiss_alps_1798017285380.jpg',
    preferences: ['Nature', 'Adventure', 'Relaxation'],
    prompt:
      'Design a 5-day scenic alpine journey around Interlaken and Lake Brienz in Switzerland with panoramic trains, boat cruises, and easy mountain hikes.',
    gradientFallback: 'from-blue-100 via-sky-50 to-slate-100',
  },
  {
    id: 'amalfi',
    name: 'Amalfi Coast',
    country: 'Italy',
    tagline: 'Cliffside lemon groves, coastal ferries, and sunlit Mediterranean harbors.',
    avgBudget: 3800,
    bestDays: 5,
    season: 'May – Sep',
    image: '/src/assets/images/dest_amalfi_1798017285680.jpg',
    preferences: ['Beaches', 'Relaxation', 'Shopping'],
    prompt:
      'Plan a 5-day Amalfi Coast escape featuring Positano, Ravello gardens, ferry day trips, waterfront dining, and relaxed coastal pacing.',
    gradientFallback: 'from-sky-100 via-indigo-50 to-blue-50',
  },
  {
    id: 'singapore',
    name: 'Singapore',
    country: 'Singapore',
    tagline: 'Futuristic botanical domes, vibrant hawker heritage, and bayfront architecture.',
    avgBudget: 2900,
    bestDays: 4,
    season: 'Feb – Apr, Year-round',
    image: '/src/assets/images/dest_singapore_1798017284338.jpg',
    preferences: ['Shopping', 'Nature', 'Relaxation'],
    prompt:
      'Build a 4-day urban discovery trip to Singapore for 2 travelers covering Marina Bay, Gardens by the Bay, heritage neighborhoods, and hawker food.',
    gradientFallback: 'from-sky-50 via-blue-100 to-slate-100',
  },
];

export const TRAVEL_PREFERENCES = [
  'Adventure',
  'Nature',
  'Temples',
  'Beaches',
  'Shopping',
  'Relaxation',
  'Food & Dining',
  'Culture',
  'Family-Friendly',
];

export function matchDestinationImage(destination: string): string {
  const lower = destination.toLowerCase();
  if (lower.includes('kyoto') || lower.includes('japan') || lower.includes('osaka') || lower.includes('tokyo')) {
    return '/src/assets/images/dest_kyoto_1798017284828.jpg';
  }
  if (lower.includes('bali') || lower.includes('ubud') || lower.includes('indonesia')) {
    return '/src/assets/images/dest_bali_1798017285170.jpg';
  }
  if (lower.includes('swiss') || lower.includes('interlaken') || lower.includes('zurich') || lower.includes('alps') || lower.includes('brienz')) {
    return '/src/assets/images/dest_swiss_alps_1798017285380.jpg';
  }
  if (lower.includes('amalfi') || lower.includes('positano') || lower.includes('italy') || lower.includes('rome') || lower.includes('capri')) {
    return '/src/assets/images/dest_amalfi_1798017285680.jpg';
  }
  if (lower.includes('singapore') || lower.includes('marina bay')) {
    return '/src/assets/images/dest_singapore_1798017284338.jpg';
  }
  return HERO_IMAGE;
}

export const ASSISTANT_SUGGESTIONS = [
  'Reduce my travel budget',
  'Suggest cheaper hotels',
  'Add more tourist attractions',
  'Change my trip to 5 days',
  'Make the trip suitable for a family',
  'Swap Day 2 to a slower relaxing pace',
];
