import { CheckCircle2, Loader2, Circle, AlertCircle } from 'lucide-react';
import type { AgentKey, AgentRunStatus } from '../types/slb.ts';

interface AgentStatusItem {
  status: AgentRunStatus;
  summary: string;
}

interface AgentPipelineBarProps {
  statuses: Record<AgentKey, AgentStatusItem>;
  activePhaseLabel?: string;
}

const AGENT_META: Array<{ key: AgentKey; index: string; title: string; role: string }> = [
  {
    key: 'agent1',
    index: '01',
    title: 'Valuation & Cashflow',
    role: 'Cap Rate & Rent-to-EBITDA',
  },
  {
    key: 'agent2',
    index: '02',
    title: 'Tax & PSAK 73',
    role: 'PPh Final, PPN & Tax Shield',
  },
  {
    key: 'agent3',
    index: '03',
    title: 'Legal & Risk',
    role: 'NNN, Buyback & Due Diligence',
  },
  {
    key: 'agent4',
    index: '04',
    title: 'Deal Orchestrator',
    role: '3 Skenario & Term Sheet',
  },
];

export function AgentPipelineBar({ statuses, activePhaseLabel }: AgentPipelineBarProps) {
  return (
    <section aria-label="Pipeline Multi-Agent" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold text-slate-700 tracking-wide">
          Orkestrasi Multi-Agent AI
        </h2>
        {activePhaseLabel && (
          <span className="text-[11px] font-medium text-emerald-700">
            {activePhaseLabel}
          </span>
        )}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {AGENT_META.map((agent) => {
          const info = statuses[agent.key];
          const isRunning = info.status === 'running';
          const isDone = info.status === 'done';
          const isError = info.status === 'error';

          return (
            <div
              key={agent.key}
              className={`p-3 rounded-lg border transition-colors ${
                isRunning
                  ? 'bg-emerald-50/40 border-emerald-500/60'
                  : isDone
                  ? 'bg-white border-emerald-200'
                  : isError
                  ? 'bg-red-50/40 border-red-300'
                  : 'bg-white border-slate-200'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
                    <span>{agent.index}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        isRunning
                          ? 'text-emerald-700 font-medium'
                          : isDone
                          ? 'text-emerald-700'
                          : isError
                          ? 'text-red-600'
                          : 'text-slate-400'
                      }
                    >
                      {isRunning
                        ? 'Berjalan'
                        : isDone
                        ? 'Selesai'
                        : isError
                        ? 'Gagal'
                        : 'Siap'}
                    </span>
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900 mt-0.5 truncate">
                    {agent.title}
                  </h3>
                </div>
                <div className="shrink-0 mt-0.5">
                  {isRunning ? (
                    <Loader2 className="w-4 h-4 text-emerald-600 animate-spin" />
                  ) : isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  ) : isError ? (
                    <AlertCircle className="w-4 h-4 text-red-600" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300" />
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 line-clamp-2 leading-snug">
                {info.summary || agent.role}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
