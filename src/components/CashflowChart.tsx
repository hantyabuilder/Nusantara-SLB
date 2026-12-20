import { useState } from 'react';
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts';
import { formatIDR, formatIDRCompact, formatPct } from '../lib/slbCalculator.ts';
import type { YearlyProjection } from '../types/slb.ts';

interface CashflowChartProps {
  projections: YearlyProjection[];
  leaseTenor: number;
  escalationRatePct: number;
  escalationIntervalYears: number;
  ebitda: number;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    payload: YearlyProjection;
  }>;
  showTaxShield: boolean;
}

function ChartTooltip({ active, payload, showTaxShield }: CustomTooltipProps) {
  if (!active || !payload || !payload.length) return null;
  const row = payload[0].payload;
  const statusColor =
    row.status === 'AMAN'
      ? 'text-emerald-700'
      : row.status === 'WASPADA'
      ? 'text-amber-700'
      : 'text-red-700';

  return (
    <div className="bg-[#0F172A] text-white p-3 rounded-lg shadow-lg border border-slate-700 text-xs space-y-1.5 min-w-[230px]">
      <div className="flex items-center justify-between border-b border-slate-700 pb-1.5">
        <span className="font-semibold">
          Tahun ke-{row.year} {row.isWithinTenor ? '(Masa Sewa)' : '(Pasca Tenor)'}
        </span>
        <span className="font-mono text-[10px] text-slate-300">
          ×{row.escalationFactor.toFixed(3)}
        </span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-slate-300">Sewa Bruto:</span>
        <span className="font-mono tabular-nums font-medium">
          {formatIDR(row.grossAnnualRent)}
        </span>
      </div>
      {showTaxShield && (
        <div className="flex justify-between gap-4">
          <span className="text-emerald-300">Setelah Tax Shield (22%):</span>
          <span className="font-mono tabular-nums text-emerald-300 font-medium">
            {formatIDR(row.effectiveRentAfterTaxShield)}
          </span>
        </div>
      )}
      <div className="flex justify-between gap-4">
        <span className="text-slate-300">PPh 4(2) Dipotong (10%):</span>
        <span className="font-mono tabular-nums">{formatIDR(row.pph4Ayat2)}</span>
      </div>
      <div className="flex justify-between gap-4">
        <span className="text-slate-300">Batas Aman 30% EBITDA:</span>
        <span className="font-mono tabular-nums text-amber-300">
          {formatIDR(row.safeRentCeiling30)}
        </span>
      </div>
      <div className="flex justify-between gap-4 pt-1 border-t border-slate-700">
        <span className="text-slate-300">Rent-to-EBITDA:</span>
        <span className={`font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded bg-white ${statusColor}`}>
          {formatPct(row.rentToEbitdaRatio, 1)} · {row.status}
        </span>
      </div>
    </div>
  );
}

export function CashflowChart({
  projections,
  leaseTenor,
  escalationRatePct,
  escalationIntervalYears,
  ebitda,
}: CashflowChartProps) {
  const [showTaxShield, setShowTaxShield] = useState(true);

  const safeCeiling = ebitda * 0.3;

  return (
    <section
      id="proyeksi"
      className="bg-white border border-slate-200 rounded-lg p-4 lg:p-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Proyeksi Arus Kas Sewa (1–15 Tahun)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Eskalasi +{escalationRatePct}% setiap {escalationIntervalYears} tahun dibandingkan batas aman 30% EBITDA ({formatIDRCompact(safeCeiling)}/thn)
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start sm:self-auto shrink-0">
          <button
            type="button"
            onClick={() => setShowTaxShield(true)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showTaxShield
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            + Tax Shield 22%
          </button>
          <button
            type="button"
            onClick={() => setShowTaxShield(false)}
            className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !showTaxShield
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sewa Bruto Saja
          </button>
        </div>
      </div>

      <div className="h-[270px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={projections}
            margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
            <XAxis
              dataKey="year"
              tickFormatter={(v) => `Thn ${v}`}
              tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
              axisLine={{ stroke: '#CBD5E1' }}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v) => `${(v / 1_000_000_000).toFixed(1)}M`}
              tick={{ fontSize: 11, fill: '#64748B', fontFamily: 'IBM Plex Mono' }}
              axisLine={false}
              tickLine={false}
              width={48}
            />
            <Tooltip content={<ChartTooltip showTaxShield={showTaxShield} />} />

            <ReferenceLine
              y={safeCeiling}
              stroke="#D97706"
              strokeDasharray="5 4"
              strokeWidth={1.5}
              label={{
                value: `Batas Aman 30% EBITDA`,
                position: 'insideTopRight',
                fill: '#B45309',
                fontSize: 10,
                fontWeight: 600,
              }}
            />

            <ReferenceLine
              x={leaseTenor}
              stroke="#0F172A"
              strokeDasharray="3 3"
              strokeWidth={1.5}
              label={{
                value: `Akhir Tenor (${leaseTenor} Thn)`,
                position: 'top',
                fill: '#0F172A',
                fontSize: 10,
                fontWeight: 600,
              }}
            />

            <Bar
              dataKey="grossAnnualRent"
              name="Sewa Bruto Tahunan"
              radius={[3, 3, 0, 0]}
              maxBarSize={28}
            >
              {projections.map((entry) => {
                let fill = '#0F172A';
                if (!entry.isWithinTenor) {
                  fill = '#CBD5E1';
                } else if (entry.status === 'CRITICAL') {
                  fill = '#DC2626';
                } else if (entry.status === 'WARNING') {
                  fill = '#D97706';
                }
                return <Cell key={`cell-${entry.year}`} fill={fill} />;
              })}
            </Bar>

            {showTaxShield && (
              <Line
                type="monotone"
                dataKey="effectiveRentAfterTaxShield"
                name="Sewa Efektif (pasca Tax Shield)"
                stroke="#059669"
                strokeWidth={2}
                dot={{ r: 2.5, fill: '#059669' }}
                activeDot={{ r: 4.5, fill: '#059669' }}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      {/* Unboxed Legend */}
      <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#0F172A]" />
          Sewa Bruto (Aman ≤30%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#D97706]" />
          Warning (&gt;30%–40% EBITDA)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" />
          Critical (&gt;40% EBITDA)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-xs bg-[#CBD5E1]" />
          Pasca Tenor
        </span>
        {showTaxShield && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3 h-0.5 bg-[#059669]" />
            Sewa Efektif (pasca Tax Shield 22%)
          </span>
        )}
      </div>
    </section>
  );
}
