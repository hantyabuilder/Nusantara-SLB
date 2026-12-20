import type {
  BuybackSummary,
  CapRateSensitivityRow,
  CashflowStatus,
  LocationType,
  SLBCalculation,
  SLBInputParams,
  ScenarioMetrics,
  TaxAndPsakBreakdown,
  YearlyProjection,
} from '../types/slb.ts';

export const LOCATION_OPTIONS: Record<
  LocationType,
  {
    label: string;
    shortLabel: string;
    capRateRange: [number, number];
    defaultCapRate: number;
    marketNote: string;
  }
> = {
  tier1: {
    label: 'Kawasan Industri Tier-1 (Cikarang / Karawang)',
    shortLabel: 'Cikarang / Karawang (Tier-1)',
    capRateRange: [0.075, 0.085],
    defaultCapRate: 0.08,
    marketNote: 'Likuiditas tinggi, diminati REIT & dana institusional logistik/manufaktur.',
  },
  tier2: {
    label: 'Kawasan Industri Jateng / Jatim (Kendal / KITB / SIER)',
    shortLabel: 'Kendal / KITB / SIER',
    capRateRange: [0.085, 0.095],
    defaultCapRate: 0.09,
    marketNote: 'Kawasan industri berkembang dengan dukungan insentif KEK & konektivitas tol.',
  },
  non_estate: {
    label: 'Non-Kawasan Industri (Zonasi Industri / Luar Estate)',
    shortLabel: 'Non-Kawasan Industri',
    capRateRange: [0.085, 0.095],
    defaultCapRate: 0.095,
    marketNote: 'Risiko perizinan & likuiditas lebih tinggi, memerlukan premi Cap Rate & DD ketat.',
  },
};

export const DEFAULT_SLB_PARAMS: SLBInputParams = {
  facilityName: 'Pabrik Manufaktur Kendal / KITB',
  locationType: 'tier2',
  landArea: 10000,
  buildingArea: 6000,
  marketValue: 45_000_000_000,
  targetCashIn: 40_000_000_000,
  ebitda: 14_000_000_000,
  leaseTenor: 10,
  buybackEnabled: true,
  buybackYear: 10,
  sellerStatus: 'PKP',
  customCapRate: null,
};

export const ESCALATION_RATE = 0.06; // +6% every 2 years
export const ESCALATION_INTERVAL = 2; // years
export const PPH_FINAL_RATE = 0.025; // 2.5% (PP 34/2016)
export const PPN_RATE_PKP = 0.11; // 11% (UU HPP)
export const PPH_4_AYAT_2_RATE = 0.10; // 10% final tax on land & building rental
export const PPH_BADAN_RATE = 0.22; // 22% corporate income tax rate
export const BPHTB_RATE = 0.05; // 5% buyer-side acquisition tax reference
export const CLOSING_COST_RATE = 0.005; // 0.5% seller-side notary/legal/appraisal estimate
export const PSAK73_IBR_RATE = 0.085; // 8.5% IDR corporate incremental borrowing rate proxy

export function classifyCashflowStatus(ratio: number): CashflowStatus {
  if (ratio <= 0.25) return 'AMAN';
  if (ratio <= 0.30) return 'WASPADA';
  if (ratio <= 0.40) return 'WARNING';
  return 'CRITICAL';
}

export function getEscalationFactor(year: number): number {
  const stepCount = Math.floor((Math.max(1, year) - 1) / ESCALATION_INTERVAL);
  return Math.pow(1 + ESCALATION_RATE, stepCount);
}

