import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Bookmark,
  Calendar,
  Compass,
  Loader2,
  MapPin,
  Scale,
  User as UserIcon,
  Wallet,
} from 'lucide-react';
import { matchDestinationImage, POPULAR_DESTINATIONS } from '../data/destinations';
import type {
  SavedTripRecord,
  TravelPlan,
  UserProfile,
  UserProfileStats,
} from '../types/travel';

interface OverviewDashboardViewProps {
  isAuthenticated: boolean;
  profile: UserProfile | null;
  stats: UserProfileStats | null;
  savedTrips: SavedTripRecord[];
  loadingTrips: boolean;
  activePlan: TravelPlan | null;
  onOpenTrip: (threadId: string) => void;
  onOpenActivePlan: () => void;
  onQuickPlan: (destination: string, prompt: string, budget: number) => void;
  onGoHome: () => void;
  onGoBudget: () => void;
  onGoCompare: () => void;
  onGoSaved: () => void;
  onGoProfile: () => void;
  onGoLogin: () => void;
  onGoSignup: () => void;
}

export function OverviewDashboardView({
  isAuthenticated,
  profile,
  stats,
  savedTrips,
  loadingTrips,
  activePlan,
  onOpenTrip,
  onOpenActivePlan,
  onQuickPlan,
  onGoHome,
  onGoBudget,
  onGoCompare,
  onGoSaved,
  onGoProfile,
  onGoLogin,
  onGoSignup,
}: OverviewDashboardViewProps) {
  const firstName = profile?.displayName?.split(' ')[0] || 'Traveler';

  const chartData = savedTrips.slice(0, 6).map((trip) => ({
    name: trip.destination.split(',')[0],
    estimate: Math.round(trip.estimatedTotal),
    target: Math.round(trip.budgetTarget),
  }));

  const recentTrips = savedTrips.slice(0, 3);

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-6 animate-fade-in">
      {/* Header Row */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#0B63E5]">Travel Dashboard</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            {isAuthenticated ? `Welcome back, ${firstName}` : 'Your Travel Workspace'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isAuthenticated
              ? 'Overview of your saved itineraries, planned spend, and travel defaults.'
              : 'Sign in to sync saved trips and personal travel preferences across devices.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isAuthenticated ? (
            <>
              <button
                type="button"
                onClick={onGoLogin}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5] whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={onGoSignup}
                className="rounded-xl bg-[#0B63E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
              >
                Create Account
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onGoProfile}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5] whitespace-nowrap shrink-0"
              >
                <UserIcon className="h-3.5 w-3.5" />
                Edit Profile
              </button>
              <button
                type="button"
                onClick={onGoHome}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B63E5] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
              >
                Plan New Trip
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Saved Trips</span>
            <Bookmark className="h-4 w-4 text-[#0B63E5]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {isAuthenticated ? (stats?.totalTrips ?? savedTrips.length) : activePlan ? 1 : 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isAuthenticated ? 'Stored in PostgreSQL' : 'Sign in to persist'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Days Planned</span>
            <Calendar className="h-4 w-4 text-[#0B63E5]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {isAuthenticated ? (stats?.totalDaysPlanned ?? 0) : (activePlan?.days ?? 0)}
          </p>
          <p className="mt-1 text-xs text-slate-500">Across all itineraries</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Destinations</span>
            <MapPin className="h-4 w-4 text-[#0B63E5]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {isAuthenticated ? (stats?.destinationsCount ?? 0) : activePlan ? 1 : 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Unique cities researched</p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between text-slate-500">
            <span className="text-xs font-medium">Planned Spend</span>
            <Wallet className="h-4 w-4 text-[#0B63E5]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            $
            {(isAuthenticated
              ? (stats?.totalEstimatedSpend ?? 0)
              : (activePlan?.budget.total ?? 0)
            ).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {isAuthenticated && (stats?.averageTripCost ?? 0) > 0
              ? `Avg $${stats!.averageTripCost.toLocaleString()} / trip`
              : 'USD estimated total'}
          </p>
        </div>
      </div>

      {/* Main Workspace Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Active Trip + Budget Chart */}
        <div className="space-y-6 lg:col-span-8">
          {activePlan ? (
            <div className="grid grid-cols-1 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-12">
              <div className="relative h-44 bg-gradient-to-br from-sky-100 to-blue-50 sm:col-span-5 sm:h-auto">
                <img
                  src={matchDestinationImage(activePlan.destination)}
                  alt={activePlan.destination}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-between p-6 sm:col-span-7">
                <div>
                  <p className="text-xs font-medium text-[#0B63E5]">Active Draft</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">{activePlan.title}</h2>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {activePlan.startDate} to {activePlan.endDate} · {activePlan.days} days ·{' '}
                    {activePlan.travelers} travelers
                  </p>
                  <p className="mt-2.5 line-clamp-2 text-sm text-slate-600">
                    {activePlan.overview}
                  </p>
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                    ${activePlan.budget.total.toLocaleString()} ({activePlan.budget.status})
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onGoBudget}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#0B63E5] hover:text-[#0B63E5]"
                    >
                      Budget
                    </button>
                    <button
                      type="button"
                      onClick={onOpenActivePlan}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0B63E5] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0951BE]"
                    >
                      Open Itinerary
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-sky-50/70 p-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-medium text-[#0B63E5]">Quick Start</p>
                  <h2 className="mt-1 text-xl font-bold text-slate-900">
                    Plan your next itinerary in under a minute
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Describe your destination, dates, and budget — seven specialized agents handle
                    the research, hotels, flights, and route map.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
                >
                  Open Planner
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Budget vs Estimate Chart across saved trips */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">Trip Budget Overview</h2>
                <p className="text-xs text-slate-500">
                  Estimated total vs target budget across your saved plans
                </p>
              </div>
              {savedTrips.length > 0 && (
                <button
                  type="button"
                  onClick={onGoSaved}
                  className="text-xs font-semibold text-[#0B63E5] hover:underline"
                >
                  View all trips
                </button>
              )}
            </div>

            {loadingTrips ? (
              <div className="flex h-[240px] items-center justify-center gap-2 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-[#0B63E5]" />
                Loading trip data...
              </div>
            ) : chartData.length > 0 ? (
              <div className="mt-4 h-[240px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fontSize: 12, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: '#475569' }}
                      axisLine={false}
                      tickLine={false}
                      tickFormatter={(v) => `$${v}`}
                    />
                    <Tooltip
                      formatter={(val) => `$${Number(val).toLocaleString()}`}
                      contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12 }}
                    />
                    <Bar dataKey="target" name="Target Budget" fill="#CBD5E1" radius={[5, 5, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="estimate" name="Estimated Total" fill="#0B63E5" radius={[5, 5, 0, 0]} maxBarSize={32} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="mt-4 flex h-[200px] flex-col items-center justify-center rounded-xl bg-slate-50 px-4 text-center">
                <Wallet className="h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm font-medium text-slate-700">No saved trip budgets yet</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {isAuthenticated
                    ? 'Generate a trip and save it to compare targets vs estimates here.'
                    : 'Sign in and generate trips to track spending trends over time.'}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Actions + Preferences Snapshot */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Quick Navigation</h2>
            <div className="mt-4 divide-y divide-slate-100">
              <button
                type="button"
                onClick={onGoHome}
                className="flex w-full items-center justify-between py-3 text-left text-sm font-medium text-slate-800 hover:text-[#0B63E5]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Compass className="h-4 w-4 text-[#0B63E5]" />
                  AI Trip Planner
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={onGoCompare}
                className="flex w-full items-center justify-between py-3 text-left text-sm font-medium text-slate-800 hover:text-[#0B63E5]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Scale className="h-4 w-4 text-[#0B63E5]" />
                  Compare Destinations
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={onGoBudget}
                className="flex w-full items-center justify-between py-3 text-left text-sm font-medium text-slate-800 hover:text-[#0B63E5]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Wallet className="h-4 w-4 text-[#0B63E5]" />
                  Budget Planner
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={onGoSaved}
                className="flex w-full items-center justify-between py-3 text-left text-sm font-medium text-slate-800 hover:text-[#0B63E5]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <Bookmark className="h-4 w-4 text-[#0B63E5]" />
                  Saved Trips Library
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
              <button
                type="button"
                onClick={isAuthenticated ? onGoProfile : onGoLogin}
                className="flex w-full items-center justify-between py-3 text-left text-sm font-medium text-slate-800 hover:text-[#0B63E5]"
              >
                <span className="inline-flex items-center gap-2.5">
                  <UserIcon className="h-4 w-4 text-[#0B63E5]" />
                  {isAuthenticated ? 'Profile & Defaults' : 'Sign In / Register'}
                </span>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-base font-bold text-slate-900">Saved Travel Defaults</h2>
            {isAuthenticated && profile ? (
              <dl className="mt-4 space-y-2.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Departure</dt>
                  <dd className="font-medium text-slate-900">
                    {profile.homeAirport || 'Not set'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Style</dt>
                  <dd className="font-medium text-slate-900">{profile.travelStyle}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Currency</dt>
                  <dd className="font-mono font-medium text-slate-900">
                    {profile.preferredCurrency}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-500">Default Budget</dt>
                  <dd className="font-mono font-medium text-slate-900 tabular-nums">
                    ${profile.defaultBudget.toLocaleString()}
                  </dd>
                </div>
                <button
                  type="button"
                  onClick={onGoProfile}
                  className="mt-3 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[#0B63E5] hover:text-[#0B63E5]"
                >
                  Update Defaults
                </button>
              </dl>
            ) : (
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Create an account to save your home city, preferred currency, default budget, and
                favorite travel styles.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Recent Saved Trips OR Recommended Starters */}
      <div className="mt-8">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            {recentTrips.length > 0 ? 'Recent saved trips' : 'Recommended starting routes'}
          </h2>
          {recentTrips.length > 0 && (
            <button
              type="button"
              onClick={onGoSaved}
              className="text-xs font-semibold text-[#0B63E5] hover:underline"
            >
              See all ({savedTrips.length})
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {recentTrips.length > 0
            ? recentTrips.map((trip) => (
                <button
                  key={trip.threadId}
                  type="button"
                  onClick={() => onOpenTrip(trip.threadId)}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-all hover:border-[#0B63E5]/40 hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-sky-50">
                    <img
                      src={matchDestinationImage(trip.destination)}
                      alt={trip.destination}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500 tabular-nums">
                      {trip.days} days · {trip.travelers} travelers · $
                      {Math.round(trip.estimatedTotal).toLocaleString()}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-slate-900 group-hover:text-[#0B63E5]">
                      {trip.title}
                    </h3>
                  </div>
                </button>
              ))
            : POPULAR_DESTINATIONS.slice(0, 3).map((dest) => (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => onQuickPlan(`${dest.name}, ${dest.country}`, dest.prompt, dest.avgBudget)}
                  className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition-all hover:border-[#0B63E5]/40 hover:shadow-md"
                >
                  <div className="relative aspect-[16/10] overflow-hidden bg-sky-50">
                    <img
                      src={dest.image}
                      alt={dest.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                  </div>
                  <div className="p-5">
                    <p className="text-xs text-slate-500 tabular-nums">
                      {dest.country} · {dest.bestDays} days · ~${dest.avgBudget.toLocaleString()}
                    </p>
                    <h3 className="mt-1 text-base font-bold text-slate-900 group-hover:text-[#0B63E5]">
                      {dest.name}
                    </h3>
                  </div>
                </button>
              ))}
        </div>
      </div>
    </div>
  );
}
