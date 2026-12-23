import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Loader2, Scale } from 'lucide-react';
import type { DestinationComparison } from '../types/travel';

interface CompareViewProps {
  defaultOrigin?: string;
  onPlanDestination: (destination: string) => void;
}

export function CompareView({ defaultOrigin = 'New York', onPlanDestination }: CompareViewProps) {
  const [first, setFirst] = useState('Kyoto, Japan');
  const [second, setSecond] = useState('Bali, Indonesia');
  const [origin, setOrigin] = useState(defaultOrigin);
  const [travelers, setTravelers] = useState(2);
  const [budget, setBudget] = useState(3200);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [comparison, setComparison] = useState<DestinationComparison | null>(null);

  const handleCompare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!first.trim() || !second.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/trips/compare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          first: first.trim(),
          second: second.trim(),
          origin: origin.trim(),
          travelers,
          budget,
        }),
      });
      const json = (await res.json()) as { comparison?: DestinationComparison; error?: string };
      if (!res.ok || !json.comparison) {
        throw new Error(json.error || 'Could not compare those destinations.');
      }
      setComparison(json.comparison);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compare destinations.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 animate-fade-in">
      <div>
        <p className="text-xs font-medium text-[#0B63E5]">Destination Intelligence</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
          Compare two destinations
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Evaluate cost per person, flight time, seasonality, and experience strengths side by side.
        </p>
      </div>

      <form
        onSubmit={handleCompare}
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              First Destination
            </label>
            <input
              type="text"
              value={first}
              onChange={(e) => setFirst(e.target.value)}
              placeholder="Kyoto, Japan"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Second Destination
            </label>
            <input
              type="text"
              value={second}
              onChange={(e) => setSecond(e.target.value)}
              placeholder="Bali, Indonesia"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600">
              Departure
            </label>
            <input
              type="text"
              value={origin}
              onChange={(e) => setOrigin(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-[#0B63E5] focus:outline-none focus:ring-2 focus:ring-[#0B63E5]/15"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">Travelers</label>
              <input
                type="number"
                min={1}
                max={12}
                value={travelers}
                onChange={(e) => setTravelers(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#0B63E5] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-600">Budget</label>
              <input
                type="number"
                min={500}
                step={100}
                value={budget}
                onChange={(e) => setBudget(Math.max(500, Number(e.target.value) || 500))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm tabular-nums text-slate-900 focus:border-[#0B63E5] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading || !first.trim() || !second.trim()}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0B63E5] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scale className="h-4 w-4" />}
              <span>{loading ? 'Comparing...' : 'Compare'}</span>
            </button>
          </div>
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

      {comparison && (
        <div className="mt-7 space-y-6 animate-fade-in">
          <div className="rounded-2xl border border-slate-200 bg-sky-50/60 p-6">
            <h2 className="text-base font-bold text-slate-900">Recommendation Summary</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-700">{comparison.summary}</p>
            <p className="mt-3 text-sm font-semibold text-[#0B63E5]">
              {comparison.winnerRecommendation}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {comparison.destinations.slice(0, 2).map((dest) => (
              <div
                key={dest.name}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-slate-500">{dest.country}</p>
                    <h3 className="mt-0.5 text-2xl font-bold text-slate-900">{dest.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">{dest.bestFor}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500">Est. per person</p>
                    <p className="font-mono text-xl font-bold text-slate-900 tabular-nums">
                      ${Math.round(dest.estimatedCostPerPerson).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-3 gap-3 border-y border-slate-100 py-3.5 text-xs">
                  <div>
                    <p className="text-slate-500">Flight Time</p>
                    <p className="mt-0.5 font-semibold text-slate-900">{dest.flightDuration}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Best Season</p>
                    <p className="mt-0.5 font-semibold text-slate-900">{dest.bestSeason}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Ideal Length</p>
                    <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                      {dest.idealDays} days
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex-1 space-y-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Highlights</p>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-600">
                      {dest.highlights.map((h, i) => (
                        <li key={i}>· {h}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-900">Keep in Mind</p>
                    <ul className="mt-1.5 space-y-1 text-sm text-slate-600">
                      {dest.considerations.map((c, i) => (
                        <li key={i}>· {c}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onPlanDestination(`${dest.name}, ${dest.country}`)}
                  className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition-colors hover:border-[#0B63E5] hover:text-[#0B63E5]"
                >
                  Plan {dest.name} Trip
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>

          {comparison.categories.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-6">
              <h2 className="text-base font-bold text-slate-900">Side-by-Side Comparison</h2>
              <p className="text-xs text-slate-500">Relative suitability index (0–100)</p>
              <div className="mt-4 h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={comparison.categories.map((c) => ({
                      metric: c.metric,
                      [comparison.destinations[0]?.name || 'Option A']: c.firstValue,
                      [comparison.destinations[1]?.name || 'Option B']: c.secondValue,
                    }))}
                    margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="metric" tick={{ fontSize: 12, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#475569' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{ borderRadius: 10, borderColor: '#E2E8F0', fontSize: 12 }}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar
                      dataKey={comparison.destinations[0]?.name || 'Option A'}
                      fill="#0B63E5"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey={comparison.destinations[1]?.name || 'Option B'}
                      fill="#64748B"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