function buildSchedule(
  salePrice: number,
  capRate: number,
  ebitda: number,
  leaseTenor: number
): YearlyProjection[] {
  const year1Rent = salePrice * capRate;
  const rows: YearlyProjection[] = [];
  let cumulative = 0;

  for (let year = 1; year <= 15; year++) {
    const escalationFactor = getEscalationFactor(year);
    const grossAnnualRent = year1Rent * escalationFactor;
    const grossMonthlyRent = grossAnnualRent / 12;
    const pph4Ayat2 = grossAnnualRent * PPH_4_AYAT_2_RATE;
    const netRentToInvestor = grossAnnualRent - pph4Ayat2;
    const taxShieldPphBadan = grossAnnualRent * PPH_BADAN_RATE;
    const effectiveRentAfterTaxShield = grossAnnualRent - taxShieldPphBadan;
    const safeRentCeiling30 = ebitda * 0.30;
    const rentToEbitdaRatio = ebitda > 0 ? grossAnnualRent / ebitda : 1;
    const isWithinTenor = year <= leaseTenor;
    if (isWithinTenor) {
      cumulative += grossAnnualRent;
    }

    rows.push({
      year,
      escalationFactor,
      grossAnnualRent,
      grossMonthlyRent,
      pph4Ayat2,
      netRentToInvestor,
      taxShieldPphBadan,
      effectiveRentAfterTaxShield,
      ebitda,
      safeRentCeiling30,
      rentToEbitdaRatio,
      status: classifyCashflowStatus(rentToEbitdaRatio),
      cumulativeRent: cumulative,
      isWithinTenor,
    });
  }

  return rows;
}

function computePresentValueOfRents(
  projections: YearlyProjection[],
  tenor: number,
  discountRate: number
): number {
  let pv = 0;
  for (let i = 0; i < Math.min(tenor, projections.length); i++) {
    pv += projections[i].grossAnnualRent / Math.pow(1 + discountRate, i + 1);
  }
  return pv;
}

function buildScenario(
  id: 'A' | 'B' | 'C',
  name: string,
  subtitle: string,
  salePrice: number,
  capRate: number,
  tenor: number,
  buybackEnabled: boolean,
  buybackYear: number,
  params: SLBInputParams,
  investorYieldComment: string
): ScenarioMetrics {
  const schedule = buildSchedule(salePrice, capRate, params.ebitda, tenor);
  const withinTenor = schedule.slice(0, tenor);
  const year1AnnualRent = schedule[0].grossAnnualRent;
  const year1MonthlyRent = year1AnnualRent / 12;
  const pphFinal = salePrice * PPH_FINAL_RATE;
  const closingCost = salePrice * CLOSING_COST_RATE;
  const netCashIn = salePrice - pphFinal - closingCost;
  const totalRentOverTenor = withinTenor.reduce((acc, r) => acc + r.grossAnnualRent, 0);
  const totalTaxShield = withinTenor.reduce((acc, r) => acc + r.taxShieldPphBadan, 0);
  const peakRentToEbitdaRatio = Math.max(...withinTenor.map((r) => r.rentToEbitdaRatio));
  const psak73Liability = computePresentValueOfRents(schedule, tenor, PSAK73_IBR_RATE);

  return {
    id,
    name,
    subtitle,
    salePrice,
    capRate,
    tenor,
    buybackEnabled,
    buybackYear: buybackEnabled ? Math.min(buybackYear, tenor) : 0,
    year1AnnualRent,
    year1MonthlyRent,
    netCashIn,
    targetGap: netCashIn - params.targetCashIn,
    rentToEbitdaRatio: schedule[0].rentToEbitdaRatio,
    peakRentToEbitdaRatio,
    status: classifyCashflowStatus(schedule[0].rentToEbitdaRatio),
    totalRentOverTenor,
    totalTaxShield,
    psak73Liability,
    investorYieldComment,
  };
}

