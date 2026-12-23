import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, Info } from 'lucide-react';
import type { TravelPlan } from '../types/travel';

interface BudgetViewProps {
  plan: TravelPlan | null;
  onUpdateTarget: (newTarget: number) => void;
  onOptimizeViaAssistant: () => void;
  onGoHome: () => void;
}

const CHART_COLORS = [
  '#0B63E5',
  '#2563EB',
  '#3B82F6',
  '#0EA5E9',
  '#60A5FA',
  '#94A3B8',
];

export function BudgetView({
  plan,
  onUpdateTarget,
  onOptimizeViaAssistant,
  onGoHome,
}: BudgetViewProps) {
  if (!plan) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center">
          <h2 className="text-xl font-bold text-slate-900">No active budget yet</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
            Generate a travel plan first to inspect itemized costs across flights, stays,
            meals, sightseeing, and local transport.
          </p>
          <button
            type="button"
            onClick={onGoHome}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#0B63E5] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE]"
          >
            Start Planning
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  }

  const { budget } = plan;
  const rows = [
    {
      name: 'Transportation',
      detail: 'Round-trip flights & airport transfers',
      amount: budget.transportation,
    },
    {
      name: 'Accommodation',
      detail: `${Math.max(1, plan.days - 1)} nights · ${Math.max(1, Math.ceil(plan.travelers / 2))} room(s)`,
      amount: budget.accommodation,
    },
    {
      name: 'Food & Dining',
      detail: `${plan.days} days for ${plan.travelers} traveler(s)`,
      amount: budget.food,
    },
    {
      name: 'Sightseeing',
      detail: 'Attractions, tours & entry tickets',
      amount: budget.sightseeing,
    },
    {
      name: 'Local Transport',
      detail: 'Metro, rail passes, taxis & ferries',
      amount: budget.localTransport,
    },
    {
      name: 'Other Expenses',
      detail: 'Contingency, tips & connectivity',
      amount: budget.other,
    },
  ];

  const variance = budget.budgetTarget - budget.total;
  const perDay = Math.round(budget.total / Math.max(1, plan.days));

  return (
    <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 animate-fade-in">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#0B63E5]">
            Budget Planner · {plan.destination}
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-900">
            Trip Expense Breakdown
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {plan.days} days · {plan.travelers} travelers · Estimates in USD
          </p>
        </div>

        <button
          type="button"
          onClick={onOptimizeViaAssistant}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#0B63E5] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#0951BE] whitespace-nowrap shrink-0"
        >
          Optimize with Assistant
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>

      {/* Summary KPI Row */}
      <div className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Estimated Total</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            ${budget.total.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            ~${perDay.toLocaleString()} per day
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Cost Per Person</p>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            ${budget.perPerson.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Split across {plan.travelers} traveler{plan.travelers > 1 ? 's' : ''}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Target Budget</p>
            <span className="font-mono text-xs text-[#0B63E5] tabular-nums">Adjustable</span>
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            ${budget.budgetTarget.toLocaleString()}
          </p>
          <input
            type="range"
            min={Math.max(500, Math.round(budget.total * 0.6 / 100) * 100)}
            max={Math.max(budget.budgetTarget + 2000, Math.round(budget.total * 1.6 / 100) * 100)}
            step={100}
            value={budget.budgetTarget}
            onChange={(e) => onUpdateTarget(Number(e.target.value))}
            aria-label="Adjust target budget"
            className="mt-2 w-full accent-[#0B63E5]"
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Budget Status</p>
          <div className="mt-2 flex items-center gap-2">
            {variance >= 0 ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
            ) : (
              <Info className="h-5 w-5 text-amber-600 shrink-0" />
            )}
            <span className="text-lg font-bold text-slate-900">{budget.status}</span>
          </div>
          <p className="mt-1 text-xs text-slate-600 tabular-nums">
            {variance >= 0
              ? `$${variance.toLocaleString()} remaining headroom`
              : `$${Math.abs(variance).toLocaleString()} above target`}
          </p>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-5">
          <h2 className="text-base font-bold text-slate-900">Cost Allocation</h2>
          <p className="text-xs text-slate-500">Share of total estimated spend by category</p>
          <div className="mt-4 h-[270px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={rows}
                  dataKey="amount"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={62}
                  outerRadius={96}
                  paddingAngle={2}
                >
                  {rows.map((entry, idx) => (
                    <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value) => [`$${Number(value).toLocaleString()}`, 'Estimate']}
                  contentStyle={{
                    borderRadius: 10,
                    borderColor: '#E2E8F0',
                    fontSize: 12,
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            {rows.map((row, idx) => (
              <div key={row.name} className="flex items-center justify-between gap-2">
                <span className="truncate text-slate-600 inline-flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-sm shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  {row.name}
                </span>
                <span className="font-mono text-slate-900 tabular-nums">
                  {Math.round((row.amount / Math.max(1, budget.total)) * 100)}%
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900">Category Comparison</h2>
          <p className="text-xs text-slate-500">Total USD spend across all {plan.travelers} travelers</p>
          <div className="mt-4 h-[310px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={50}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#475569' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}`}
                />
                <Tooltip
                  formatter={(value) => [`$${Number(value).toLocaleString()}`, 'Estimated Cost']}
                  contentStyle={{
                    borderRadius: 10,
                    borderColor: '#E2E8F0',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="amount" fill="#0B63E5" radius={[6, 6, 0, 0]} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Itemized Table + Savings Notes */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white lg:col-span-8">
          <div className="border-b border-slate-100 px-6 py-4">
            <h2 className="text-base font-bold text-slate-900">Itemized Budget Summary</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 bg-slate-50/70 text-xs font-medium text-slate-500">
                <tr>
                  <th className="px-6 py-3">Category</th>
                  <th className="px-6 py-3">Basis</th>
                  <th className="px-6 py-3 text-right">Per Person</th>
                  <th className="px-6 py-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.name} className="hover:bg-slate-50/60 transition-colors">
                    <td className="px-6 py-3.5 font-medium text-slate-900">{row.name}</td>
                    <td className="px-6 py-3.5 text-xs text-slate-500">{row.detail}</td>
                    <td className="px-6 py-3.5 text-right font-mono text-slate-700 tabular-nums">
                      ${Math.round(row.amount / Math.max(1, plan.travelers)).toLocaleString()}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      ${row.amount.toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t border-slate-200 bg-sky-50/60">
                <tr>
                  <td className="px-6 py-3.5 font-bold text-slate-900" colSpan={2}>
                    Estimated Grand Total
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    ${budget.perPerson.toLocaleString()}
                  </td>
                  <td className="px-6 py-3.5 text-right font-mono font-bold text-[#0B63E5] tabular-nums">
                    ${budget.total.toLocaleString()}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <h2 className="text-base font-bold text-slate-900">Ways to Save</h2>
          <p className="mt-1 text-xs text-slate-500">
            Actionable recommendations from the Travel Optimization Agent
          </p>
          <ul className="mt-4 space-y-3 text-sm text-slate-700">
            {budget.savingsTips.map((tip, i) => (
              <li key={i} className="border-b border-slate-100 pb-3 last:border-b-0 last:pb-0">
                {tip}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
