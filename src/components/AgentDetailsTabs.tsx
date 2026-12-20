import { useState } from 'react';
import {
  Copy,
  Check,
  Download,
  Printer,
  CheckSquare,
  Square,
  FileText,
} from 'lucide-react';
import {
  buildFallbackTermSheetMarkdown,
  formatIDR,
  formatIDRCompact,
  formatPct,
} from '../lib/slbCalculator.ts';
import type {
  DueDiligenceItem,
  FullAnalysisState,
  SLBInputParams,
} from '../types/slb.ts';
import { SafeMarkdown } from './SafeMarkdown.tsx';

export type DetailTabKey = 'valuation' | 'tax' | 'legal' | 'termsheet';

interface AgentDetailsTabsProps {
  params: SLBInputParams;
  analysis: FullAnalysisState;
  activeTab: DetailTabKey;
  onTabChange: (tab: DetailTabKey) => void;
}

const DEFAULT_DD_LIST: DueDiligenceItem[] = [
  {
    code: 'DD-01',
    document: 'Sertifikat Hak Guna Bangunan (SHGB)',
    requirement: 'Asli, Clean & Clear, atas nama perusahaan penjual',
    priority: 'WAJIB',
    verificationFocus: 'Sisa masa berlaku wajib melebihi tenor sewa (disarankan > 15 tahun) & bebas sengketa.',
  },
  {
    code: 'DD-02',
    document: 'PBG / IMB Pabrik & Gudang',
    requirement: 'Sesuai luas bangunan aktual & fungsi industri',
    priority: 'WAJIB',
    verificationFocus: 'Pastikan perluasan gudang/bangunan tambahan sudah tercakup dalam izin mendirikan.',
  },
  {
    code: 'DD-03',
    document: 'Sertifikat Laik Fungsi (SLF)',
    requirement: 'SLF aktif dan terverifikasi dinas terkait',
    priority: 'WAJIB',
    verificationFocus: 'Kepatuhan keselamatan kebakaran (hydrant/sprinkler), struktur, dan daya listrik.',
  },
  {
    code: 'DD-04',
    document: 'Persetujuan Lingkungan (AMDAL / UKL-UPL)',
    requirement: 'Aktif sesuai KBLI operasional penyewa',
    priority: 'WAJIB',
    verificationFocus: 'Pengelolaan limbah B3/IPAL dan kepatuhan standar kawasan industri.',
  },
  {
    code: 'DD-05',
    document: 'SPPT PBB & Bukti Lunas 5 Tahun Terakhir',
    requirement: 'Tidak ada tunggakan pajak bumi & bangunan',
    priority: 'PENTING',
    verificationFocus: 'Kesesuaian NJOP dengan objek tanah dan bangunan untuk acuan BPHTB/PPh Final.',
  },
  {
    code: 'DD-06',
    document: 'Status Hak Tanggungan / Roya Bank',
    requirement: 'Surat persetujuan pelepasan jaminan kreditur (jika diagunkan)',
    priority: 'WAJIB',
    verificationFocus: 'Mekanisme pelunasan sebagian dari dana escrow SLB pada saat AJB.',
  },
];

