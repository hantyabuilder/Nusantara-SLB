import { RotateCcw, Play, Loader2, SlidersHorizontal } from 'lucide-react';
import {
  formatIDRCompact,
  formatPct,
  LOCATION_OPTIONS,
} from '../lib/slbCalculator.ts';
import type { LocationType, SLBInputParams, SellerStatus } from '../types/slb.ts';

interface InputSidebarProps {
  params: SLBInputParams;
  onChange: (next: SLBInputParams) => void;
  onRunAnalysis: () => void;
  onReset: () => void;
  isRunning: boolean;
}

function parseNumericInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  return digits ? Number(digits) : 0;
}

export function InputSidebar({
  params,
  onChange,
  onRunAnalysis,
  onReset,
  isRunning,
}: InputSidebarProps) {
  const loc = LOCATION_OPTIONS[params.locationType] ?? LOCATION_OPTIONS.tier2;
  const activeCapRate =
    typeof params.customCapRate === 'number'
      ? params.customCapRate
      : loc.defaultCapRate;

  const update = <K extends keyof SLBInputParams>(key: K, value: SLBInputParams[K]) => {
    const next: SLBInputParams = { ...params, [key]: value };
    if (key === 'leaseTenor' && next.buybackYear > (value as number)) {
      next.buybackYear = value as number;
    }
    onChange(next);
  };

  return (
    <aside className="flex flex-col bg-white border-r border-slate-200 h-full">
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">Parameter Pabrik</h2>
          <p className="text-[11px] text-slate-500">Asumsi dasar transaksi SLB</p>
        </div>
        <button
          type="button"
          onClick={onReset}
          disabled={isRunning}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-900 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          title="Reset ke data demo Kendal / KITB"
        >
          <RotateCcw className="w-3 h-3" />
          Reset
        </button>
      </div>

      <div className="flex-1 overflow-y-auto panel-scroll px-4 py-4 space-y-4">
        {/* Facility Name */}
        <div>
          <label
            htmlFor="facilityName"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Nama Aset / Pabrik
          </label>
          <input
            id="facilityName"
            type="text"
            value={params.facilityName}
            onChange={(e) => update('facilityName', e.target.value)}
            placeholder="Contoh: Pabrik Tekstil Kendal"
            className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
          />
        </div>

        {/* Location Dropdown */}
        <div>
          <label
            htmlFor="locationType"
            className="block text-xs font-medium text-slate-700 mb-1"
          >
            Lokasi Kawasan Industri
          </label>
          <select
            id="locationType"
            value={params.locationType}
            onChange={(e) => {
              const nextLoc = e.target.value as LocationType;
              onChange({
                ...params,
                locationType: nextLoc,
                customCapRate: null,
              });
            }}
            className="w-full px-2.5 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
          >
            <option value="tier1">{LOCATION_OPTIONS.tier1.label}</option>
            <option value="tier2">{LOCATION_OPTIONS.tier2.label}</option>
            <option value="non_estate">{LOCATION_OPTIONS.non_estate.label}</option>
          </select>
          <p className="mt-1 text-[11px] text-slate-500">
            Acuan Cap Rate: {formatPct(loc.capRateRange[0], 1)} – {formatPct(loc.capRateRange[1], 1)}
          </p>
        </div>

        {/* Land & Building Area */}
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label
              htmlFor="landArea"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Luas Tanah (m²)
            </label>
            <input
              id="landArea"
              type="text"
              inputMode="numeric"
              value={params.landArea.toLocaleString('id-ID')}
              onChange={(e) => update('landArea', parseNumericInput(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
            />
          </div>
          <div>
            <label
              htmlFor="buildingArea"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Luas Bangunan (m²)
            </label>
            <input
              id="buildingArea"
              type="text"
              inputMode="numeric"
              value={params.buildingArea.toLocaleString('id-ID')}
              onChange={(e) => update('buildingArea', parseNumericInput(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
            />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3.5 space-y-3.5">
          {/* Market Value */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label htmlFor="marketValue" className="text-xs font-medium text-slate-700">
                Estimasi Harga Pasar (Rp)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-emerald-700 font-medium">
                {formatIDRCompact(params.marketValue)}
              </span>
            </div>
            <input
              id="marketValue"
              type="text"
              inputMode="numeric"
              value={params.marketValue.toLocaleString('id-ID')}
              onChange={(e) => update('marketValue', parseNumericInput(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
            />
          </div>

          {/* Target Cash-In */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label htmlFor="targetCashIn" className="text-xs font-medium text-slate-700">
                Target Dana Segar (Rp)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-600">
                {formatIDRCompact(params.targetCashIn)}
              </span>
            </div>
            <input
              id="targetCashIn"
              type="text"
              inputMode="numeric"
              value={params.targetCashIn.toLocaleString('id-ID')}
              onChange={(e) => update('targetCashIn', parseNumericInput(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
            />
          </div>

          {/* Annual EBITDA */}
          <div>
            <div className="flex items-baseline justify-between mb-1">
              <label htmlFor="ebitda" className="text-xs font-medium text-slate-700">
                EBITDA Tahunan Pabrik (Rp)
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-600">
                {formatIDRCompact(params.ebitda)}
              </span>
            </div>
            <input
              id="ebitda"
              type="text"
              inputMode="numeric"
              value={params.ebitda.toLocaleString('id-ID')}
              onChange={(e) => update('ebitda', parseNumericInput(e.target.value))}
              className="w-full px-2.5 py-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
            />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3.5 space-y-4">
          {/* Tenor Slider */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="leaseTenor" className="text-xs font-medium text-slate-700">
                Tenor Sewa
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                {params.leaseTenor} Tahun
              </span>
            </div>
            <input
              id="leaseTenor"
              type="range"
              min={5}
              max={15}
              step={1}
              value={params.leaseTenor}
              onChange={(e) => update('leaseTenor', Number(e.target.value))}
              className="w-full slb-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1">
              <span>5 thn</span>
              <span>10 thn</span>
              <span>15 thn</span>
            </div>
          </div>

          {/* Cap Rate Fine-tune Slider */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="capRate"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-700"
              >
                <SlidersHorizontal className="w-3 h-3 text-slate-400" />
                Cap Rate Investor
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-mono tabular-nums font-semibold text-slate-900">
                  {formatPct(activeCapRate, 2)}
                </span>
                {typeof params.customCapRate === 'number' && (
                  <button
                    type="button"
                    onClick={() => update('customCapRate', null)}
                    className="text-[10px] text-emerald-700 hover:underline cursor-pointer"
                  >
                    Default
                  </button>
                )}
              </div>
            </div>
            <input
              id="capRate"
              type="range"
              min={6.5}
              max={11.5}
              step={0.25}
              value={Number((activeCapRate * 100).toFixed(2))}
              onChange={(e) => update('customCapRate', Number(e.target.value) / 100)}
              className="w-full slb-slider"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400 mt-1">
              <span>6,5%</span>
              <span>9,0%</span>
              <span>11,5%</span>
            </div>
          </div>

          {/* Buyback Option Toggle */}
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Opsi Buyback (Call Option)
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              {[
                { val: true, label: 'Ya' },
                { val: false, label: 'Tidak' },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => update('buybackEnabled', opt.val)}
                  className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    params.buybackEnabled === opt.val
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {params.buybackEnabled && (
              <div className="mt-2 flex items-center justify-between gap-2">
                <label htmlFor="buybackYear" className="text-[11px] text-slate-600">
                  Target Tahun Buyback
                </label>
                <select
                  id="buybackYear"
                  value={Math.min(params.buybackYear, params.leaseTenor)}
                  onChange={(e) => update('buybackYear', Number(e.target.value))}
                  className="px-2 py-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded text-slate-900 focus:outline-none focus:border-emerald-600"
                >
                  {Array.from(
                    { length: Math.max(1, params.leaseTenor - 2) },
                    (_, i) => i + 3
                  ).map((yr) => (
                    <option key={yr} value={yr}>
                      Tahun ke-{yr}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Seller Tax Status */}
          <div>
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Status Pajak Penjual
            </span>
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-md">
              {(['PKP', 'Non-PKP'] as SellerStatus[]).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => update('sellerStatus', status)}
                  className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                    params.sellerStatus === status
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11px] text-slate-500">
              {params.sellerStatus === 'PKP'
                ? 'PPN 11% dipungut sebagai pajak keluaran dari pembeli.'
                : 'Tanpa pungutan PPN; PPh Final pengalihan 2,5% tetap berlaku.'}
            </p>
          </div>
        </div>
      </div>

      {/* Primary Action */}
      <div className="p-4 border-t border-slate-200 bg-slate-50/70">
        <button
          type="button"
          onClick={onRunAnalysis}
          disabled={isRunning}
          className="w-full py-2.5 px-4 bg-[#0F172A] hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-semibold rounded-md inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isRunning ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Menganalisis 4 Agen...
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 fill-current" />
              Jalankan Analisis Multi-Agent
            </>
          )}
        </button>
      </div>
    </aside>
  );
}
