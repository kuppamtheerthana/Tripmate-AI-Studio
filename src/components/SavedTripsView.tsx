import { ArrowRight, Bookmark, Loader2, LogIn, Trash2 } from 'lucide-react';
import { matchDestinationImage } from '../data/destinations';
import type { SavedTripRecord } from '../types/travel';

interface SavedTripsViewProps {
  isAuthenticated: boolean;
  trips: SavedTripRecord[];
  loading: boolean;
  error: string | null;
  onSignIn: () => void;
  onOpenTrip: (threadId: string) => void;
  onDeleteTrip: (threadId: string) => void;
  onGoHome: () => void;
}

export function SavedTripsView({
  isAuthenticated,
  trips,
  loading,
  error,
  onSignIn,
  onOpenTrip,
  onDeleteTrip,
  onGoHome,
}: SavedTripsViewProps) {
  if (!isAuthenticated) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6 animate-fade-in">
        <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-[#0B63E5]">
            <Bookmark className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-2xl font-bold text-slate-900">Save and revisit your trips</h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-600">
            Sign in or create an account to save itineraries, budget snapshots, and conversation
            history in PostgreSQL so you can pick up planning anytime.
          </p>
          <button
            type="button"
            onClick={onSignIn}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE]"
          >
            <LogIn className="h-4 w-4" />
            Sign In to Continue
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 animate-fade-in">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#0B63E5]">Saved Library</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">Your Trips</h1>
          <p className="mt-1 text-sm text-slate-600">
            Resume any conversation, compare options, or adjust your budget on saved plans.
          </p>
        </div>
        <button
          type="button"
          onClick={onGoHome}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B63E5] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
        >
          Plan New Trip
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-[#0B63E5]" />
          Loading your saved trips...
        </div>
      ) : trips.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <h2 className="text-lg font-bold text-slate-900">No saved trips yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Trips you generate while signed in are automatically saved with their full itinerary,
            budgets, and chat history.
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE]"
          >
            Generate Your First Trip
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {trips.map((trip) => (
            <div
              key={trip.threadId}
              className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white transition-all hover:border-[#0B63E5]/40 hover:shadow-md"
            >
              <div className="relative aspect-[16/10] overflow-hidden bg-gradient-to-br from-sky-100 to-blue-50">
                <img
                  src={matchDestinationImage(trip.destination)}
                  alt={trip.destination}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </div>

              <div className="flex flex-1 flex-col p-5">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>{trip.days} days</span>
                  <span aria-hidden="true">·</span>
                  <span>{trip.travelers} travelers</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    ${Math.round(trip.estimatedTotal).toLocaleString()}
                  </span>
                </div>
                <h2 className="mt-1.5 text-lg font-bold text-slate-900">{trip.title}</h2>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {trip.startDate} to {trip.endDate} · From {trip.origin}
                </p>

                <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenTrip(trip.threadId)}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0B63E5] hover:text-[#0951BE]"
                  >
                    Open & Continue
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteTrip(trip.threadId)}
                    aria-label={`Delete ${trip.title}`}
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
