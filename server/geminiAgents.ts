import { GoogleGenAI } from '@google/genai';
import {
  calculateSLB,
  formatIDR,
  formatPct,
  LOCATION_OPTIONS,
} from '../src/lib/slbCalculator.ts';
import type {
  Agent1Output,
  Agent2Output,
  Agent3Output,
  Agent4Output,
  AppliedParamChange,
  FullAnalysisState,
  LocationType,
  SLBCalculation,
  SLBInputParams,
  SellerStatus,
} from '../src/types/slb.ts';

const MODEL_NAME = 'gemini-helium';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY belum dikonfigurasi pada server. Silakan periksa panel Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function parseJsonResponse<T>(text: string | undefined, agentLabel: string): T {
  const raw = (text ?? '').trim();
  if (!raw) {
    throw new Error(`${agentLabel} tidak mengembalikan output JSON.`);
  }
  const cleaned = raw
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function buildFactSheet(params: SLBInputParams, calc: SLBCalculation): string {
  const loc = LOCATION_OPTIONS[params.locationType] ?? LOCATION_OPTIONS.tier2;
  const tenorProjections = calc.projections
    .slice(0, params.leaseTenor)
    .map(
      (p) =>
        `Thn ${p.year}: Sewa ${formatIDR(p.grossAnnualRent)} (${formatPct(p.rentToEbitdaRatio, 1)} EBITDA, ${p.status})`
    )
    .join('\n');

  return [
    `NAMA ASET: ${params.facilityName}`,
    `LOKASI: ${loc.label} (rentang Cap Rate pasar: ${formatPct(loc.capRateRange[0], 1)} - ${formatPct(loc.capRateRange[1], 1)})`,
    `LUAS TANAH: ${params.landArea.toLocaleString('id-ID')} m2 | LUAS BANGUNAN: ${params.buildingArea.toLocaleString('id-ID')} m2`,
    `HARGA PASAR / REKOMENDASI: ${formatIDR(calc.recommendedSalePrice)} (${formatIDR(calc.pricePerSqmLand)}/m2 tanah)`,
    `HARGA AMAN MAKSIMAL (BATAS 30% EBITDA): ${formatIDR(calc.maxSafeSalePrice30Pct)}`,
    `TARGET DANA SEGAR (NET CASH-IN): ${formatIDR(params.targetCashIn)}`,
    `ESTIMASI NET CASH-IN BERSIH PENJUAL: ${formatIDR(calc.tax.netCashInSeller)} (Gap vs Target: ${formatIDR(calc.tax.targetCashInGap)}, Tercapai: ${calc.tax.targetCashInAchieved ? 'YA' : 'TIDAK'})`,
    `EBITDA TAHUNAN PABRIK: ${formatIDR(params.ebitda)}`,
    `CAP RATE DITERAPKAN: ${formatPct(calc.appliedCapRate, 2)}${calc.isCustomCapRate ? ' (kustom)' : ' (standar lokasi)'}`,
    `TENOR SEWA: ${params.leaseTenor} tahun | ESKALASI: +${calc.escalationRatePct}% setiap ${calc.escalationIntervalYears} tahun`,
    `SEWA TAHUN KE-1 (BRUTO): ${formatIDR(calc.year1AnnualRent)}/tahun (${formatIDR(calc.year1MonthlyRent)}/bulan, ${formatIDR(calc.year1RentPerSqmMonth)}/m2/bulan)`,
    `RENT-TO-EBITDA TAHUN KE-1: ${formatPct(calc.year1RentToEbitdaRatio, 1)} | PUNCAK SELAMA TENOR: ${formatPct(calc.peakRentToEbitdaRatioWithinTenor, 1)} | STATUS: ${calc.cashflowStatus}`,
    `STATUS PENJUAL: ${params.sellerStatus}`,
    `PPh FINAL PENGALIHAN (2,5%): ${formatIDR(calc.tax.pphFinalAmount)}`,
    `PPN TRANSAKSI (${formatPct(calc.tax.ppnRate, 0)}): ${formatIDR(calc.tax.ppnAmount)} (Referensi jika harga termasuk PPN, Net Cash-In = ${formatIDR(calc.tax.netCashInIfPpnInclusive)})`,
    `ESTIMASI BIAYA CLOSING (0,5%): ${formatIDR(calc.tax.estimatedClosingCost)}`,
    `BPHTB PEMBELI (5% referensi): ${formatIDR(calc.tax.buyerBphtbEstimate)}`,
    `PPh PASAL 4 AYAT 2 SEWA (10%) THN 1: ${formatIDR(calc.tax.year1Pph4Ayat2)} | TOTAL TENOR: ${formatIDR(calc.tax.totalPph4Ayat2OverTenor)}`,
    `TAX SHIELD PPh BADAN (22%) THN 1: ${formatIDR(calc.tax.year1TaxShield)} | TOTAL TENOR: ${formatIDR(calc.tax.totalTaxShieldOverTenor)}`,
    `PSAK 73 (IBR ${formatPct(calc.tax.psak73IbrRate, 1)}): Liabilitas Sewa PV = ${formatIDR(calc.tax.psak73LeaseLiabilityPv)} | ROU Asset = ${formatIDR(calc.tax.psak73RouAssetEstimate)} | Beban Bunga Thn 1 = ${formatIDR(calc.tax.psak73Year1Interest)} | Penyusutan ROU Thn 1 = ${formatIDR(calc.tax.psak73Year1Depreciation)}`,
    `OPSI BUYBACK: ${params.buybackEnabled ? `Aktif (Tahun ke-${calc.buyback.targetYear}, Harga Indikatif ${formatIDR(calc.buyback.indicativeBuybackPrice)})` : 'Tidak Aktif'}`,
    `RINGKASAN 3 SKENARIO:`,
    ...calc.scenarios.map(
      (s) =>
        `- Skenario ${s.id} (${s.name}): Harga ${formatIDR(s.salePrice)}, Cap Rate ${formatPct(s.capRate, 2)}, Tenor ${s.tenor} thn, Buyback ${s.buybackEnabled ? `Ya (Thn ${s.buybackYear})` : 'Tidak'}, Net Cash-In ${formatIDR(s.netCashIn)}, Sewa Thn 1 ${formatIDR(s.year1AnnualRent)} (${formatPct(s.rentToEbitdaRatio, 1)} EBITDA, ${s.status})`
    ),
    `PROYEKSI SEWA SELAMA TENOR:`,
    tenorProjections,
  ].join('\n');
}

export async function runAgent1Valuation(
  params: SLBInputParams,
  calc: SLBCalculation
): Promise<Agent1Output> {
  const ai = getAiClient();
  const facts = buildFactSheet(params, calc);

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction:
      'Anda adalah Agent 1: Valuation & Cashflow Specialist untuk transaksi Sale and Leaseback (SLB) aset pabrik & gudang industri di Indonesia. Gunakan data numerik deterministik yang diberikan secara presisi, jangan mengarang angka baru yang bertentangan. Tulis dalam Bahasa Indonesia korporasi yang tajam, ringkas, dan bernilai strategis.',
    input: `Analisis kelayakan valuasi, Cap Rate, eskalasi sewa +6%/2 tahun, dan kesehatan rasio Rent-to-EBITDA untuk transaksi berikut:\n\n${facts}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: {
            type: 'string',
            description: 'Ringkasan 1 kalimat tegas mengenai valuasi dan kesehatan arus kas.',
          },
          capRateRationale: {
            type: 'string',
            description: 'Analisis kesesuaian Cap Rate dengan lokasi kawasan industri dan pasar Indonesia.',
          },
          valuationAssessment: {
            type: 'string',
            description: 'Evaluasi harga pasar per m2 dan daya tarik bagi investor institusional/REIT.',
          },
          cashflowHealthNote: {
            type: 'string',
            description: 'Evaluasi rasio Rent-to-EBITDA tahun ke-1 dan puncaknya terhadap ambang batas 30%.',
          },
          recommendedAdjustment: {
            type: 'string',
            description: 'Rekomendasi konkret penyesuaian harga jual, cap rate, atau eskalasi jika rasio >30% atau mendekati batas.',
          },
          keyNegotiationLevers: {
            type: 'array',
            items: { type: 'string' },
            description: '3–4 tuas negosiasi komersial utama dengan investor.',
          },
        },
        required: [
          'headline',
          'capRateRationale',
          'valuationAssessment',
          'cashflowHealthNote',
          'recommendedAdjustment',
          'keyNegotiationLevers',
        ],
      },
    },
  });

  return parseJsonResponse<Agent1Output>(interaction.output_text, 'Agent 1 (Valuation)');
}

export async function runAgent2TaxPsak(
  params: SLBInputParams,
  calc: SLBCalculation,
  agent1: Agent1Output
): Promise<Agent2Output> {
  const ai = getAiClient();
  const facts = buildFactSheet(params, calc);

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction:
      'Anda adalah Agent 2: Tax & PSAK 73 Specialist Indonesia (brevet & akuntansi korporasi properti industri). Mengacu pada PP 34/2016 (PPh Final 2,5%), UU HPP (PPN 11% untuk PKP), PPh Pasal 4 ayat (2) sewa 10%, PPh Badan 22%, dan PSAK 73 (sewa/SLB penyewa). Gunakan angka persis dari lembar fakta. Bahasa Indonesia profesional dan ringkas.',
    input: `Susun analisis pajak dan dampak akuntansi PSAK 73 berdasarkan lembar fakta dan hasil Agent 1 berikut.\n\n${facts}\n\nRingkasan Agent 1: ${agent1.headline}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: {
            type: 'string',
            description: 'Ringkasan 1 kalimat dampak pajak dan Net Cash-In bersih.',
          },
          taxOptimizationSummary: {
            type: 'string',
            description: 'Penjelasan komprehensif atas PPh Final 2,5%, biaya closing, dan Net Cash-In penjual.',
          },
          pkpImpactNote: {
            type: 'string',
            description: 'Dampak status PKP vs Non-PKP terhadap PPN 11%, faktur pajak keluaran, dan negosiasi harga exclude vs include PPN.',
          },
          psak73BalanceSheetNote: {
            type: 'string',
            description: 'Dampak pengakuan Right-of-Use Asset, Lease Liability, kenaikan EBITDA akuntansi, serta rasio DER/leverage perusahaan.',
          },
          pphBadanShieldAnalysis: {
            type: 'string',
            description: 'Analisis manfaat penghematan pajak (tax shield 22%) dari beban penyusutan ROU & bunga / sewa.',
          },
          taxRisksAndWarnings: {
            type: 'array',
            items: { type: 'string' },
            description: '3–4 catatan risiko kepatuhan pajak (termasuk aspek PPh 4(2) 10%, potensi BPHTB saat buyback, dan harga transfer/wajar).',
          },
        },
        required: [
          'headline',
          'taxOptimizationSummary',
          'pkpImpactNote',
          'psak73BalanceSheetNote',
          'pphBadanShieldAnalysis',
          'taxRisksAndWarnings',
        ],
      },
    },
  });

  return parseJsonResponse<Agent2Output>(interaction.output_text, 'Agent 2 (Tax & PSAK 73)');
}

