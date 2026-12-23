import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Compass,
  Hotel,
  MapPin,
  Plane,
  Search,
  Users,
  Wallet,
} from 'lucide-react';
import {
  HERO_IMAGE,
  POPULAR_DESTINATIONS,
  TRAVEL_PREFERENCES,
  type PopularDestination,
} from '../data/destinations';
import type { TripRequestPayload } from '../types/travel';

interface HomeViewProps {
  onGenerate: (payload: TripRequestPayload) => void;
  isGenerating: boolean;
  error: string | null;
  defaultOrigin?: string;
  defaultTravelers?: number;
  defaultBudget?: number;
  defaultPreferences?: string[];
}

function getDefaultDate(offsetDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

const FEATURES = [
  {
    index: '01',
    icon: Compass,
    title: 'Multi-Agent Research',
    description:
      'Specialized agents collaborate on destination discovery, local timing, safety guidance, and weather fit.',
  },
  {
    index: '02',
    icon: Plane,
    title: 'Smart Flight & Stay Options',
    description:
      'Compare value, balanced, and comfort flights alongside four curated hotel tiers across prime neighborhoods.',
  },
  {
    index: '03',
    icon: Wallet,
    title: 'Budget-Aware Planning',
    description:
      'Every itinerary runs through automatic cost calculation and optimization to stay aligned with your target budget.',
  },
  {
    index: '04',
    icon: Hotel,
    title: 'Conversational Trip Editing',
    description:
      'Refine your existing plan naturally—swap hotels, trim days, or adjust for families without starting over.',
  },
];

export function HomeView({
  onGenerate,
  isGenerating,
  error,
  defaultOrigin,
  defaultTravelers,
  defaultBudget,
  defaultPreferences,
}: HomeViewProps) {
  const [prompt, setPrompt] = useState('');
  const [destination, setDestination] = useState('');
  const [origin, setOrigin] = useState(defaultOrigin || 'New York');
  const [startDate, setStartDate] = useState(() => getDefaultDate(21));
  const [endDate, setEndDate] = useState(() => getDefaultDate(26));
  const [travelers, setTravelers] = useState(defaultTravelers || 2);
  const [budget, setBudget] = useState(defaultBudget || 3200);
  const [preferences, setPreferences] = useState<string[]>(
    defaultPreferences?.length ? defaultPreferences : ['Nature', 'Culture'],
  );

  useEffect(() => {
    if (defaultOrigin) setOrigin(defaultOrigin);
    if (defaultTravelers) setTravelers(defaultTravelers);
    if (defaultBudget) setBudget(defaultBudget);
    if (defaultPreferences?.length) setPreferences(defaultPreferences);
  }, [defaultOrigin, defaultTravelers, defaultBudget, defaultPreferences]);

  const togglePreference = (pref: string) => {
    setPreferences((prev) =>
      prev.includes(pref) ? prev.filter((p) => p !== pref) : [...prev, pref],
    );
  };

  const applyDestination = (dest: PopularDestination) => {
    setDestination(`${dest.name}, ${dest.country}`);
    setPrompt(dest.prompt);
    setBudget(dest.avgBudget);
    setPreferences(dest.preferences);
    const start = getDefaultDate(21);
    setStartDate(start);
    setEndDate(getDefaultDate(21 + dest.bestDays - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim() && !destination.trim()) return;
    onGenerate({
      prompt: prompt.trim() || `Plan a trip to ${destination.trim()}`,
      destination: destination.trim(),
      origin: origin.trim() || 'New York',
      startDate,
      endDate,
      travelers,
      budget,
      preferences,
    });
  };

  return (
    <div className="animate-fade-in">
      {/* Hero Banner & Integrated Planner */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#EAF2FC] via-[#F3F8FE] to-[#F6F9FC]">
        <div className="mx-auto max-w-[1200px] px-4 pt-8 pb-14 sm:px-6 lg:pt-12 lg:pb-18">
          <div className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-12">
            {/* Hero Copy */}
            <div className="flex flex-col justify-center lg:col-span-6">
              <p className="text-sm font-medium text-[#0B63E5]">
                TripMate AI · Multi-Agent Travel Planner
              </p>
              <h1 className="mt-3 text-4xl font-bold tracking-tight text-slate-900 sm:text-5xl lg:text-[52px] lg:leading-[1.08]">
                Your Smart AI Travel Companion
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-600">
                Describe the trip you have in mind. Coordinated agents research destinations,
                compare flights and hotels, map your daily route, and balance every dollar
                against your budget.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-500">
                <span>7 Specialized Agents</span>
                <span aria-hidden="true">·</span>
                <span>Interactive Route Maps</span>
                <span aria-hidden="true">·</span>
                <span>Saved Trips in PostgreSQL</span>
              </div>
            </div>

            {/* Hero Editorial Photograph */}
            <div className="lg:col-span-6">
              <div className="relative h-64 w-full overflow-hidden rounded-2xl bg-gradient-to-br from-sky-200 to-blue-100 sm:h-80 lg:h-full lg:min-h-[300px]">
                <img
                  src={HERO_IMAGE}
                  alt="Sunlit Mediterranean coastline with white limestone terraces overlooking azure blue water"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-slate-950/15 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white">
                  <div>
                    <p className="text-xs font-medium text-sky-100">Featured Route</p>
                    <p className="mt-0.5 text-lg font-semibold">Santorini & Aegean Coast</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDestination('Santorini, Greece');
                      setPrompt(
                        'Plan a 5-day sunlit escape to Santorini with cliffside viewpoints, coastal boat tour, local tavernas, and relaxed pacing for 2 travelers.',
                      );
                      setBudget(3600);
                      setPreferences(['Beaches', 'Relaxation']);
                    }}
                    className="rounded-lg bg-white/95 px-3.5 py-2 text-xs font-semibold text-slate-900 transition-colors hover:bg-white whitespace-nowrap shrink-0"
                  >
                    Use This Idea
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Trip Request Composer */}
          <form
            onSubmit={handleSubmit}
            className="mt-8 rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-7"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <label htmlFor="trip-prompt" className="text-sm font-semibold text-slate-900">
                Tell us about your dream trip
              </label>
              <span className="text-xs text-slate-500">
                Natural language or structured fields below
              </span>
            </div>

            <div className="relative mt-2.5">
              <Search className="pointer-events-none absolute top-3.5 left-3.5 h-4 w-4 text-slate-400" />
              <textarea
                id="trip-prompt"
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="e.g., Plan a 6-day cultural trip to Kyoto for 2 people under $3,200 with temples, bamboo groves, and great local ramen."
                className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50/60 py-3 pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-[#0B63E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
              />
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <MapPin className="h-3.5 w-3.5 text-slate-400" />
                  Destination
                </label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Kyoto, Japan"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Plane className="h-3.5 w-3.5 text-slate-400" />
                  Departure
                </label>
                <input
                  type="text"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="New York"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Calendar className="h-3.5 w-3.5 text-slate-400" />
                  Travel Dates
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    aria-label="Start date"
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-900 tabular-nums focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                  />
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    aria-label="End date"
                    className="w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-xs text-slate-900 tabular-nums focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Users className="h-3.5 w-3.5 text-slate-400" />
                  Travelers
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={travelers}
                  onChange={(e) => setTravelers(Math.max(1, Math.min(12, Number(e.target.value) || 1)))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                />
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  <Wallet className="h-3.5 w-3.5 text-slate-400" />
                  Budget (USD total)
                </label>
                <input
                  type="number"
                  min={400}
                  max={50000}
                  step={100}
                  value={budget}
                  onChange={(e) => setBudget(Math.max(400, Number(e.target.value) || 400))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                />
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-4 border-t border-slate-100 pt-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <span className="mr-1 text-xs font-medium text-slate-500">Preferences:</span>
                {TRAVEL_PREFERENCES.map((pref) => {
                  const active = preferences.includes(pref);
                  return (
                    <button
                      key={pref}
                      type="button"
                      onClick={() => togglePreference(pref)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#0B63E5] text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                      }`}
                    >
                      {pref}
                    </button>
                  );
                })}
              </div>

              <button
                type="submit"
                disabled={isGenerating || (!prompt.trim() && !destination.trim())}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B63E5] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <span>{isGenerating ? 'Planning Trip...' : 'Generate My Trip'}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
              >
                {error}
              </div>
            )}
          </form>
        </div>
      </section>

      {/* Popular Destinations Gallery */}
      <section className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Popular destinations
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pick a curated starting point to pre-fill dates, preferences, and estimated budget.
            </p>
          </div>
          <span className="text-xs text-slate-500">5 curated routes</span>
        </div>

        <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {POPULAR_DESTINATIONS.map((dest) => (
            <button
              key={dest.id}
              type="button"
              onClick={() => applyDestination(dest)}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-all hover:border-[#0B63E5]/40 hover:shadow-md"
            >
              <div
                className={`relative aspect-[4/3] w-full overflow-hidden bg-gradient-to-br ${dest.gradientFallback}`}
              >
                <img
                  src={dest.image}
                  alt={`${dest.name}, ${dest.country}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{dest.country}</span>
                  <span aria-hidden="true">·</span>
                  <span>{dest.bestDays} days</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">~${dest.avgBudget.toLocaleString()}</span>
                </div>
                <h3 className="mt-1.5 text-lg font-bold text-slate-900 group-hover:text-[#0B63E5] transition-colors">
                  {dest.name}
                </h3>
                <p className="mt-1 flex-1 text-sm leading-relaxed text-slate-600">
                  {dest.tagline}
                </p>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
                  <span className="text-slate-500">Best: {dest.season}</span>
                  <span className="font-semibold text-[#0B63E5] inline-flex items-center gap-1">
                    Plan trip
                    <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Feature Section */}
      <section className="border-t border-slate-200/80 bg-white">
        <div className="mx-auto max-w-[1200px] px-4 py-14 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              How TripMate AI plans your journey
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Behind one simple prompt runs a coordinated multi-agent workflow that turns
              scattered travel research into a structured, editable plan.
            </p>
          </div>

          <div className="mt-9 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.index} className="flex flex-col border-t border-slate-200 pt-5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-slate-400 tabular-nums">
                      {feat.index}
                    </span>
                    <Icon className="h-4 w-4 text-[#0B63E5]" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-slate-900">{feat.title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{feat.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
