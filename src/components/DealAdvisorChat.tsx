import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  PanelRightClose,
  Loader2,
  RefreshCw,
  MessageSquare,
} from 'lucide-react';
import { formatIDRCompact, formatPct, LOCATION_OPTIONS } from '../lib/slbCalculator.ts';
import type { ChatMessage, SLBCalculation, SLBInputParams } from '../types/slb.ts';
import { SafeMarkdown } from './SafeMarkdown.tsx';

interface DealAdvisorChatProps {
  messages: ChatMessage[];
  params: SLBInputParams;
  calc: SLBCalculation;
  isSending: boolean;
  isPipelineRunning: boolean;
  onSendMessage: (text: string) => void;
  onCollapse?: () => void;
  variant?: 'sidebar' | 'inline';
}

const QUICK_PROMPTS = [
  'Simulasikan negosiasi Cap Rate jadi 7,5%',
  'Jelaskan dampak PSAK 73 ke neraca',
  'Apa dampak pajak jika status Non-PKP?',
  'Buatkan draf email penawaran ke REIT',
];

export function DealAdvisorChat({
  messages,
  params,
  calc,
  isSending,
  isPipelineRunning,
  onSendMessage,
  onCollapse,
  variant = 'sidebar',
}: DealAdvisorChatProps) {
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const loc = LOCATION_OPTIONS[params.locationType] ?? LOCATION_OPTIONS.tier2;

  useEffect(() => {
    if (messages.length <= 1 && !isSending) return;
    const el = scrollRef.current;
    if (el) {
      el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }
  }, [messages, isSending]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput('');
    onSendMessage(trimmed);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isInline = variant === 'inline';

  return (
    <aside
      aria-label="AI Deal Advisor Chatbox"
      className={`flex flex-col bg-white h-full ${
        isInline
          ? 'border border-slate-200 rounded-lg overflow-hidden shadow-xs'
          : 'border-l border-slate-200'
      }`}
    >
      {/* Header */}
      <div className="px-4 py-3.5 border-b border-slate-200 flex items-start justify-between gap-2 bg-[#0F172A] text-white">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <h2 className="text-sm font-semibold truncate">AI Deal Advisor</h2>
          </div>
          <p className="text-[11px] text-slate-300 mt-0.5 truncate">
            {loc.shortLabel} · {formatIDRCompact(calc.recommendedSalePrice)} · {params.leaseTenor} Thn · {params.sellerStatus}
          </p>
        </div>
        {!isInline && onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded transition-colors shrink-0 cursor-pointer"
            title="Tutup panel chat"
            aria-label="Tutup panel chat"
          >
            <PanelRightClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Live Context Strip */}
      <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2 text-[11px] text-slate-600">
        <span>
          Cap Rate <strong className="font-mono text-slate-900">{formatPct(calc.appliedCapRate, 2)}</strong>
          <span aria-hidden="true" className="mx-1.5 text-slate-300">·</span>
          Rent/EBITDA{' '}
          <strong
            className={`font-mono ${
              calc.cashflowStatus === 'AMAN'
                ? 'text-emerald-700'
                : calc.cashflowStatus === 'WASPADA'
                ? 'text-amber-700'
                : 'text-red-700'
            }`}
          >
            {formatPct(calc.year1RentToEbitdaRatio, 1)}
          </strong>
        </span>
        <span className="text-slate-400">Terhubung ke 4 agen</span>
      </div>

      {/* Messages Area */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto panel-scroll px-4 py-4 space-y-3.5"
      >
        {messages.map((msg) => {
          const isUser = msg.role === 'user';
          return (
            <div
              key={msg.id}
              className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] rounded-lg px-3 py-2.5 text-[13px] ${
                  isUser
                    ? 'bg-[#0F172A] text-white leading-relaxed'
                    : msg.isError
                    ? 'bg-red-50 border border-red-200 text-red-800'
                    : 'bg-slate-50 border border-slate-200 text-slate-800'
                }`}
              >
                {msg.appliedChanges && msg.appliedChanges.length > 0 && (
                  <div className="mb-2.5 p-2 bg-emerald-50 border border-emerald-200 rounded text-[11px] text-emerald-900 space-y-1">
                    <div className="flex items-center gap-1.5 font-semibold">
                      <RefreshCw
                        className={`w-3 h-3 text-emerald-700 ${
                          msg.triggeredRerun && isPipelineRunning ? 'animate-spin' : ''
                        }`}
                      />
                      Parameter Diperbarui Otomatis
                    </div>
                    <ul className="space-y-0.5 font-mono text-[10px]">
                      {msg.appliedChanges.map((ch, idx) => (
                        <li key={idx}>
                          {ch.label}: {ch.from} → <strong>{ch.to}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {isUser ? (
                  <p className="whitespace-pre-wrap">{msg.content}</p>
                ) : (
                  <SafeMarkdown content={msg.content} compact />
                )}
              </div>
              <span className="mt-1 text-[10px] text-slate-400 px-1">
                {isUser ? 'Anda' : 'Advisor'} · {msg.timestamp}
              </span>
            </div>
          );
        })}

        {isSending && (
          <div className="flex items-start">
            <div className="px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center gap-2 text-xs text-slate-600">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
              Menganalisis data transaksi &amp; skenario...
            </div>
          </div>
        )}
      </div>

      {/* Quick Prompt Chips */}
      <div className="px-3 pt-2.5 pb-2 border-t border-slate-100 bg-slate-50/50">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_PROMPTS.map((prompt) => (
            <button
              key={prompt}
              type="button"
              disabled={isSending}
              onClick={() => onSendMessage(prompt)}
              className="px-2.5 py-1 text-[11px] font-medium bg-white hover:bg-emerald-50 hover:text-emerald-800 hover:border-emerald-300 border border-slate-200 rounded text-slate-700 transition-colors disabled:opacity-50 text-left cursor-pointer"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Input Composer */}
      <form
        onSubmit={handleSubmit}
        className="p-3 border-t border-slate-200 bg-white flex items-end gap-2"
      >
        <textarea
          rows={2}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isSending}
          placeholder="Tanya pajak, negosiasi, atau ketik: ubah tenor jadi 12 tahun..."
          className="flex-1 resize-none px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 focus:border-emerald-600 focus:bg-white transition-colors"
        />
        <button
          type="submit"
          disabled={isSending || !input.trim()}
          aria-label="Kirim pesan"
          className="h-[38px] w-[38px] inline-flex items-center justify-center rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white transition-colors shrink-0 cursor-pointer"
        >
          {isSending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </aside>
  );
}