export function calculateSLB(rawParams: SLBInputParams): SLBCalculation {
  const locationInfo = LOCATION_OPTIONS[rawParams.locationType] ?? LOCATION_OPTIONS.tier2;
  const leaseTenor = Math.min(15, Math.max(5, Math.round(rawParams.leaseTenor)));
  const buybackYear = rawParams.buybackEnabled
    ? Math.min(leaseTenor, Math.max(3, Math.round(rawParams.buybackYear || leaseTenor)))
    : leaseTenor;
  const safeParams: SLBInputParams = {
    ...rawParams,
    landArea: Math.max(100, Number(rawParams.landArea) || 10000),
    buildingArea: Math.max(50, Number(rawParams.buildingArea) || 6000),
    marketValue: Math.max(1_000_000_000, Number(rawParams.marketValue) || 45_000_000_000),
    targetCashIn: Math.max(500_000_000, Number(rawParams.targetCashIn) || 40_000_000_000),
    ebitda: Math.max(500_000_000, Number(rawParams.ebitda) || 14_000_000_000),
    leaseTenor,
    buybackYear,
  };

  const isCustomCapRate =
    typeof safeParams.customCapRate === 'number' &&
    safeParams.customCapRate >= 0.05 &&
    safeParams.customCapRate <= 0.14;

  const appliedCapRate = isCustomCapRate
    ? (safeParams.customCapRate as number)
    : locationInfo.defaultCapRate;

  const recommendedSalePrice = safeParams.marketValue;
  const maxSafeSalePrice30Pct = (safeParams.ebitda * 0.30) / appliedCapRate;

  const projections = buildSchedule(
    recommendedSalePrice,
    appliedCapRate,
    safeParams.ebitda,
    leaseTenor
  );
  const withinTenor = projections.slice(0, leaseTenor);

  const year1 = projections[0];
  const peakRentToEbitdaRatioWithinTenor = Math.max(
    ...withinTenor.map((row) => row.rentToEbitdaRatio)
  );
  const totalRentOverTenor = withinTenor.reduce((acc, row) => acc + row.grossAnnualRent, 0);
  const totalPph4Ayat2OverTenor = withinTenor.reduce((acc, row) => acc + row.pph4Ayat2, 0);
  const totalTaxShieldOverTenor = withinTenor.reduce((acc, row) => acc + row.taxShieldPphBadan, 0);

  // Tax & Cash-In breakdown
  const pphFinalAmount = recommendedSalePrice * PPH_FINAL_RATE;
  const ppnRate = safeParams.sellerStatus === 'PKP' ? PPN_RATE_PKP : 0;
  const ppnAmount = recommendedSalePrice * ppnRate;
  const ppnInclusiveAdjustedPrice =
    safeParams.sellerStatus === 'PKP'
      ? recommendedSalePrice / (1 + PPN_RATE_PKP)
      : recommendedSalePrice;
  const estimatedClosingCost = recommendedSalePrice * CLOSING_COST_RATE;
  const buyerBphtbEstimate = recommendedSalePrice * BPHTB_RATE;
  const netCashInSeller = recommendedSalePrice - pphFinalAmount - estimatedClosingCost;
  const netCashInIfPpnInclusive =
    ppnInclusiveAdjustedPrice -
    ppnInclusiveAdjustedPrice * PPH_FINAL_RATE -
    ppnInclusiveAdjustedPrice * CLOSING_COST_RATE;

  // PSAK 73 calculations (Lessee balance sheet proxy)
  const psak73LeaseLiabilityPv = computePresentValueOfRents(
    projections,
    leaseTenor,
    PSAK73_IBR_RATE
  );
  const ratioPvToFairValue = Math.min(1, psak73LeaseLiabilityPv / recommendedSalePrice);
  const carryingValueProxy = recommendedSalePrice * 0.72; // typical depreciated industrial book value proxy
  const psak73RouAssetEstimate = carryingValueProxy * ratioPvToFairValue;
  const psak73Year1Interest = psak73LeaseLiabilityPv * PSAK73_IBR_RATE;
  const psak73Year1Depreciation = psak73RouAssetEstimate / leaseTenor;
  const psak73Year1TotalExpense = psak73Year1Interest + psak73Year1Depreciation;
  const psak73EbitdaUpliftYear1 = year1.grossAnnualRent;

  const tax: TaxAndPsakBreakdown = {
    salePriceBasis: recommendedSalePrice,
    pphFinalRate: PPH_FINAL_RATE,
    pphFinalAmount,
    ppnRate,
    ppnAmount,
    ppnInclusiveAdjustedPrice,
    estimatedClosingCostRate: CLOSING_COST_RATE,
    estimatedClosingCost,
    buyerBphtbEstimate,
    netCashInSeller,
    netCashInIfPpnInclusive,
    targetCashInGap: netCashInSeller - safeParams.targetCashIn,
    targetCashInAchieved: netCashInSeller >= safeParams.targetCashIn,
    year1Pph4Ayat2: year1.pph4Ayat2,
    totalPph4Ayat2OverTenor,
    year1TaxShield: year1.taxShieldPphBadan,
    totalTaxShieldOverTenor,
    psak73IbrRate: PSAK73_IBR_RATE,
    psak73LeaseLiabilityPv,
    psak73RouAssetEstimate,
    psak73Year1Interest,
    psak73Year1Depreciation,
    psak73Year1TotalExpense,
    psak73EbitdaUpliftYear1,
  };

  // Buyback calculation
  const appreciationAssumptionAnnual = 0.025; // conservative industrial appreciation floor
  const indicativeBuybackPrice = safeParams.buybackEnabled
    ? Math.max(
        recommendedSalePrice * 1.05,
        recommendedSalePrice * Math.pow(1 + appreciationAssumptionAnnual, buybackYear)
      )
    : 0;
  const buyback: BuybackSummary = {
    enabled: safeParams.buybackEnabled,
    targetYear: safeParams.buybackEnabled ? buybackYear : 0,
    indicativeBuybackPrice,
    estimatedBphtbOnBuyback: indicativeBuybackPrice * BPHTB_RATE,
    estimatedPphFinalOnBuyback: indicativeBuybackPrice * PPH_FINAL_RATE,
    appreciationAssumptionAnnual,
  };

  // 3 Comparison Scenarios
  const scenarioATenor = Math.min(15, Math.max(12, leaseTenor));
  const scenarioACapRate = Math.min(0.11, appliedCapRate + 0.0025);
  const scenarioA = buildScenario(
    'A',
    'Cash Maximization',
    'Tenor panjang tanpa opsi buyback untuk likuiditas maksimal',
    safeParams.marketValue,
    scenarioACapRate,
    scenarioATenor,
    false,
    0,
    safeParams,
    'Menarik bagi investor REIT/Core Fund karena durasi panjang & tanpa batasan exit.'
  );

  const scenarioBPrice = Math.min(safeParams.marketValue, maxSafeSalePrice30Pct);
  const scenarioB = buildScenario(
    'B',
    'Balanced + Buyback',
    'Keseimbangan arus kas aman (≤30% EBITDA) dengan kontrol aset',
    scenarioBPrice,
    appliedCapRate,
    leaseTenor,
    true,
    buybackYear,
    safeParams,
    'Yield pasar kompetitif dengan jaminan exit buyback terukur di akhir tenor.'
  );

  const scenarioCTenor = Math.max(5, Math.min(7, leaseTenor));
  const scenarioCPrice = safeParams.marketValue * 0.85;
  const scenarioCCapRate = Math.min(0.12, appliedCapRate + 0.0035);
  const scenarioC = buildScenario(
    'C',
    'Short-Term Bridge',
    'Diskon harga 15% untuk closing cepat & buyback jangka pendek',
    scenarioCPrice,
    scenarioCCapRate,
    scenarioCTenor,
    true,
    Math.min(5, scenarioCTenor),
    safeParams,
    'Cocok untuk private equity / credit fund yang mengejar yield bridge & refinancing cepat.'
  );

  // Cap Rate Sensitivity Matrix
  const sensitivityRates = [0.07, 0.075, 0.08, 0.085, 0.09, 0.095, 0.1];
  const sensitivity: CapRateSensitivityRow[] = sensitivityRates.map((rate) => {
    const annualRent = recommendedSalePrice * rate;
    const ratio = safeParams.ebitda > 0 ? annualRent / safeParams.ebitda : 1;
    return {
      capRate: rate,
      annualRent,
      monthlyRent: annualRent / 12,
      rentToEbitdaRatio: ratio,
      status: classifyCashflowStatus(ratio),
      maxSafePriceAt30Pct: (safeParams.ebitda * 0.30) / rate,
    };
  });

  return {
    locationLabel: locationInfo.label,
    locationCapRateRange: locationInfo.capRateRange,
    defaultCapRate: locationInfo.defaultCapRate,
    appliedCapRate,
    isCustomCapRate,
    pricePerSqmLand: recommendedSalePrice / safeParams.landArea,
    pricePerSqmBuilding: recommendedSalePrice / safeParams.buildingArea,
    buildingCoverageRatio: safeParams.buildingArea / safeParams.landArea,
    recommendedSalePrice,
    maxSafeSalePrice30Pct,
    year1AnnualRent: year1.grossAnnualRent,
    year1MonthlyRent: year1.grossMonthlyRent,
    year1RentPerSqmMonth: year1.grossMonthlyRent / safeParams.buildingArea,
    year1RentToEbitdaRatio: year1.rentToEbitdaRatio,
    peakRentToEbitdaRatioWithinTenor,
    cashflowStatus: classifyCashflowStatus(year1.rentToEbitdaRatio),
    needsPriceAdjustment: year1.rentToEbitdaRatio > 0.30,
    totalRentOverTenor,
    escalationRatePct: ESCALATION_RATE * 100,
    escalationIntervalYears: ESCALATION_INTERVAL,
    tax,
    buyback,
    projections,
    scenarios: [scenarioA, scenarioB, scenarioC],
    sensitivity,
  };
}

