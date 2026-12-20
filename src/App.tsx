import { useCallback, useMemo, useRef, useState } from 'react';
import {
  Play,
  Loader2,
  SlidersHorizontal,
  MessageSquare,
  AlertTriangle,
  X,
  PanelRightOpen,
} from 'lucide-react';
import {
  calculateSLB,
  DEFAULT_SLB_PARAMS,
  formatIDR,
  formatIDRCompact,
  formatPct,
  LOCATION_OPTIONS,
} from './lib/slbCalculator.ts';
import type {
  Agent1Output,
  Agent2Output,
  Agent3Output,
  Agent4Output,
  AgentKey,
  AgentRunStatus,
  ChatMessage,
  FullAnalysisState,
  ScenarioMetrics,
  SLBInputParams,
} from './types/slb.ts';
import { InputSidebar } from './components/InputSidebar.tsx';
import { AgentPipelineBar } from './components/AgentPipelineBar.tsx';
import { CashflowChart } from './components/CashflowChart.tsx';
import { ScenarioComparison } from './components/ScenarioComparison.tsx';
import { AgentDetailsTabs, type DetailTabKey } from './components/AgentDetailsTabs.tsx';
import { DealAdvisorChat } from './components/DealAdvisorChat.tsx';

type PipelineStatusMap = Record<AgentKey, { status: AgentRunStatus; summary: string }>;

const INITIAL_PIPELINE: PipelineStatusMap = {
  agent1: { status: 'idle', summary: '' },
  agent2: { status: 'idle', summary: '' },
  agent3: { status: 'idle', summary: '' },
  agent4: { status: 'idle', summary: '' },
};

function currentTimeLabel(): string {
  return new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
}

function createInitialWelcomeMessage(): ChatMessage {
  const calc = calculateSLB(DEFAULT_SLB_PARAMS);
  return {
    id: 'welcome-1',
    role: 'assistant',
    timestamp: currentTimeLabel(),
    content: `Selamat datang di **AI Deal Advisor**. Saya terhubung langsung dengan parameter **${DEFAULT_SLB_PARAMS.facilityName}** (${formatIDRCompact(calc.recommendedSalePrice)}, Tenor **${DEFAULT_SLB_PARAMS.leaseTenor} tahun**, **${DEFAULT_SLB_PARAMS.sellerStatus}**).

Ringkasan awal deterministik menunjukkan:
- **Net Cash-In bersih:** ${formatIDRCompact(calc.tax.netCashInSeller)} (setelah PPh Final 2,5% & biaya closing 0,5%)
- **Sewa Tahun ke-1:** ${formatIDRCompact(calc.year1AnnualRent)}/thn pada Cap Rate **${formatPct(calc.appliedCapRate, 2)}**
- **Rent-to-EBITDA:** **${formatPct(calc.year1RentToEbitdaRatio, 1)}** (**${calc.cashflowStatus}**)

Klik **Jalankan Analisis Multi-Agent** di panel kiri untuk mengorkestrasi 4 agen spesialis, atau minta saya langsung mengubah asumsi (misal: *"Ubah tenor sewa jadi 12 tahun dan hitung ulang"*).`,
  };
}

