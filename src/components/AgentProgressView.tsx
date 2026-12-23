import { Check, Loader2, SkipForward } from 'lucide-react';
import type { AgentStepRecord } from '../types/travel';

const AGENT_PIPELINE = [
  { stepIndex: 1, agentName: 'Destination Research Agent', role: 'Attractions, climate, local safety & tips' },
  { stepIndex: 2, agentName: 'Flight Research Agent', role: 'Route options & AviationStack lookup' },
  { stepIndex: 3, agentName: 'Hotel Research Agent', role: 'Accommodations across budget tiers' },
  { stepIndex: 4, agentName: 'Itinerary Planning Agent', role: 'Day-by-day pacing & coordinates' },
  { stepIndex: 5, agentName: 'Budget Calculation Agent', role: 'Category & per-person cost modeling' },
  { stepIndex: 6, agentName: 'Travel Optimization Agent', role: 'Conditional budget alignment' },
  { stepIndex: 7, agentName: 'Final Recommendation Agent', role: 'Structured plan assembly' },
];

interface AgentProgressViewProps {
  destinationLabel: string;
  activeStep: number | null;
  completedSteps: AgentStepRecord[];
}

export function AgentProgressView({
  destinationLabel,
  activeStep,
  completedSteps,
}: AgentProgressViewProps) {
  const completedMap = new Map(completedSteps.map((s) => [s.stepIndex, s]));
  const doneCount = completedSteps.length;
  const pct = Math.min(100, Math.round((doneCount / AGENT_PIPELINE.length) * 100));

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 animate-fade-in">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium text-[#0B63E5]">Planning Workflow</p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
              Building your {destinationLabel || 'custom'} itinerary
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Seven specialized agents are coordinating research, flights, stays, and expenses.
            </p>
          </div>
          <span className="text-sm font-semibold text-slate-900 tabular-nums whitespace-nowrap shrink-0">
            {doneCount} of {AGENT_PIPELINE.length} ready
          </span>
        </div>

        <div className="mt-6 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-[#0B63E5] transition-all duration-500 ease-out"
            style={{ width: `${Math.max(8, pct)}%` }}
          />
        </div>

        <ol className="mt-6 divide-y divide-slate-100">
          {AGENT_PIPELINE.map((agent) => {
            const done = completedMap.get(agent.stepIndex);
            const isActive = !done && activeStep === agent.stepIndex;

            return (
              <li key={agent.stepIndex} className="flex items-start gap-4 py-3.5">
                <div
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                    done?.status === 'skipped'
                      ? 'border-slate-200 bg-slate-50 text-slate-500'
                      : done
                        ? 'border-[#0B63E5] bg-[#0B63E5] text-white'
                        : isActive
                          ? 'border-[#0B63E5] bg-sky-50 text-[#0B63E5]'
                          : 'border-slate-200 bg-white text-slate-400'
                  }`}
                >
                  {done?.status === 'skipped' ? (
                    <SkipForward className="h-3.5 w-3.5" />
                  ) : done ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : isActive ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    agent.stepIndex
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <p
                      className={`text-sm font-semibold ${
                        done || isActive ? 'text-slate-900' : 'text-slate-500'
                      }`}
                    >
                      {agent.agentName}
                    </p>
                    <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                      {done?.status === 'skipped'
                        ? 'Skipped'
                        : done
                          ? 'Completed'
                          : isActive
                            ? 'Working'
                            : 'Queued'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {done?.summary || agent.role}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