export async function runAgent3LegalRisk(
  params: SLBInputParams,
  calc: SLBCalculation,
  agent1: Agent1Output
): Promise<Agent3Output> {
  const ai = getAiClient();
  const facts = buildFactSheet(params, calc);

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction:
      'Anda adalah Agent 3: Legal, Structuring & Industrial Real Estate Risk Counsel di Indonesia. Ahli dalam perjanjian Sale and Leaseback, Triple Net Lease (NNN), Opsi Buyback (Call Option), SHGB, PBG/IMB, SLF, AMDAL/UKL-UPL, dan pelepasan Hak Tanggungan. Bahasa Indonesia tegas dan aplikatif.',
    input: `Rancang kerangka hukum NNN lease, mekanisme buyback, klausul perlindungan operasional penyewa, dan checklist due diligence wajib untuk transaksi berikut:\n\n${facts}\n\nRingkasan Agent 1: ${agent1.headline}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          headline: {
            type: 'string',
            description: 'Ringkasan 1 kalimat kesiapan struktur hukum dan profil risiko.',
          },
          tripleNetStructureNote: {
            type: 'string',
            description: 'Pembagian kewajiban biaya Triple Net Lease (PBB, asuransi all-risk, capex struktural vs rutin).',
          },
          buybackMechanismNote: {
            type: 'string',
            description: 'Skema mekanisme buyback (jika aktif) atau hak perpanjangan sewa / ROFR (jika nonaktif), termasuk antisipasi pajak pengalihan kembali.',
          },
          operationalProtectionClauses: {
            type: 'array',
            items: { type: 'string' },
            description: '4 klausul utama pelindung kelangsungan operasional pabrik penyewa.',
          },
          dueDiligenceChecklist: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                document: { type: 'string' },
                requirement: { type: 'string' },
                priority: { type: 'string', enum: ['WAJIB', 'PENTING', 'PENDUKUNG'] },
                verificationFocus: { type: 'string' },
              },
              required: ['code', 'document', 'requirement', 'priority', 'verificationFocus'],
            },
            description: '5–6 dokumen due diligence utama (SHGB, PBG/IMB, SLF, AMDAL/UKL-UPL, PBB/NJOP, Hak Tanggungan).',
          },
          redFlagsToMitigate: {
            type: 'array',
            items: { type: 'string' },
            description: '3–4 risiko hukum kritis yang harus dimitigasi sebelum signing.',
          },
        },
        required: [
          'headline',
          'tripleNetStructureNote',
          'buybackMechanismNote',
          'operationalProtectionClauses',
          'dueDiligenceChecklist',
          'redFlagsToMitigate',
        ],
      },
    },
  });

  return parseJsonResponse<Agent3Output>(interaction.output_text, 'Agent 3 (Legal & Risk)');
}

export async function runAgent4Orchestrator(
  params: SLBInputParams,
  calc: SLBCalculation,
  agent1: Agent1Output,
  agent2: Agent2Output,
  agent3: Agent3Output
): Promise<Agent4Output> {
  const ai = getAiClient();
  const facts = buildFactSheet(params, calc);

  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    store: false,
    generation_config: { thinking_level: 'medium' },
    system_instruction:
      'Anda adalah Agent 4: Deal Structuring Orchestrator & Investment Banker senior. Gabungkan output Agent 1, Agent 2, dan Agent 3 untuk memvalidasi ketercapaian target dana segar, mengevaluasi 3 skenario deal (A: Cash Maximization, B: Balanced + Buyback, C: Short-Term Bridge), dan menyusun draf Indicative Term Sheet profesional dalam format Markdown yang siap disalin ke direksi atau investor. Gunakan angka persis dari lembar fakta.',
    input: `Synthesize seluruh hasil agen menjadi rekomendasi eksekutif dan Indicative Term Sheet lengkap.\n\n=== LEMBAR FAKTA DETERMINISTIK ===\n${facts}\n\n=== AGENT 1 (VALUATION) ===\n${JSON.stringify(agent1)}\n\n=== AGENT 2 (TAX & PSAK 73) ===\n${JSON.stringify(agent2)}\n\n=== AGENT 3 (LEGAL & RISK) ===\n${JSON.stringify(agent3)}`,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          executiveSummary: {
            type: 'string',
            description: 'Ringkasan eksekutif 2–3 kalimat untuk pemilik pabrik / CFO.',
          },
          recommendedScenarioId: {
            type: 'string',
            enum: ['A', 'B', 'C'],
            description: 'ID skenario yang paling direkomendasikan.',
          },
          targetCashInValidation: {
            type: 'string',
            description: 'Validasi tegas apakah target dana segar tercapai atau terdapat defisit beserta strategi penutupannya.',
          },
          scenarioNarratives: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', enum: ['A', 'B', 'C'] },
                bestFor: { type: 'string' },
                tradeOff: { type: 'string' },
                aiRecommendation: { type: 'string' },
              },
              required: ['id', 'bestFor', 'tradeOff', 'aiRecommendation'],
            },
            description: 'Narasi tajam untuk tepat 3 skenario: A, B, dan C.',
          },
          indicativeTermSheetMarkdown: {
            type: 'string',
            description: 'Draf lengkap Indicative Term Sheet dalam Bahasa Indonesia format Markdown rapi dengan heading, daftar poin, dan tabel ringkas struktur komersial, pajak, PSAK 73, NNN, buyback, serta conditions precedent.',
          },
          nextSteps: {
            type: 'array',
            items: { type: 'string' },
            description: '3–4 langkah eksekusi konkret menuju closing (minggu 1–12).',
          },
        },
        required: [
          'executiveSummary',
          'recommendedScenarioId',
          'targetCashInValidation',
          'scenarioNarratives',
          'indicativeTermSheetMarkdown',
          'nextSteps',
        ],
      },
    },
  });

  return parseJsonResponse<Agent4Output>(
    interaction.output_text,
    'Agent 4 (Deal Orchestrator)'
  );
}

// --- Chatbox Deal Advisor with Function Calling ---

const UPDATE_SLB_TOOL = {
  type: 'function' as const,
  name: 'update_slb_parameters',
  description:
    'Perbarui parameter simulasi Sale and Leaseback (SLB) di panel input kiri pengguna dan jalankan ulang perhitungan serta analisis multi-agen bila pengguna meminta perubahan angka, lokasi, tenor, buyback, cap rate, atau status PKP/Non-PKP.',
  parameters: {
    type: 'object',
    properties: {
      facilityName: {
        type: 'string',
        description: 'Nama pabrik atau aset industri.',
      },
      locationType: {
        type: 'string',
        enum: ['tier1', 'tier2', 'non_estate'],
        description:
          'tier1 = Kawasan Industri Cikarang/Karawang, tier2 = Kawasan Industri Kendal/KITB/SIER, non_estate = Non-Kawasan Industri.',
      },
      landArea: {
        type: 'number',
        description: 'Luas tanah dalam m².',
      },
      buildingArea: {
        type: 'number',
        description: 'Luas bangunan dalam m².',
      },
      marketValue: {
        type: 'number',
        description: 'Estimasi harga pasar aset dalam Rupiah penuh (contoh: 45000000000 untuk Rp 45 Miliar).',
      },
      targetCashIn: {
        type: 'number',
        description: 'Target dana segar bersih (Net Cash-In) dalam Rupiah penuh.',
      },
      ebitda: {
        type: 'number',
        description: 'EBITDA / laba operasional tahunan pabrik dalam Rupiah penuh.',
      },
      leaseTenor: {
        type: 'number',
        description: 'Tenor sewa dalam tahun (rentang 5 hingga 15).',
      },
      buybackEnabled: {
        type: 'boolean',
        description: 'Apakah opsi buyback diaktifkan (true = Ya, false = Tidak).',
      },
      buybackYear: {
        type: 'number',
        description: 'Target tahun eksekusi opsi buyback (harus <= leaseTenor).',
      },
      sellerStatus: {
        type: 'string',
        enum: ['PKP', 'Non-PKP'],
        description: 'Status perpajakan penjual.',
      },
      capRatePercent: {
        type: 'number',
        description:
          'Cap Rate kustom dalam persen (contoh: 7.5 berarti 7,5%, rentang aman 5 hingga 14). Isi null/0 untuk kembali ke standar lokasi.',
      },
      rerunAnalysis: {
        type: 'boolean',
        description:
          'True untuk otomatis menjalankan ulang 4 agen AI setelah parameter diperbarui.',
      },
    },
  },
};

function applyParameterPatch(
  current: SLBInputParams,
  args: Record<string, unknown>
): { next: SLBInputParams; changes: AppliedParamChange[] } {
  const next: SLBInputParams = { ...current };
  const changes: AppliedParamChange[] = [];

  if (typeof args.facilityName === 'string' && args.facilityName.trim() && args.facilityName !== current.facilityName) {
    changes.push({
      field: 'facilityName',
      label: 'Nama Fasilitas',
      from: current.facilityName,
      to: args.facilityName.trim(),
    });
    next.facilityName = args.facilityName.trim().slice(0, 120);
  }

  if (
    typeof args.locationType === 'string' &&
    ['tier1', 'tier2', 'non_estate'].includes(args.locationType) &&
    args.locationType !== current.locationType
  ) {
    const lt = args.locationType as LocationType;
    changes.push({
      field: 'locationType',
      label: 'Lokasi',
      from: LOCATION_OPTIONS[current.locationType].shortLabel,
      to: LOCATION_OPTIONS[lt].shortLabel,
    });
    next.locationType = lt;
    if (args.capRatePercent === undefined) {
      next.customCapRate = null;
    }
  }

  if (typeof args.landArea === 'number' && Number.isFinite(args.landArea) && args.landArea >= 100) {
    const val = Math.round(args.landArea);
    if (val !== current.landArea) {
      changes.push({
        field: 'landArea',
        label: 'Luas Tanah',
        from: `${current.landArea.toLocaleString('id-ID')} m²`,
        to: `${val.toLocaleString('id-ID')} m²`,
      });
      next.landArea = val;
    }
  }

  if (typeof args.buildingArea === 'number' && Number.isFinite(args.buildingArea) && args.buildingArea >= 50) {
    const val = Math.round(args.buildingArea);
    if (val !== current.buildingArea) {
      changes.push({
        field: 'buildingArea',
        label: 'Luas Bangunan',
        from: `${current.buildingArea.toLocaleString('id-ID')} m²`,
        to: `${val.toLocaleString('id-ID')} m²`,
      });
      next.buildingArea = val;
    }
  }

  if (typeof args.marketValue === 'number' && Number.isFinite(args.marketValue) && args.marketValue >= 1_000_000_000) {
    const val = Math.round(args.marketValue);
    if (val !== current.marketValue) {
      changes.push({
        field: 'marketValue',
        label: 'Harga Pasar',
        from: formatIDR(current.marketValue),
        to: formatIDR(val),
      });
      next.marketValue = val;
    }
  }

  if (typeof args.targetCashIn === 'number' && Number.isFinite(args.targetCashIn) && args.targetCashIn >= 500_000_000) {
    const val = Math.round(args.targetCashIn);
    if (val !== current.targetCashIn) {
      changes.push({
        field: 'targetCashIn',
        label: 'Target Dana Segar',
        from: formatIDR(current.targetCashIn),
        to: formatIDR(val),
      });
      next.targetCashIn = val;
    }
  }

  if (typeof args.ebitda === 'number' && Number.isFinite(args.ebitda) && args.ebitda >= 500_000_000) {
    const val = Math.round(args.ebitda);
    if (val !== current.ebitda) {
      changes.push({
        field: 'ebitda',
        label: 'EBITDA Tahunan',
        from: formatIDR(current.ebitda),
        to: formatIDR(val),
      });
      next.ebitda = val;
    }
  }

  if (typeof args.leaseTenor === 'number' && Number.isFinite(args.leaseTenor)) {
    const val = Math.min(15, Math.max(5, Math.round(args.leaseTenor)));
    if (val !== current.leaseTenor) {
      changes.push({
        field: 'leaseTenor',
        label: 'Tenor Sewa',
        from: `${current.leaseTenor} tahun`,
        to: `${val} tahun`,
      });
      next.leaseTenor = val;
      if (next.buybackYear > val) {
        next.buybackYear = val;
      }
    }
  }

  if (typeof args.buybackEnabled === 'boolean' && args.buybackEnabled !== current.buybackEnabled) {
    changes.push({
      field: 'buybackEnabled',
      label: 'Opsi Buyback',
      from: current.buybackEnabled ? 'Ya' : 'Tidak',
      to: args.buybackEnabled ? 'Ya' : 'Tidak',
    });
    next.buybackEnabled = args.buybackEnabled;
  }

  if (typeof args.buybackYear === 'number' && Number.isFinite(args.buybackYear)) {
    const val = Math.min(next.leaseTenor, Math.max(3, Math.round(args.buybackYear)));
    if (val !== current.buybackYear) {
      changes.push({
        field: 'buybackYear',
        label: 'Tahun Buyback',
        from: `Tahun ke-${current.buybackYear}`,
        to: `Tahun ke-${val}`,
      });
      next.buybackYear = val;
    }
  }

  if (
    typeof args.sellerStatus === 'string' &&
    (args.sellerStatus === 'PKP' || args.sellerStatus === 'Non-PKP') &&
    args.sellerStatus !== current.sellerStatus
  ) {
    const ss = args.sellerStatus as SellerStatus;
    changes.push({
      field: 'sellerStatus',
      label: 'Status Penjual',
      from: current.sellerStatus,
      to: ss,
    });
    next.sellerStatus = ss;
  }

  if (args.capRatePercent === 0 || args.capRatePercent === null) {
    if (current.customCapRate !== null && current.customCapRate !== undefined) {
      const defRate = LOCATION_OPTIONS[next.locationType].defaultCapRate;
      changes.push({
        field: 'customCapRate',
        label: 'Cap Rate',
        from: formatPct(current.customCapRate, 2),
        to: `${formatPct(defRate, 2)} (Standar)`,
      });
      next.customCapRate = null;
    }
  } else if (typeof args.capRatePercent === 'number' && Number.isFinite(args.capRatePercent)) {
    const clampedPct = Math.min(14, Math.max(5, args.capRatePercent));
    const decimal = Number((clampedPct / 100).toFixed(4));
    const oldRate = current.customCapRate ?? LOCATION_OPTIONS[current.locationType].defaultCapRate;
    if (Math.abs(decimal - oldRate) > 0.0001) {
      changes.push({
        field: 'customCapRate',
        label: 'Cap Rate',
        from: formatPct(oldRate, 2),
        to: formatPct(decimal, 2),
      });
      next.customCapRate = decimal;
    }
  }

  return { next, changes };
}

export interface ChatTurnInput {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatAdvisorResult {
  reply: string;
  updatedParams?: SLBInputParams;
  updatedCalc?: SLBCalculation;
  appliedChanges: AppliedParamChange[];
  rerunAnalysis: boolean;
}

export async function runDealAdvisorChat(
  messages: ChatTurnInput[],
  params: SLBInputParams,
  analysis: FullAnalysisState
): Promise<ChatAdvisorResult> {
  const ai = getAiClient();
  const facts = buildFactSheet(params, analysis.calc);

  const agentSummary = [
    analysis.agent1 ? `AGENT 1 (Valuasi): ${JSON.stringify(analysis.agent1)}` : 'AGENT 1: Belum dijalankan',
    analysis.agent2 ? `AGENT 2 (Pajak & PSAK 73): ${JSON.stringify(analysis.agent2)}` : 'AGENT 2: Belum dijalankan',
    analysis.agent3 ? `AGENT 3 (Legal & Risk): ${JSON.stringify(analysis.agent3)}` : 'AGENT 3: Belum dijalankan',
    analysis.agent4 ? `AGENT 4 (Deal Orchestrator): Executive Summary = ${analysis.agent4.executiveSummary} | Rekomendasi = Skenario ${analysis.agent4.recommendedScenarioId} | Validasi = ${analysis.agent4.targetCashInValidation}` : 'AGENT 4: Belum dijalankan',
  ].join('\n');

  const systemInstruction = `Anda adalah **AI Deal Advisor** spesialis transaksi Sale and Leaseback (SLB) pabrik dan gudang industri di Indonesia pada platform Nusantara SLB Planner.
Anda memiliki akses penuh ke seluruh parameter input pabrik pengguna DAN seluruh hasil output JSON dari 4 agen AI.

Aturan perilaku:
1. Jawab selalu dalam Bahasa Indonesia yang tajam, terstruktur (gunakan heading/poin ringkas/tabel markdown bila membantu), dan profesional layaknya Vice President Corporate Finance / Real Estate Advisory.
2. Gunakan angka Rupiah dan persentase PERSIS dari konteks transaksi saat ini. Jangan menebak angka berbeda tanpa menyebutkan perubahannya.
3. Jika pengguna meminta **mengubah parameter** (misal: "ubah tenor jadi 12 tahun", "turunkan cap rate jadi 7,5% dan hitung ulang", "coba jika Non-PKP", "naikkan harga pasar jadi 50 miliar", "matikan opsi buyback"), WAJIB panggil tool \`update_slb_parameters\`.
4. Jika pengguna hanya bertanya analitis ("apa dampak pajak jika Non-PKP?", "bagaimana jika Cap Rate turun 7,5%?" tanpa meminta mengubah input), jawab dengan perbandingan angka akurat. Namun jika mereka mengatakan "coba ubah...", "simulasikan di aplikasi...", "ganti ke...", atau "hitung ulang", panggil tool \`update_slb_parameters\`.
5. Saat diminta draf email penawaran ke investor REIT atau Term Sheet lengkap, buat draf siap pakai dengan angka transaksi aktual.

=== DATA TRANSAKSI SAAT INI ===
${facts}

=== OUTPUT KEEMPAT AGEN ===
${agentSummary}`;

  const recentHistory = messages.slice(-10);
  const formattedTranscript = recentHistory
    .map((m) => `${m.role === 'user' ? 'PENGGUNA' : 'AI DEAL ADVISOR'}: ${m.content}`)
    .join('\n\n');

  const promptText =
    recentHistory.length === 1
      ? recentHistory[0].content
      : `Riwayat percakapan terakhir:\n${formattedTranscript}\n\nTanggapi pesan PENGGUNA terakhir dengan tetap mengacu pada konteks data transaksi terbaru di atas.`;

  const turn1 = await ai.interactions.create({
    model: MODEL_NAME,
    store: false,
    generation_config: { thinking_level: 'medium' },
    system_instruction: systemInstruction,
    input: promptText,
    tools: [UPDATE_SLB_TOOL],
  });

  const functionCalls = (turn1.steps ?? []).filter(
    (step): step is Extract<typeof step, { type: 'function_call' }> =>
      step.type === 'function_call'
  );

  if (functionCalls.length === 0) {
    return {
      reply:
        turn1.output_text?.trim() ||
        'Maaf, saya belum dapat merumuskan respons. Silakan ulangi pertanyaan Anda dengan lebih spesifik.',
      appliedChanges: [],
      rerunAnalysis: false,
    };
  }

  let updatedParams = params;
  let allChanges: AppliedParamChange[] = [];
  let shouldRerun = false;

  const resultSteps = functionCalls.map((call) => {
    if (call.name === 'update_slb_parameters') {
      const rawArgs = (call.arguments ?? {}) as Record<string, unknown>;
      const { next, changes } = applyParameterPatch(updatedParams, rawArgs);
      updatedParams = next;
      allChanges = [...allChanges, ...changes];
      if (rawArgs.rerunAnalysis !== false && changes.length > 0) {
        shouldRerun = true;
      }
      const recomputed = calculateSLB(updatedParams);
      return {
        type: 'function_result' as const,
        call_id: call.id,
        name: call.name,
        result: JSON.stringify({
          status: 'updated',
          appliedChanges: changes,
          rerunAnalysis: shouldRerun,
          newKeyMetrics: {
            recommendedSalePrice: formatIDR(recomputed.recommendedSalePrice),
            netCashInSeller: formatIDR(recomputed.tax.netCashInSeller),
            targetCashInGap: formatIDR(recomputed.tax.targetCashInGap),
            appliedCapRate: formatPct(recomputed.appliedCapRate, 2),
            year1AnnualRent: formatIDR(recomputed.year1AnnualRent),
            year1MonthlyRent: formatIDR(recomputed.year1MonthlyRent),
            rentToEbitdaRatio: formatPct(recomputed.year1RentToEbitdaRatio, 1),
            peakRentToEbitdaRatio: formatPct(recomputed.peakRentToEbitdaRatioWithinTenor, 1),
            cashflowStatus: recomputed.cashflowStatus,
            psak73LeaseLiability: formatIDR(recomputed.tax.psak73LeaseLiabilityPv),
            totalTaxShieldOverTenor: formatIDR(recomputed.tax.totalTaxShieldOverTenor),
            pphFinalAmount: formatIDR(recomputed.tax.pphFinalAmount),
            ppnAmount: formatIDR(recomputed.tax.ppnAmount),
          },
        }),
      };
    }

    return {
      type: 'function_result' as const,
      call_id: call.id,
      name: call.name,
      result: JSON.stringify({ error: `Tool tidak dikenal: ${call.name}` }),
    };
  });

  const turn2 = await ai.interactions.create({
    model: MODEL_NAME,
    store: false,
    generation_config: { thinking_level: 'low' },
    system_instruction: systemInstruction,
    input: [
      { type: 'user_input', content: [{ type: 'text', text: promptText }] },
      ...(turn1.steps ?? []),
      ...resultSteps,
    ],
    tools: [UPDATE_SLB_TOOL],
  });

  const updatedCalc = allChanges.length > 0 ? calculateSLB(updatedParams) : undefined;

  return {
    reply:
      turn2.output_text?.trim() ||
      `Parameter telah diperbarui (${allChanges.map((c) => `${c.label}: ${c.to}`).join(', ')}). Analisis multi-agent sedang dijalankan ulang.`,
    updatedParams: allChanges.length > 0 ? updatedParams : undefined,
    updatedCalc,
    appliedChanges: allChanges,
    rerunAnalysis: shouldRerun,
  };
}
