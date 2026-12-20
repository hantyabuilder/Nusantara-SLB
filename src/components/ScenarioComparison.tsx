import { ArrowRight, Check } from 'lucide-react';
import { formatIDRCompact, formatPct } from '../lib/slbCalculator.ts';
import type { ScenarioMetrics, ScenarioNarrative } from '../types/slb.ts';

interface ScenarioComparisonProps {
  scenarios: ScenarioMetrics[];
  narratives?: ScenarioNarrative[];
  recommendedId?: 'A' | 'B' | 'C';
  selectedId: 'A' | 'B' | 'C';
  onSelect: (id: 'A' | 'B' | 'C') => void;
  onApplyScenario: (scenario: ScenarioMetrics) => void;
}

export function ScenarioComparison({
  scenarios,
  narratives,
  recommendedId,
  selectedId,
  onSelect,
  onApplyScenario,
}: ScenarioComparisonProps) {
  const activeScenario = scenarios.find((s) => s.id === selectedId) ?? scenarios[0];
  const activeNarrative = narratives?.find((n) => n.id === activeScenario.id);

  return (
    <section
      id="skenario"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      <div className="px-4 lg:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">
            Perbandingan 3 Skenario Deal
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Pilih baris untuk melihat analisis trade-off atau terapkan parameter ke simulator
          </p>
        </div>
        {recommendedId && (
          <span className="text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
            Rekomendasi AI: Skenario {recommendedId}
          </span>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-medium">
              <th className="py-2.5 px-4 whitespace-nowrap">Skenario</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Harga Jual</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Net Cash-In</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Cap Rate</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Tenor</th>
              <th className="py-2.5 px-3 whitespace-nowrap">Buyback</th>
              <th className="py-2.5 px-3 text-right whitespace-nowrap">Sewa Thn 1</th>
              <th className="py-2.5 px-4 text-right whitespace-nowrap">Rent/EBITDA</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {scenarios.map((sc) => {
              const isSelected = sc.id === selectedId;
              const isRec = sc.id === recommendedId;
              const statusColor =
                sc.status === 'AMAN'
                  ? 'text-emerald-700'
                  : sc.status === 'WASPADA'
                  ? 'text-amber-700'
                  : 'text-red-700';

              return (
                <tr
                  key={sc.id}
                  onClick={() => onSelect(sc.id)}
                  className={`cursor-pointer transition-colors ${
                    isSelected ? 'bg-slate-50/90' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-5 h-5 rounded text-[11px] font-mono font-semibold inline-flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-[#0F172A] text-white'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {sc.id}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 whitespace-nowrap">
                          {sc.name}
                          {isRec && (
                            <span className="ml-2 text-[10px] font-medium text-emerald-700">
                              · Pilihan Utama
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate max-w-[210px]">
                          {sc.subtitle}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatIDRCompact(sc.salePrice)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700 whitespace-nowrap">
                    {formatIDRCompact(sc.netCashIn)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {formatPct(sc.capRate, 2)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                    {sc.tenor} thn
                  </td>
                  <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                    {sc.buybackEnabled ? `Ya (Thn ${sc.buybackYear})` : 'Tidak'}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800 whitespace-nowrap">
                    {formatIDRCompact(sc.year1AnnualRent)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <span className={`font-mono tabular-nums font-semibold ${statusColor}`}>
                      {formatPct(sc.rentToEbitdaRatio, 1)}
                    </span>
                    <span className="text-[10px] text-slate-500 ml-1">({sc.status})</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Selected Scenario Context Footer */}
      <div className="px-4 lg:px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="space-y-1 text-xs min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-slate-700">
            <span className="font-semibold text-slate-900">
              Skenario {activeScenario.id}: {activeScenario.name}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono tabular-nums text-slate-600">
              Total Sewa {activeScenario.tenor} Thn: {formatIDRCompact(activeScenario.totalRentOverTenor)}
            </span>
            <span aria-hidden="true" className="text-slate-300">·</span>
            <span className="font-mono tabular-nums text-emerald-700">
              Tax Shield: {formatIDRCompact(activeScenario.totalTaxShield)}
            </span>
          </div>
          <p className="text-slate-600 leading-relaxed">
            {activeNarrative
              ? `${activeNarrative.bestFor} Trade-off: ${activeNarrative.tradeOff}`
              : activeScenario.investorYieldComment}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onApplyScenario(activeScenario)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-100 border border-slate-300 rounded-md text-xs font-medium text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {recommendedId === activeScenario.id ? (
            <Check className="w-3.5 h-3.5 text-emerald-600" />
          ) : (
            <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
          )}
          Terapkan Skenario {activeScenario.id}
        </button>
      </div>
    </section>
  );
}
