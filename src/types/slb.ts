export type LocationType = 'tier1' | 'tier2' | 'non_estate';

export type SellerStatus = 'PKP' | 'Non-PKP';

export type CashflowStatus = 'AMAN' | 'WASPADA' | 'WARNING' | 'CRITICAL';

export type AgentKey = 'agent1' | 'agent2' | 'agent3' | 'agent4';

export type AgentRunStatus = 'idle' | 'running' | 'done' | 'error';

export interface SLBInputParams {
  facilityName: string;
  locationType: LocationType;
  landArea: number; // m²
  buildingArea: number; // m²
  marketValue: number; // IDR
  targetCashIn: number; // IDR
  ebitda: number; // IDR / year
  leaseTenor: number; // 5–15 years
  buybackEnabled: boolean;
  buybackYear: number; // 1..leaseTenor
  sellerStatus: SellerStatus;
  customCapRate?: number | null; // decimal e.g. 0.085 (8.5%)
}

export interface YearlyProjection {
  year: number;
  escalationFactor: number;
  grossAnnualRent: number;
  grossMonthlyRent: number;
  pph4Ayat2: number; // 10% withholding
  netRentToInvestor: number;
  taxShieldPphBadan: number; // 22% PPh Badan tax shield
  effectiveRentAfterTaxShield: number;
  ebitda: number;
  safeRentCeiling30: number;
  rentToEbitdaRatio: number; // decimal e.g. 0.289
  status: CashflowStatus;
  cumulativeRent: number;
  isWithinTenor: boolean;
}

export interface TaxAndPsakBreakdown {
  salePriceBasis: number;
  pphFinalRate: number; // 0.025
  pphFinalAmount: number;
  ppnRate: number; // 0.11 if PKP else 0
  ppnAmount: number;
  ppnInclusiveAdjustedPrice: number; // if price includes PPN
  estimatedClosingCostRate: number; // 0.005 (notaris/legal/appraisal)
  estimatedClosingCost: number;
  buyerBphtbEstimate: number; // 5% buyer-side reference
  netCashInSeller: number; // Exclude PPN scheme (standard institutional)
  netCashInIfPpnInclusive: number; // If quoted price includes 11% PPN
  targetCashInGap: number;
  targetCashInAchieved: boolean;
  year1Pph4Ayat2: number;
  totalPph4Ayat2OverTenor: number;
  year1TaxShield: number;
  totalTaxShieldOverTenor: number;
  psak73IbrRate: number; // 8.5% discount rate assumption
  psak73LeaseLiabilityPv: number;
  psak73RouAssetEstimate: number;
  psak73Year1Interest: number;
  psak73Year1Depreciation: number;
  psak73Year1TotalExpense: number;
  psak73EbitdaUpliftYear1: number;
}

export interface BuybackSummary {
  enabled: boolean;
  targetYear: number;
  indicativeBuybackPrice: number;
  estimatedBphtbOnBuyback: number;
  estimatedPphFinalOnBuyback: number;
  appreciationAssumptionAnnual: number;
}

export interface ScenarioMetrics {
  id: 'A' | 'B' | 'C';
  name: string;
  subtitle: string;
  salePrice: number;
  capRate: number;
  tenor: number;
  buybackEnabled: boolean;
  buybackYear: number;
  year1AnnualRent: number;
  year1MonthlyRent: number;
  netCashIn: number;
  targetGap: number;
  rentToEbitdaRatio: number;
  peakRentToEbitdaRatio: number;
  status: CashflowStatus;
  totalRentOverTenor: number;
  totalTaxShield: number;
  psak73Liability: number;
  investorYieldComment: string;
}

export interface CapRateSensitivityRow {
  capRate: number;
  annualRent: number;
  monthlyRent: number;
  rentToEbitdaRatio: number;
  status: CashflowStatus;
  maxSafePriceAt30Pct: number;
}

export interface SLBCalculation {
  locationLabel: string;
  locationCapRateRange: [number, number];
  defaultCapRate: number;
  appliedCapRate: number;
  isCustomCapRate: boolean;
  pricePerSqmLand: number;
  pricePerSqmBuilding: number;
  buildingCoverageRatio: number;
  recommendedSalePrice: number;
  maxSafeSalePrice30Pct: number;
  year1AnnualRent: number;
  year1MonthlyRent: number;
  year1RentPerSqmMonth: number;
  year1RentToEbitdaRatio: number;
  peakRentToEbitdaRatioWithinTenor: number;
  cashflowStatus: CashflowStatus;
  needsPriceAdjustment: boolean;
  totalRentOverTenor: number;
  escalationRatePct: number;
  escalationIntervalYears: number;
  tax: TaxAndPsakBreakdown;
  buyback: BuybackSummary;
  projections: YearlyProjection[];
  scenarios: ScenarioMetrics[];
  sensitivity: CapRateSensitivityRow[];
}

// Structured AI Agent Outputs
export interface Agent1Output {
  headline: string;
  capRateRationale: string;
  valuationAssessment: string;
  cashflowHealthNote: string;
  recommendedAdjustment: string;
  keyNegotiationLevers: string[];
}

export interface Agent2Output {
  headline: string;
  taxOptimizationSummary: string;
  pkpImpactNote: string;
  psak73BalanceSheetNote: string;
  pphBadanShieldAnalysis: string;
  taxRisksAndWarnings: string[];
}

export interface DueDiligenceItem {
  code: string;
  document: string;
  requirement: string;
  priority: 'WAJIB' | 'PENTING' | 'PENDUKUNG';
  verificationFocus: string;
}

export interface Agent3Output {
  headline: string;
  tripleNetStructureNote: string;
  buybackMechanismNote: string;
  operationalProtectionClauses: string[];
  dueDiligenceChecklist: DueDiligenceItem[];
  redFlagsToMitigate: string[];
}

export interface ScenarioNarrative {
  id: 'A' | 'B' | 'C';
  bestFor: string;
  tradeOff: string;
  aiRecommendation: string;
}

export interface Agent4Output {
  executiveSummary: string;
  recommendedScenarioId: 'A' | 'B' | 'C';
  targetCashInValidation: string;
  scenarioNarratives: ScenarioNarrative[];
  indicativeTermSheetMarkdown: string;
  nextSteps: string[];
}

export interface FullAnalysisState {
  calc: SLBCalculation;
  agent1: Agent1Output | null;
  agent2: Agent2Output | null;
  agent3: Agent3Output | null;
  agent4: Agent4Output | null;
  updatedAt: string | null;
}

export interface AppliedParamChange {
  field: string;
  label: string;
  from: string;
  to: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  appliedChanges?: AppliedParamChange[];
  triggeredRerun?: boolean;
  isError?: boolean;
}