export default function App() {
  const [params, setParams] = useState<SLBInputParams>(DEFAULT_SLB_PARAMS);
  const [agentOutputs, setAgentOutputs] = useState<{
    agent1: Agent1Output | null;
    agent2: Agent2Output | null;
    agent3: Agent3Output | null;
    agent4: Agent4Output | null;
    updatedAt: string | null;
  }>({
    agent1: null,
    agent2: null,
    agent3: null,
    agent4: null,
    updatedAt: null,
  });

  const [pipeline, setPipeline] = useState<PipelineStatusMap>(INITIAL_PIPELINE);
  const [isPipelineRunning, setIsPipelineRunning] = useState(false);
  const [pipelineError, setPipelineError] = useState<string | null>(null);
  const [activePhaseLabel, setActivePhaseLabel] = useState<string>('');
  const [selectedScenarioId, setSelectedScenarioId] = useState<'A' | 'B' | 'C'>('B');
  const [activeTab, setActiveTab] = useState<DetailTabKey>('valuation');

  // Responsive layout states
  const [chatOpenDesktop, setChatOpenDesktop] = useState(true);
  const [mobileInputsOpen, setMobileInputsOpen] = useState(false);

  // Chat states
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    createInitialWelcomeMessage(),
  ]);
  const [isChatSending, setIsChatSending] = useState(false);

  const abortRef = useRef<AbortController | null>(null);

  // Deterministic math recalculates instantaneously on every input tweak
  const calc = useMemo(() => calculateSLB(params), [params]);

  const fullAnalysis: FullAnalysisState = useMemo(
    () => ({
      calc,
      agent1: agentOutputs.agent1,
      agent2: agentOutputs.agent2,
      agent3: agentOutputs.agent3,
      agent4: agentOutputs.agent4,
      updatedAt: agentOutputs.updatedAt,
    }),
    [calc, agentOutputs]
  );

  const runMultiAgentAnalysis = useCallback(async (overrideParams?: SLBInputParams) => {
    const targetParams = overrideParams ?? params;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setPipelineError(null);
    setIsPipelineRunning(true);
    setMobileInputsOpen(false);
    setActivePhaseLabel('Tahap 1/3 · Valuation & Cashflow');
    setPipeline({
      agent1: { status: 'running', summary: 'Menyiapkan valuasi & proyeksi...' },
      agent2: { status: 'idle', summary: '' },
      agent3: { status: 'idle', summary: '' },
      agent4: { status: 'idle', summary: '' },
    });

    try {
      const response = await fetch('/api/slb/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ params: targetParams }),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const errBody = await response.json().catch(() => ({}));
        throw new Error(errBody?.error || `Gagal memulai analisis (HTTP ${response.status}).`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const chunks = buffer.split('\n\n');
        buffer = chunks.pop() ?? '';

        for (const chunk of chunks) {
          const lines = chunk.split('\n');
          let eventType = 'message';
          let dataLine = '';

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventType = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLine += line.slice(5).trim();
            }
          }

          if (!dataLine) continue;
          const payload = JSON.parse(dataLine);

          if (eventType === 'agent_status') {
            const agentKey = payload.agent as AgentKey;
            const status = payload.status as AgentRunStatus;

            if (status === 'running') {
              if (agentKey === 'agent2' || agentKey === 'agent3') {
                setActivePhaseLabel('Tahap 2/3 · Paralel Pajak & Legal');
              } else if (agentKey === 'agent4') {
                setActivePhaseLabel('Tahap 3/3 · Deal Orchestrator');
              }
              setPipeline((prev) => ({
                ...prev,
                [agentKey]: { status: 'running', summary: payload.note || 'Menganalisis...' },
              }));
            } else if (status === 'done') {
              let summary = 'Analisis selesai.';
              if (agentKey === 'agent1' && payload.output) {
                const out = payload.output as Agent1Output;
                summary = out.headline;
                setAgentOutputs((prev) => ({ ...prev, agent1: out }));
              } else if (agentKey === 'agent2' && payload.output) {
                const out = payload.output as Agent2Output;
                summary = out.headline;
                setAgentOutputs((prev) => ({ ...prev, agent2: out }));
              } else if (agentKey === 'agent3' && payload.output) {
                const out = payload.output as Agent3Output;
                summary = out.headline;
                setAgentOutputs((prev) => ({ ...prev, agent3: out }));
              } else if (agentKey === 'agent4' && payload.output) {
                const out = payload.output as Agent4Output;
                summary = `Rekomendasi: Skenario ${out.recommendedScenarioId}`;
                setSelectedScenarioId(out.recommendedScenarioId);
                setAgentOutputs((prev) => ({ ...prev, agent4: out }));
              }
              setPipeline((prev) => ({
                ...prev,
                [agentKey]: { status: 'done', summary },
              }));
            }
          } else if (eventType === 'complete') {
            setActivePhaseLabel('Seluruh 4 agen selesai');
            setAgentOutputs({
              agent1: payload.agent1,
              agent2: payload.agent2,
              agent3: payload.agent3,
              agent4: payload.agent4,
              updatedAt: payload.updatedAt,
            });
          } else if (eventType === 'pipeline_error') {
            throw new Error(payload.error || 'Terjadi kesalahan saat eksekusi agen.');
          }
        }
      }
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      const msg = err instanceof Error ? err.message : 'Gagal menjalankan analisis multi-agent.';
      setPipelineError(msg);
      setActivePhaseLabel('Pipeline terhenti');
      setPipeline((prev) => {
        const next = { ...prev };
        (Object.keys(next) as AgentKey[]).forEach((key) => {
          if (next[key].status === 'running') {
            next[key] = { status: 'error', summary: 'Gagal diproses' };
          }
        });
        return next;
      });
    } finally {
      setIsPipelineRunning(false);
    }
  }, [params]);

  const handleReset = () => {
    abortRef.current?.abort();
    setParams(DEFAULT_SLB_PARAMS);
    setAgentOutputs({
      agent1: null,
      agent2: null,
      agent3: null,
      agent4: null,
      updatedAt: null,
    });
    setPipeline(INITIAL_PIPELINE);
    setPipelineError(null);
    setActivePhaseLabel('');
    setSelectedScenarioId('B');
    setMessages([createInitialWelcomeMessage()]);
  };

  const handleApplyScenario = (scenario: ScenarioMetrics) => {
    const nextParams: SLBInputParams = {
      ...params,
      marketValue: Math.round(scenario.salePrice),
      customCapRate: Number(scenario.capRate.toFixed(4)),
      leaseTenor: scenario.tenor,
      buybackEnabled: scenario.buybackEnabled,
      buybackYear: scenario.buybackEnabled ? scenario.buybackYear : params.buybackYear,
    };
    setParams(nextParams);
    setSelectedScenarioId(scenario.id);
    setMessages((prev) => [
      ...prev,
      {
        id: `sc-${Date.now()}`,
        role: 'assistant',
        timestamp: currentTimeLabel(),
        content: `Skenario **${scenario.id} (${scenario.name})** telah diterapkan ke panel parameter kiri (**${formatIDRCompact(scenario.salePrice)}**, Cap Rate **${formatPct(scenario.capRate, 2)}**, Tenor **${scenario.tenor} thn**). Menjalankan ulang analisis multi-agent untuk menyelaraskan laporan pajak, legal, dan term sheet.`,
      },
    ]);
    void runMultiAgentAnalysis(nextParams);
  };

  const handleSendChat = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: currentTimeLabel(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsChatSending(true);

    try {
      const response = await fetch('/api/slb/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: nextHistory.map((m) => ({ role: m.role, content: m.content })),
          params,
          analysis: {
            agent1: agentOutputs.agent1,
            agent2: agentOutputs.agent2,
            agent3: agentOutputs.agent3,
            agent4: agentOutputs.agent4,
            updatedAt: agentOutputs.updatedAt,
          },
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'Gagal menghubungi AI Deal Advisor.');
      }

      const appliedChanges = Array.isArray(data.appliedChanges) ? data.appliedChanges : [];
      const shouldRerun = Boolean(data.rerunAnalysis && data.updatedParams);

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: 'assistant',
        content: data.reply || 'Tidak ada respons.',
        timestamp: currentTimeLabel(),
        appliedChanges: appliedChanges.length > 0 ? appliedChanges : undefined,
        triggeredRerun: shouldRerun,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (data.updatedParams) {
        setParams(data.updatedParams);
      }
      if (shouldRerun && data.updatedParams) {
        void runMultiAgentAnalysis(data.updatedParams);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Terjadi kendala pada AI Deal Advisor.';
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          content: msg,
          timestamp: currentTimeLabel(),
          isError: true,
        },
      ]);
    } finally {
      setIsChatSending(false);
    }
  };

  const scrollToSection = (id: string, tab?: DetailTabKey) => {
    if (tab) setActiveTab(tab);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const locMeta = LOCATION_OPTIONS[params.locationType] ?? LOCATION_OPTIONS.tier2;
  const cashflowStatusStyle =
    calc.cashflowStatus === 'AMAN'
      ? 'text-emerald-700'
      : calc.cashflowStatus === 'WASPADA'
      ? 'text-amber-700'
      : 'text-red-700';

  return (
    <div className="h-screen flex flex-col bg-[#F4F6F9] text-slate-900 overflow-hidden">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="h-14 px-5 bg-[#0F172A] text-white border-b border-slate-800 flex items-center justify-between gap-8 shrink-0 no-print">
        <a
          href="#ringkasan"
          className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          Nusantara SLB
        </a>

        <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-slate-300">
          <button
            type="button"
            onClick={() => scrollToSection('ringkasan')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Ringkasan
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('proyeksi')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Proyeksi
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('skenario')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Skenario
          </button>
          <button
            type="button"
            onClick={() => scrollToSection('termsheet', 'termsheet')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Term Sheet
          </button>
          <button
            type="button"
            onClick={() => {
              if (window.innerWidth >= 1024) {
                setChatOpenDesktop(true);
              } else {
                scrollToSection('chat-ai-inline');
              }
            }}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Chat AI
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => runMultiAgentAnalysis()}
            disabled={isPipelineRunning}
            className="px-3.5 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:bg-emerald-800 text-white rounded-md inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPipelineRunning ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Berjalan...
              </>
            ) : (
              <>
                <Play className="w-3 h-3 fill-current" />
                Jalankan Analisis
              </>
            )}
          </button>
        </div>
      </header>

      {/* Mobile Secondary Toolbar */}
      <div className="flex lg:hidden items-center justify-between gap-2 px-4 py-2 bg-white border-b border-slate-200 shrink-0 no-print">
        <button
          type="button"
          onClick={() => setMobileInputsOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-100 text-slate-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          Parameter Pabrik
        </button>
        <button
          type="button"
          onClick={() => scrollToSection('chat-ai-inline')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0F172A] text-white rounded-md whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
          Ke Chat AI
        </button>
      </div>

      {/* Main 3-Column Split Workspace */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        {/* Column 1: Left Parameter Sidebar (Desktop Fixed) */}
        <div className="hidden lg:block w-[252px] xl:w-[290px] shrink-0 h-full no-print">
          <InputSidebar
            params={params}
            onChange={setParams}
            onRunAnalysis={() => runMultiAgentAnalysis()}
            onReset={handleReset}
            isRunning={isPipelineRunning}
          />
        </div>

        {/* Mobile Input Drawer */}
        {mobileInputsOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="absolute inset-0 bg-slate-900/50"
              onClick={() => setMobileInputsOpen(false)}
            />
            <div className="relative w-[300px] max-w-[85vw] h-full bg-white shadow-xl flex flex-col">
              <button
                type="button"
                onClick={() => setMobileInputsOpen(false)}
                aria-label="Tutup parameter"
                className="absolute top-3 right-3 z-10 p-1 rounded text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <InputSidebar
                params={params}
                onChange={setParams}
                onRunAnalysis={() => runMultiAgentAnalysis()}
                onReset={handleReset}
                isRunning={isPipelineRunning}
              />
            </div>
          </div>
        )}

        {/* Column 2: Center Dashboard Results & Visualizations */}
        <main
          id="ringkasan"
          className="flex-1 min-w-0 h-full overflow-y-auto panel-scroll px-4 lg:px-6 py-5 space-y-5"
        >
          {/* Asset Context Heading */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-1">
            <div className="min-w-0">
              <h1 className="text-lg font-bold text-slate-900 tracking-tight truncate">
                {params.facilityName || 'Analisis Sale & Leaseback Pabrik'}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span>{locMeta.shortLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  LT {params.landArea.toLocaleString('id-ID')} m² / LB {params.buildingArea.toLocaleString('id-ID')} m²
                </span>
                <span aria-hidden="true">·</span>
                <span>Tenor {params.leaseTenor} Thn</span>
                <span aria-hidden="true">·</span>
                <span>{params.buybackEnabled ? `Buyback Thn ${calc.buyback.targetYear}` : 'Tanpa Buyback'}</span>
                <span aria-hidden="true">·</span>
                <span>{params.sellerStatus}</span>
              </p>
            </div>

            {!chatOpenDesktop && (
              <button
                type="button"
                onClick={() => setChatOpenDesktop(true)}
                className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white border border-slate-200 hover:border-emerald-500 text-slate-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <PanelRightOpen className="w-3.5 h-3.5 text-emerald-600" />
                Buka AI Deal Advisor
              </button>
            )}
          </div>

          {/* Error Banner if upstream API fails */}
          {pipelineError && (
            <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2.5 text-xs text-red-900">
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <div className="font-semibold">Analisis Multi-Agent Terkendala</div>
                <p className="mt-0.5 text-red-800">{pipelineError}</p>
              </div>
              <button
                type="button"
                onClick={() => setPipelineError(null)}
                className="text-red-500 hover:text-red-800 cursor-pointer"
                aria-label="Tutup pesan error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Live 4-Agent Pipeline Cards */}
          <AgentPipelineBar
            statuses={pipeline}
            activePhaseLabel={activePhaseLabel}
          />

          {/* Primary KPI Row (5 metrics) */}
          <section
            aria-label="Indikator Utama"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5 gap-3"
          >
            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Harga Jual Rekomendasi
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatIDRCompact(calc.recommendedSalePrice)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1 truncate">
                {formatIDR(calc.pricePerSqmLand)}/m² tanah
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Net Cash-In Setelah Pajak
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-1">
                {formatIDRCompact(calc.tax.netCashInSeller)}
              </div>
              <div
                className={`text-[11px] font-medium mt-1 truncate ${
                  calc.tax.targetCashInAchieved ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {calc.tax.targetCashInAchieved ? 'Target tercapai' : 'Di bawah target'}{' '}
                ({calc.tax.targetCashInGap >= 0 ? '+' : ''}
                {formatIDRCompact(calc.tax.targetCashInGap)})
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Sewa Tahun Pertama
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatIDRCompact(calc.year1AnnualRent)}
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1 truncate">
                {formatIDRCompact(calc.year1MonthlyRent)}/bln · +{calc.escalationRatePct}%/2 thn
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Cap Rate Investor
              </div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
                {formatPct(calc.appliedCapRate, 2)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 truncate">
                {calc.isCustomCapRate
                  ? 'Penyesuaian kustom'
                  : `Standar ${formatPct(calc.locationCapRateRange[0], 1)}–${formatPct(calc.locationCapRateRange[1], 1)}`}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5">
              <div className="text-[11px] font-medium text-slate-500">
                Rent-to-EBITDA (Thn 1)
              </div>
              <div className={`text-lg font-bold font-mono tabular-nums mt-1 ${cashflowStatusStyle}`}>
                {formatPct(calc.year1RentToEbitdaRatio, 1)}{' '}
                <span className="font-sans text-xs font-semibold">
                  {calc.cashflowStatus}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-1 truncate">
                Puncak {params.leaseTenor} thn: {formatPct(calc.peakRentToEbitdaRatioWithinTenor, 1)}
              </div>
            </div>
          </section>

          {/* Inline AI Deal Advisor Chatbox on Homepage for < 1024px viewports */}
          <div id="chat-ai-inline" className="lg:hidden h-[460px] no-print">
            <DealAdvisorChat
              variant="inline"
              messages={messages}
              params={params}
              calc={calc}
              isSending={isChatSending}
              isPipelineRunning={isPipelineRunning}
              onSendMessage={handleSendChat}
            />
          </div>

          {/* 1–15 Year Rent Projection Chart */}
          <CashflowChart
            projections={calc.projections}
            leaseTenor={params.leaseTenor}
            escalationRatePct={calc.escalationRatePct}
            escalationIntervalYears={calc.escalationIntervalYears}
            ebitda={params.ebitda}
          />

          {/* 3-Scenario Comparison Table */}
          <ScenarioComparison
            scenarios={calc.scenarios}
            narratives={agentOutputs.agent4?.scenarioNarratives}
            recommendedId={agentOutputs.agent4?.recommendedScenarioId}
            selectedId={selectedScenarioId}
            onSelect={setSelectedScenarioId}
            onApplyScenario={handleApplyScenario}
          />

          {/* Agent Detail Tabs (Valuasi, Pajak/PSAK 73, Legal/DD, Term Sheet) */}
          <AgentDetailsTabs
            params={params}
            analysis={fullAnalysis}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />

          <footer className="pt-2 pb-4 text-[11px] text-slate-400 flex flex-wrap items-center justify-between gap-2 no-print">
            <span>
              Nusantara SLB Planner · Simulasi indikatif finansial &amp; pajak properti industri Indonesia
            </span>
            <span>
              Bukan nasihat hukum/pajak final · Konsultasikan dengan KJPP &amp; konsultan pajak berlisensi
            </span>
          </footer>
        </main>

        {/* Column 3: Right AI Deal Advisor Chatbox (Always Visible on Desktop >= 1024px) */}
        {chatOpenDesktop && (
          <div className="hidden lg:block w-[320px] xl:w-[368px] shrink-0 h-full no-print">
            <DealAdvisorChat
              variant="sidebar"
              messages={messages}
              params={params}
              calc={calc}
              isSending={isChatSending}
              isPipelineRunning={isPipelineRunning}
              onSendMessage={handleSendChat}
              onCollapse={() => setChatOpenDesktop(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
