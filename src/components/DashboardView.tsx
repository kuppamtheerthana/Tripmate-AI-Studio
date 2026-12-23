import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Check,
  Clock,
  ExternalLink,
  Hotel,
  Loader2,
  MapPin,
  MessageSquare,
  Plane,
  Send,
  ShieldCheck,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import { ASSISTANT_SUGGESTIONS, matchDestinationImage } from '../data/destinations';
import type { AgentStepRecord, TravelPlan, TripMessageRecord } from '../types/travel';
import { DestinationMap } from './DestinationMap';

interface DashboardViewProps {
  plan: TravelPlan | null;
  messages: TripMessageRecord[];
  checkpoints: AgentStepRecord[];
  isSaved: boolean;
  isSaving: boolean;
  isChatOpen: boolean;
  isChatSending: boolean;
  onToggleChat: (open: boolean) => void;
  onSendChat: (message: string) => void;
  onSelectFlight: (flightId: string) => void;
  onSelectHotel: (hotelId: string) => void;
  onSaveTrip: () => void;
  onOpenBudget: () => void;
  onOpenCompare: () => void;
  onGoHome: () => void;
}

type DashboardSection = 'itinerary' | 'flights' | 'hotels' | 'places' | 'tips';

export function DashboardView({
  plan,
  messages,
  checkpoints,
  isSaved,
  isSaving,
  isChatOpen,
  isChatSending,
  onToggleChat,
  onSendChat,
  onSelectFlight,
  onSelectHotel,
  onSaveTrip,
  onOpenBudget,
  onOpenCompare,
  onGoHome,
}: DashboardViewProps) {
  const [section, setSection] = useState<DashboardSection>('itinerary');
  const [activeDayIndex, setActiveDayIndex] = useState<number>(0);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (plan && activeDayIndex >= plan.itinerary.length) {
      setActiveDayIndex(0);
    }
  }, [plan, activeDayIndex]);

  useEffect(() => {
    if (isChatOpen) {
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isChatOpen, isChatSending]);

  if (!plan) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <h2 className="text-xl font-bold text-slate-900">Start your next trip plan</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Enter a destination or natural-language request on the home page to generate a
            complete itinerary, hotel shortlist, flights, and interactive map.
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-6 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE]"
          >
            Go to Trip Planner
          </button>
        </div>
      </div>
    );
  }

  const activeDay = plan.itinerary[activeDayIndex] ?? plan.itinerary[0] ?? null;
  const selectedFlight =
    plan.flights.find((f) => f.id === plan.selectedFlightId) ?? plan.flights[0];
  const selectedHotel =
    plan.hotels.find((h) => h.id === plan.selectedHotelId) ?? plan.hotels[0];

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = chatInput.trim();
    if (!trimmed || isChatSending) return;
    if (trimmed.toLowerCase().includes('compare two destinations')) {
      setChatInput('');
      onOpenCompare();
      return;
    }
    onSendChat(trimmed);
    setChatInput('');
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-7 sm:px-6 animate-fade-in">
      {/* Destination Overview Banner */}
      <div className="grid grid-cols-1 items-stretch gap-6 overflow-hidden rounded-2xl border border-slate-200 bg-white lg:grid-cols-12">
        <div className="relative h-56 overflow-hidden bg-gradient-to-br from-sky-100 to-blue-50 lg:col-span-5 lg:h-auto lg:min-h-[240px]">
          <img
            src={matchDestinationImage(plan.destination)}
            alt={`${plan.destination}, ${plan.country}`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
          <div className="absolute bottom-4 left-5 right-5 text-white">
            <p className="text-xs font-medium text-sky-100">
              {plan.country || 'Destination'} · Best {plan.bestSeason}
            </p>
            <p className="text-xl font-bold">{plan.destination}</p>
          </div>
        </div>

        <div className="flex flex-col justify-between p-6 lg:col-span-7">
          <div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500">
              <span className="tabular-nums">
                {plan.startDate} to {plan.endDate}
              </span>
              <span aria-hidden="true">·</span>
              <span>{plan.days} days</span>
              <span aria-hidden="true">·</span>
              <span>{plan.travelers} travelers</span>
              <span aria-hidden="true">·</span>
              <span>From {plan.origin}</span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {plan.title}
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{plan.overview}</p>

            <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-500">
              <span>Language: {plan.language}</span>
              <span>Currency: {plan.localCurrency}</span>
              <span>{plan.climateNote}</span>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-6">
              <div>
                <p className="text-xs text-slate-500">Estimated Total</p>
                <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                  ${plan.budget.total.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Per Person</p>
                <p className="font-mono text-lg font-semibold text-slate-700 tabular-nums">
                  ${plan.budget.perPerson.toLocaleString()}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Status</p>
                <p className="text-sm font-semibold text-[#0B63E5]">{plan.budget.status}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onSaveTrip}
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {isSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isSaved ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
                <span>{isSaved ? 'Saved' : 'Save Trip'}</span>
              </button>

              <button
                type="button"
                onClick={onOpenBudget}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5] whitespace-nowrap shrink-0"
              >
                <Wallet className="h-3.5 w-3.5" />
                <span>Budget Details</span>
              </button>

              <button
                type="button"
                onClick={() => onToggleChat(!isChatOpen)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0B63E5] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
              >
                <MessageSquare className="h-3.5 w-3.5" />
                <span>AI Assistant</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Optimization Note Banner (when agent applied adjustments) */}
      {plan.optimizationNotes && plan.optimizationNotes.length > 0 && (
        <div className="mt-5 rounded-xl border border-sky-200 bg-sky-50/70 px-5 py-3.5 text-sm text-slate-800">
          <p className="font-semibold text-[#0B63E5]">Budget Optimization Applied</p>
          <ul className="mt-1 space-y-0.5 text-xs text-slate-700">
            {plan.optimizationNotes.map((note, idx) => (
              <li key={idx}>· {note}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Segmented Navigation Bar */}
      <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
          {(
            [
              { id: 'itinerary', label: 'Daily Itinerary' },
              { id: 'flights', label: `Flights (${plan.flights.length})` },
              { id: 'hotels', label: `Hotels (${plan.hotels.length})` },
              { id: 'places', label: `Places to Visit (${plan.attractions.length})` },
              { id: 'tips', label: 'Tips & Safety' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                section === tab.id
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500">
          {selectedFlight && (
            <span className="inline-flex items-center gap-1">
              <Plane className="h-3.5 w-3.5 text-slate-400" />
              {selectedFlight.airline}
            </span>
          )}
          {selectedHotel && (
            <span className="inline-flex items-center gap-1">
              <Hotel className="h-3.5 w-3.5 text-slate-400" />
              {selectedHotel.name}
            </span>
          )}
        </div>
      </div>

      {/* Main Split Workspace: Content + Interactive Map */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          {section === 'itinerary' && (
            <div className="space-y-4">
              {/* Day Selector Strip */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {plan.itinerary.map((day, idx) => (
                  <button
                    key={day.day}
                    type="button"
                    onClick={() => setActiveDayIndex(idx)}
                    className={`flex flex-col items-start rounded-xl border px-4 py-2.5 text-left transition-colors shrink-0 ${
                      idx === activeDayIndex
                        ? 'border-[#0B63E5] bg-sky-50/80 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <span
                      className={`text-xs font-semibold ${
                        idx === activeDayIndex ? 'text-[#0B63E5]' : 'text-slate-500'
                      }`}
                    >
                      Day {day.day}
                    </span>
                    <span className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      {day.date}
                    </span>
                  </button>
                ))}
              </div>

              {activeDay && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <div className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-medium text-[#0B63E5] tabular-nums">
                        Day {activeDay.day} · {activeDay.date}
                      </p>
                      <h2 className="mt-0.5 text-xl font-bold text-slate-900">{activeDay.theme}</h2>
                      <p className="mt-1 text-sm text-slate-600">{activeDay.summary}</p>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-xs text-slate-500">Est. day spend</p>
                      <p className="font-mono text-base font-bold text-slate-900 tabular-nums">
                        ${activeDay.dailyCost.toLocaleString()}
                      </p>
                    </div>
                  </div>

                  <ol className="mt-5 divide-y divide-slate-100">
                    {activeDay.activities.map((act, idx) => (
                      <li key={`${activeDay.day}-${idx}`} className="flex gap-4 py-4 first:pt-1 last:pb-0">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0B63E5] text-xs font-bold text-white tabular-nums">
                          {idx + 1}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="inline-flex items-center gap-1 font-medium text-[#0B63E5]">
                                <Clock className="h-3 w-3" />
                                {act.time}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{act.duration}</span>
                              <span aria-hidden="true">·</span>
                              <span>{act.category}</span>
                            </div>
                            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                              {act.estimatedCost > 0 ? `$${act.estimatedCost}/person` : 'Free'}
                            </span>
                          </div>
                          <h3 className="mt-1 text-base font-bold text-slate-900">{act.title}</h3>
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3 w-3" />
                            {act.location}
                          </p>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                            {act.description}
                          </p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}

          {section === 'flights' && (
            <div className="space-y-3">
              {plan.flights.map((flight) => {
                const selected = flight.id === selectedFlight?.id;
                return (
                  <div
                    key={flight.id}
                    className={`rounded-2xl border bg-white p-5 transition-colors ${
                      selected ? 'border-[#0B63E5] bg-sky-50/30' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-900">{flight.airline}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{flight.flightNumber}</span>
                          <span aria-hidden="true">·</span>
                          <span>{flight.cabinClass}</span>
                          <span aria-hidden="true">·</span>
                          <span>{flight.source}</span>
                        </div>
                        <div className="mt-3 flex items-center gap-4">
                          <div>
                            <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                              {flight.departureTime}
                            </p>
                            <p className="text-xs text-slate-500">{flight.departureAirport}</p>
                          </div>
                          <div className="flex flex-col items-center px-2">
                            <span className="text-[11px] text-slate-500">{flight.duration}</span>
                            <div className="my-1 h-px w-20 bg-slate-300" />
                            <span className="text-[11px] text-slate-500">{flight.stops}</span>
                          </div>
                          <div>
                            <p className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                              {flight.arrivalTime}
                            </p>
                            <p className="text-xs text-slate-500">{flight.arrivalAirport}</p>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-row items-center justify-between gap-4 sm:flex-col sm:items-end">
                        <div className="text-left sm:text-right">
                          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                            ${flight.pricePerPerson.toLocaleString()}
                          </p>
                          <p className="text-xs text-slate-500">round-trip / person</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectFlight(flight.id)}
                          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            selected
                              ? 'bg-[#0B63E5] text-white'
                              : 'border border-slate-200 bg-white text-slate-800 hover:border-[#0B63E5] hover:text-[#0B63E5]'
                          }`}
                        >
                          {selected ? 'Selected' : 'Select Flight'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'hotels' && (
            <div className="space-y-3">
              {plan.hotels.map((hotel) => {
                const selected = hotel.id === selectedHotel?.id;
                return (
                  <div
                    key={hotel.id}
                    className={`rounded-2xl border bg-white p-5 transition-colors ${
                      selected ? 'border-[#0B63E5] bg-sky-50/30' : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-medium text-[#0B63E5]">{hotel.tier}</span>
                          <span aria-hidden="true">·</span>
                          <span>{hotel.neighborhood}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{hotel.rating.toFixed(1)} rating</span>
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-slate-900">{hotel.name}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-slate-600">
                          {hotel.description}
                        </p>
                        <p className="mt-2.5 text-xs text-slate-500">
                          {hotel.amenities.join(' · ')}
                        </p>
                      </div>

                      <div className="flex flex-row items-center justify-between gap-4 sm:flex-col sm:items-end shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                            ${hotel.pricePerNight.toLocaleString()}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            per night · ${hotel.totalPrice.toLocaleString()} est. stay
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectHotel(hotel.id)}
                          className={`rounded-lg px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                            selected
                              ? 'bg-[#0B63E5] text-white'
                              : 'border border-slate-200 bg-white text-slate-800 hover:border-[#0B63E5] hover:text-[#0B63E5]'
                          }`}
                        >
                          {selected ? 'Selected' : 'Select Stay'}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {section === 'places' && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {plan.attractions.map((place, idx) => (
                <div
                  key={`${place.name}-${idx}`}
                  className="rounded-2xl border border-slate-200 bg-white p-5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-medium text-[#0B63E5]">{place.category}</span>
                    <span className="font-mono tabular-nums">
                      {place.estimatedCost > 0 ? `$${place.estimatedCost}` : 'Free'}
                    </span>
                  </div>
                  <h3 className="mt-1.5 text-base font-bold text-slate-900">{place.name}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-600">
                    {place.description}
                  </p>
                  <p className="mt-3 text-xs text-slate-500">Best time: {place.bestTime}</p>
                </div>
              ))}
            </div>
          )}

          {section === 'tips' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2">
                  <Sun className="h-4 w-4 text-[#0B63E5]" />
                  <h2 className="text-base font-bold text-slate-900">Practical Travel Tips</h2>
                </div>
                <ul className="mt-4 divide-y divide-slate-100 text-sm text-slate-700">
                  {plan.travelTips.map((tip, i) => (
                    <li key={i} className="py-2.5 first:pt-0 last:pb-0">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0B63E5]" />
                  <h2 className="text-base font-bold text-slate-900">Safety & Local Guidance</h2>
                </div>
                <ul className="mt-4 divide-y divide-slate-100 text-sm text-slate-700">
                  {plan.safetyNotes.map((note, i) => (
                    <li key={i} className="py-2.5 first:pt-0 last:pb-0">
                      {note}
                    </li>
                  ))}
                </ul>
              </div>

              {plan.externalSources && plan.externalSources.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-base font-bold text-slate-900">Research References</h2>
                  <ul className="mt-3 space-y-2 text-sm">
                    {plan.externalSources.map((src, i) => (
                      <li key={i}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-[#0B63E5] hover:underline"
                        >
                          <span>{src.title}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {checkpoints.length > 0 && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6">
                  <h2 className="text-base font-bold text-slate-900">Multi-Agent Workflow Summary</h2>
                  <ol className="mt-3 divide-y divide-slate-100 text-xs">
                    {checkpoints.map((cp) => (
                      <li key={cp.stepIndex} className="flex items-start justify-between gap-3 py-2.5">
                        <div>
                          <p className="font-semibold text-slate-900">
                            {cp.stepIndex}. {cp.agentName}
                          </p>
                          <p className="mt-0.5 text-slate-500">{cp.summary}</p>
                        </div>
                        <span className="text-slate-500 capitalize shrink-0">{cp.status}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Interactive Map Column */}
        <div className="lg:col-span-5">
          <div className="lg:sticky lg:top-20 space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {section === 'places'
                      ? `Key Attractions in ${plan.destination}`
                      : activeDay
                        ? `Day ${activeDay.day} Route Map`
                        : `${plan.destination} Map`}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Blue markers show stops · H marks your selected hotel
                  </p>
                </div>
              </div>
              <div className="h-[390px] w-full">
                <DestinationMap
                  center={plan.coordinates}
                  destination={plan.destination}
                  attractions={plan.attractions}
                  hotels={plan.hotels}
                  selectedHotelId={selectedHotel?.id}
                  activeDay={section === 'places' ? null : activeDay}
                />
              </div>
            </div>

            {/* Compact Quick Assistant Trigger */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h3 className="text-sm font-bold text-slate-900">Adjust this trip in one click</h3>
              <p className="mt-1 text-xs text-slate-500">
                Ask the assistant to update your existing plan instead of starting over.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {ASSISTANT_SUGGESTIONS.slice(0, 4).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => {
                      onToggleChat(true);
                      onSendChat(suggestion);
                    }}
                    disabled={isChatSending}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-sky-50 hover:text-[#0B63E5] disabled:opacity-50"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-Over AI Chat Assistant Drawer */}
      {isChatOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/25 backdrop-blur-[2px]"
          onClick={() => onToggleChat(false)}
        >
          <aside
            className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-xl"
            onClick={(e) => e.stopPropagation()}
            aria-label="TripMate AI Assistant"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">TripMate AI Assistant</h2>
                <p className="text-xs text-slate-500">
                  Editing your {plan.days}-day {plan.destination} plan
                </p>
              </div>
              <button
                type="button"
                onClick={() => onToggleChat(false)}
                aria-label="Close assistant"
                className="rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {messages.length === 0 && (
                <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
                  <p className="font-semibold text-slate-900">
                    What would you like to refine?
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    Changes you request update your itinerary, selected hotel, and total budget
                    automatically.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {ASSISTANT_SUGGESTIONS.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => {
                          if (s.toLowerCase().includes('compare')) {
                            onToggleChat(false);
                            onOpenCompare();
                          } else {
                            onSendChat(s);
                          }
                        }}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#0B63E5] hover:text-[#0B63E5]"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0B63E5] text-white'
                        : 'bg-slate-100 text-slate-800'
                    }`}
                  >
                    <p>{msg.content}</p>
                    {msg.changesSummary && msg.changesSummary.length > 0 && (
                      <ul className="mt-2 space-y-1 border-t border-slate-200/80 pt-2 text-xs text-slate-600">
                        {msg.changesSummary.map((change, idx) => (
                          <li key={idx}>· {change}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              ))}

              {isChatSending && (
                <div className="flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-3 text-xs text-slate-600 w-fit">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0B63E5]" />
                  Updating your travel plan...
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleChatSubmit} className="border-t border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask to reduce budget, change days, add sights..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0B63E5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || isChatSending}
                  aria-label="Send message"
                  className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0B63E5] text-white transition-colors hover:bg-[#0951BE] disabled:opacity-50 shrink-0"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </form>
          </aside>
        </div>
      )}
    </div>
  );
}