export function AgentDetailsTabs({
  params,
  analysis,
  activeTab,
  onTabChange,
}: AgentDetailsTabsProps) {
  const [copied, setCopied] = useState(false);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});

  const { calc, agent1, agent2, agent3, agent4 } = analysis;
  const termSheetMarkdown =
    agent4?.indicativeTermSheetMarkdown || buildFallbackTermSheetMarkdown(params, calc);

  const ddItems =
    agent3?.dueDiligenceChecklist && agent3.dueDiligenceChecklist.length > 0
      ? agent3.dueDiligenceChecklist
      : DEFAULT_DD_LIST;

  const checkedCount = ddItems.filter((item) => checkedDocs[item.code]).length;

  const handleCopyTermSheet = async () => {
    try {
      await navigator.clipboard.writeText(termSheetMarkdown);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard fallback ignored silently if blocked
    }
  };

  const handleDownloadTermSheet = () => {
    const blob = new Blob([termSheetMarkdown], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (params.facilityName || 'SLB-Term-Sheet')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    link.href = url;
    link.download = `indicative-term-sheet-${safeName}.md`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const tabs: Array<{ key: DetailTabKey; label: string }> = [
    { key: 'valuation', label: 'Valuasi & Sensitivitas' },
    { key: 'tax', label: 'Pajak & PSAK 73' },
    { key: 'legal', label: 'Legal & Due Diligence' },
    { key: 'termsheet', label: 'Indicative Term Sheet' },
  ];

  return (
    <section
      id="termsheet"
      className="bg-white border border-slate-200 rounded-lg overflow-hidden"
    >
      {/* Tab Navigation Bar */}
      <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3 overflow-x-auto no-print">
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-md shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => onTabChange(tab.key)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === tab.key
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        {analysis.updatedAt && (
          <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">
            Analisis diperbarui {new Date(analysis.updatedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </span>
        )}
      </div>

      {/* Tab Body */}
      <div className="p-4 lg:p-5">
        {activeTab === 'valuation' && (
          <div className="space-y-5">
            {agent1 ? (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] font-medium text-emerald-700">
                    Output Agent 01 · Valuation & Cashflow
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {agent1.headline}
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1 text-xs leading-relaxed text-slate-700">
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Rasionalitas Cap Rate</div>
                    <p>{agent1.capRateRationale}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Evaluasi Valuasi Aset</div>
                    <p>{agent1.valuationAssessment}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Kesehatan Arus Kas</div>
                    <p>{agent1.cashflowHealthNote}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Rekomendasi Penyesuaian</div>
                    <p>{agent1.recommendedAdjustment}</p>
                  </div>
                </div>
                {agent1.keyNegotiationLevers.length > 0 && (
                  <div className="pt-2 border-t border-slate-100">
                    <div className="text-xs font-semibold text-slate-900 mb-1.5">
                      Tuas Negosiasi Utama
                    </div>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1 text-xs text-slate-700 list-disc pl-4">
                      {agent1.keyNegotiationLevers.map((lever, idx) => (
                        <li key={idx}>{lever}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
                Perhitungan deterministik sudah aktif. Klik{' '}
                <strong className="text-slate-900">Jalankan Analisis Multi-Agent</strong> di
                panel kiri untuk menghasilkan ulasan kualitatif dan rekomendasi negosiasi dari Agent 01.
              </div>
            )}

            {/* Cap Rate Sensitivity Matrix */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Matriks Sensitivitas Cap Rate ({formatIDRCompact(calc.recommendedSalePrice)})
                </h3>
                <span className="text-[11px] text-slate-500">
                  Target batas aman: Rent-to-EBITDA ≤ 30%
                </span>
              </div>
              <div className="overflow-x-auto border border-slate-200 rounded-md">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="py-2 px-3">Cap Rate</th>
                      <th className="py-2 px-3 text-right">Sewa Tahunan</th>
                      <th className="py-2 px-3 text-right">Sewa Bulanan</th>
                      <th className="py-2 px-3 text-right">Rent / EBITDA</th>
                      <th className="py-2 px-3 text-right">Harga Maks Aman (30%)</th>
                      <th className="py-2 px-3 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                    {calc.sensitivity.map((row) => {
                      const isCurrent = Math.abs(row.capRate - calc.appliedCapRate) < 0.0012;
                      return (
                        <tr
                          key={row.capRate}
                          className={isCurrent ? 'bg-emerald-50/50 font-medium' : 'hover:bg-slate-50/60'}
                        >
                          <td className="py-2 px-3 text-slate-900">
                            {formatPct(row.capRate, 2)}
                            {isCurrent && (
                              <span className="font-sans text-[10px] text-emerald-700 ml-1.5">
                                Aktif
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-800">
                            {formatIDR(row.annualRent)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-600">
                            {formatIDRCompact(row.monthlyRent)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-900">
                            {formatPct(row.rentToEbitdaRatio, 1)}
                          </td>
                          <td className="py-2 px-3 text-right text-slate-700">
                            {formatIDRCompact(row.maxSafePriceAt30Pct)}
                          </td>
                          <td
                            className={`py-2 px-3 text-right font-sans font-medium ${
                              row.status === 'AMAN'
                                ? 'text-emerald-700'
                                : row.status === 'WASPADA'
                                ? 'text-amber-700'
                                : 'text-red-700'
                            }`}
                          >
                            {row.status}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'tax' && (
          <div className="space-y-5">
            {/* Deterministic Tax Waterfall Table */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-900">
                  Kalkulasi Pajak Pengalihan & Net Cash-In Penjual
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">Harga Jual (Exclude PPN)</span>
                    <span className="font-mono tabular-nums font-medium text-slate-900">
                      {formatIDR(calc.tax.salePriceBasis)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">(-) PPh Final Pengalihan (2,5% · PP 34/2016)</span>
                    <span className="font-mono tabular-nums text-red-700">
                      -{formatIDR(calc.tax.pphFinalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">(-) Est. Notaris, Legal & KJPP (0,5%)</span>
                    <span className="font-mono tabular-nums text-red-700">
                      -{formatIDR(calc.tax.estimatedClosingCost)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2.5 bg-emerald-50/60 font-semibold">
                    <span className="text-slate-900">Net Cash-In Bersih Penjual</span>
                    <span className="font-mono tabular-nums text-emerald-700">
                      {formatIDR(calc.tax.netCashInSeller)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 text-slate-600">
                    <span>PPN ({params.sellerStatus === 'PKP' ? '11% · Ditanggung Pembeli' : '0% · Non-PKP'})</span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(calc.tax.ppnAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 text-slate-500">
                    <span>Referensi jika Harga Termasuk PPN</span>
                    <span className="font-mono tabular-nums">
                      {formatIDRCompact(calc.tax.netCashInIfPpnInclusive)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 text-slate-500">
                    <span>BPHTB Sisi Pembeli (5% referensi)</span>
                    <span className="font-mono tabular-nums">
                      {formatIDR(calc.tax.buyerBphtbEstimate)}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border border-slate-200 rounded-md overflow-hidden">
                <div className="px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-900">
                  Pajak Sewa & Dampak Akuntansi PSAK 73
                </div>
                <div className="divide-y divide-slate-100 text-xs">
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">PPh Pasal 4(2) Sewa (10%) — Thn 1</span>
                    <span className="font-mono tabular-nums text-slate-900">
                      {formatIDR(calc.tax.year1Pph4Ayat2)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">Akumulasi PPh 4(2) ({params.leaseTenor} Thn)</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {formatIDR(calc.tax.totalPph4Ayat2OverTenor)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">Tax Shield PPh Badan (22%) — Thn 1</span>
                    <span className="font-mono tabular-nums text-emerald-700 font-medium">
                      +{formatIDR(calc.tax.year1TaxShield)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">Total Tax Shield ({params.leaseTenor} Thn)</span>
                    <span className="font-mono tabular-nums text-emerald-700 font-semibold">
                      +{formatIDR(calc.tax.totalTaxShieldOverTenor)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">
                      PSAK 73 Lease Liability (IBR {formatPct(calc.tax.psak73IbrRate, 1)})
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 font-medium">
                      {formatIDR(calc.tax.psak73LeaseLiabilityPv)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2">
                    <span className="text-slate-600">Estimasi ROU Asset (Proporsional)</span>
                    <span className="font-mono tabular-nums text-slate-800">
                      {formatIDR(calc.tax.psak73RouAssetEstimate)}
                    </span>
                  </div>
                  <div className="flex justify-between px-3.5 py-2 bg-slate-50/70">
                    <span className="text-slate-700 font-medium">Uplift EBITDA Akuntansi (Thn 1)</span>
                    <span className="font-mono tabular-nums text-slate-900 font-semibold">
                      +{formatIDR(calc.tax.psak73EbitdaUpliftYear1)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {agent2 ? (
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div>
                  <div className="text-[11px] font-medium text-emerald-700">
                    Output Agent 02 · Tax & PSAK 73
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {agent2.headline}
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-slate-700">
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Optimalisasi Pajak</div>
                    <p>{agent2.taxOptimizationSummary}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Dampak Status {params.sellerStatus}</div>
                    <p>{agent2.pkpImpactNote}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Dampak Neraca PSAK 73</div>
                    <p>{agent2.psak73BalanceSheetNote}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">Analisis Tax Shield 22%</div>
                    <p>{agent2.pphBadanShieldAnalysis}</p>
                  </div>
                </div>
                {agent2.taxRisksAndWarnings.length > 0 && (
                  <div className="p-3 bg-amber-50/60 border border-amber-200 rounded-md">
                    <div className="text-xs font-semibold text-amber-900 mb-1">
                      Catatan Kepatuhan & Risiko Pajak
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-amber-900/90">
                      {agent2.taxRisksAndWarnings.map((w, i) => (
                        <li key={i}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
                Jalankan analisis multi-agent untuk menambahkan telaah kepatuhan pajak &amp; dampak rasio keuangan PSAK 73 dari Agent 02.
              </div>
            )}
          </div>
        )}

        {activeTab === 'legal' && (
          <div className="space-y-5">
            {agent3 && (
              <div className="space-y-3">
                <div>
                  <div className="text-[11px] font-medium text-emerald-700">
                    Output Agent 03 · Legal & Risk
                  </div>
                  <h3 className="text-sm font-semibold text-slate-900 mt-0.5">
                    {agent3.headline}
                  </h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs leading-relaxed text-slate-700">
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">
                      Struktur Triple Net Lease (NNN)
                    </div>
                    <p>{agent3.tripleNetStructureNote}</p>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 mb-1">
                      Mekanisme Buyback / Perpanjangan
                    </div>
                    <p>{agent3.buybackMechanismNote}</p>
                  </div>
                </div>
                {agent3.operationalProtectionClauses.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold text-slate-900 mb-1.5">
                      Klausul Perlindungan Operasional Penyewa
                    </div>
                    <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-700 list-disc pl-4">
                      {agent3.operationalProtectionClauses.map((clause, idx) => (
                        <li key={idx}>{clause}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Interactive Due Diligence Checklist */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-semibold text-slate-900">
                  Checklist Dokumen Due Diligence Legalitas
                </h3>
                <span className="text-[11px] font-mono tabular-nums text-slate-600">
                  Terverifikasi: {checkedCount}/{ddItems.length} dokumen
                </span>
              </div>
              <div className="border border-slate-200 rounded-md divide-y divide-slate-100">
                {ddItems.map((item) => {
                  const isChecked = !!checkedDocs[item.code];
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() =>
                        setCheckedDocs((prev) => ({
                          ...prev,
                          [item.code]: !prev[item.code],
                        }))
                      }
                      className="w-full text-left px-3.5 py-2.5 flex items-start gap-3 hover:bg-slate-50/70 transition-colors cursor-pointer"
                    >
                      <span className="mt-0.5 shrink-0 text-slate-400">
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-emerald-600" />
                        ) : (
                          <Square className="w-4 h-4" />
                        )}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span
                            className={`text-xs font-semibold ${
                              isChecked ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {item.document}
                          </span>
                          <span className="text-[10px] font-mono text-slate-400">
                            {item.code}
                          </span>
                          <span
                            className={`text-[10px] font-medium ${
                              item.priority === 'WAJIB'
                                ? 'text-red-700'
                                : 'text-amber-700'
                            }`}
                          >
                            · {item.priority}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {item.requirement} — {item.verificationFocus}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {agent3?.redFlagsToMitigate && agent3.redFlagsToMitigate.length > 0 && (
              <div className="p-3 bg-red-50/50 border border-red-200 rounded-md">
                <div className="text-xs font-semibold text-red-900 mb-1">
                  Risiko Kritis yang Wajib Dimitigasi
                </div>
                <ul className="list-disc pl-4 space-y-1 text-xs text-red-900/90">
                  {agent3.redFlagsToMitigate.map((flag, i) => (
                    <li key={i}>{flag}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {activeTab === 'termsheet' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100 no-print">
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <FileText className="w-3.5 h-3.5 text-slate-500" />
                <span>
                  {agent4
                    ? 'Disusun oleh Agent 04 (Deal Orchestrator)'
                    : 'Draf Awal Deterministik (jalankan 4 agen untuk versi final)'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyTermSheet}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-800 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadTermSheet}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0F172A] hover:bg-slate-800 text-white rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .md
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium border border-slate-200 hover:bg-slate-50 text-slate-700 rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Cetak
                </button>
              </div>
            </div>

            {agent4?.executiveSummary && (
              <div className="p-3.5 bg-[#0F172A] text-white rounded-md space-y-1">
                <div className="text-[11px] font-medium text-emerald-400">
                  Ringkasan Eksekutif Orchestrator · Rekomendasi Skenario {agent4.recommendedScenarioId}
                </div>
                <p className="text-xs leading-relaxed text-slate-100">
                  {agent4.executiveSummary}
                </p>
                <p className="text-[11px] text-slate-300 pt-1">
                  Validasi Target Dana Segar: {agent4.targetCashInValidation}
                </p>
              </div>
            )}

            <div className="p-4 lg:p-6 bg-slate-50/50 border border-slate-200 rounded-md print-only-panel">
              <SafeMarkdown content={termSheetMarkdown} />
            </div>

            {agent4?.nextSteps && agent4.nextSteps.length > 0 && (
              <div className="pt-2 border-t border-slate-100">
                <div className="text-xs font-semibold text-slate-900 mb-1.5">
                  Rencana Eksekusi Selanjutnya
                </div>
                <ol className="list-decimal pl-4 space-y-1 text-xs text-slate-700">
                  {agent4.nextSteps.map((step, idx) => (
                    <li key={idx}>{step}</li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