export function formatIDR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  return `${sign}Rp ${Math.round(abs).toLocaleString('id-ID')}`;
}

export function formatIDRCompact(value: number): string {
  const sign = value < 0 ? '-' : '';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000_000).toFixed(2).replace('.', ',')} T`;
  }
  if (abs >= 1_000_000_000) {
    return `${sign}Rp ${(abs / 1_000_000_000).toFixed(2).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${sign}Rp ${(abs / 1_000_000).toFixed(1).replace('.', ',')} Jt`;
  }
  return formatIDR(value);
}

export function formatPct(decimal: number, digits = 2): string {
  return `${(decimal * 100).toFixed(digits).replace('.', ',')}%`;
}

export function buildFallbackTermSheetMarkdown(
  params: SLBInputParams,
  calc: SLBCalculation
): string {
  const loc = LOCATION_OPTIONS[params.locationType] ?? LOCATION_OPTIONS.tier2;
  const buybackLine = params.buybackEnabled
    ? `Ya — Opsi Beli Kembali (Call Option) dapat dieksekusi pada Tahun ke-${calc.buyback.targetYear} dengan harga indikatif ${formatIDR(calc.buyback.indicativeBuybackPrice)} (belum termasuk BPHTB 5% & PPh Final 2,5% saat pengalihan kembali).`
    : 'Tidak — Tidak ada opsi pembelian kembali (opsi perpanjangan sewa berdasarkan kesepakatan harga pasar).';

  return `# INDICATIVE TERM SHEET — SALE AND LEASEBACK (SLB)

**Dokumen Indikatif (Subject to Contract & Due Diligence)**  
Aset: **${params.facilityName || 'Fasilitas Pabrik Industri'}**  
Lokasi: ${loc.label}

---

### 1. Para Pihak & Objek Transaksi
- **Penjual / Penyewa (Seller-Lessee):** Pemilik Aset (${params.sellerStatus})
- **Pembeli / Pemilik Baru (Buyer-Lessor):** Investor Institusi / REIT Industri / Fund
- **Luas Tanah:** ${params.landArea.toLocaleString('id-ID')} m²
- **Luas Bangunan:** ${params.buildingArea.toLocaleString('id-ID')} m² (KDB ≈ ${(calc.buildingCoverageRatio * 100).toFixed(1)}%)

### 2. Struktur Harga & Hasil Bersih Penjual
- **Harga Jual Indikatif (Exclude PPN):** ${formatIDR(calc.recommendedSalePrice)}
- **PPh Final Pengalihan (2,5% — Penjual):** ${formatIDR(calc.tax.pphFinalAmount)}
- **PPN Transaksi (${params.sellerStatus === 'PKP' ? '11% — Dipungut dari Pembeli' : '0% — Non-PKP'}):** ${formatIDR(calc.tax.ppnAmount)}
- **Estimasi Biaya Notaris/Legal/Appraisal (0,5%):** ${formatIDR(calc.tax.estimatedClosingCost)}
- **Estimasi Net Cash-In Bersih Penjual:** **${formatIDR(calc.tax.netCashInSeller)}**
- **Referensi BPHTB Pembeli (5%):** ${formatIDR(calc.tax.buyerBphtbEstimate)}

### 3. Ketentuan Sewa (Triple Net Lease — NNN)
- **Tenor Sewa:** ${params.leaseTenor} Tahun (Binding / Non-Cancellable)
- **Cap Rate Investor:** ${formatPct(calc.appliedCapRate, 2)}
- **Sewa Tahun Pertama (Bruto):** ${formatIDR(calc.year1AnnualRent)} / tahun (${formatIDR(calc.year1MonthlyRent)} / bulan)
- **Tarif Sewa Efektif Bangunan:** ${formatIDR(calc.year1RentPerSqmMonth)} / m² / bulan
- **Eskalasi Sewa:** +${calc.escalationRatePct}% setiap ${calc.escalationIntervalYears} tahun
- **PPh Sewa Pasal 4 ayat (2) (10%):** Dipotong oleh Penyewa sebesar ${formatIDR(calc.tax.year1Pph4Ayat2)} pada Tahun ke-1
- **Struktur Biaya:** *Triple Net Lease (NNN)* — PBB, asuransi bangunan, dan pemeliharaan struktural/non-struktural utama ditanggung Penyewa

### 4. Rasio Kesehatan Arus Kas & PSAK 73
- **Rent-to-EBITDA Tahun ke-1:** ${formatPct(calc.year1RentToEbitdaRatio, 1)} (Status: **${calc.cashflowStatus}**)
- **Estimasi Liabilitas Sewa Awal (PSAK 73, IBR 8,5%):** ${formatIDR(calc.tax.psak73LeaseLiabilityPv)}
- **Estimasi Tax Shield PPh Badan (22%) Tahun ke-1:** ${formatIDR(calc.tax.year1TaxShield)}

### 5. Opsi Buyback & Kondisi Prasyarat (Conditions Precedent)
- **Opsi Buyback:** ${buybackLine}
- **Conditions Precedent:**
  1. Verifikasi sertifikat **SHGB** clean & clear dengan sisa masa berlaku > ${params.leaseTenor + 5} tahun.
  2. Kelengkapan **PBG/IMB**, **SLF** aktif, dan dokumen lingkungan (**AMDAL / UKL-UPL**).
  3. Persetujuan kreditur/bank apabila terdapat pembebanan **Hak Tanggungan** aktif.
  4. Penilaian independen (KJPP) & persetujuan RUPS/Dewan Komisaris sesuai anggaran dasar.

---
*Catatan: Term sheet ini bersifat indikatif untuk tujuan simulasi awal dan bukan merupakan penawaran mengikat secara hukum.*`;
}
