import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import { calculateSLB } from './src/lib/slbCalculator.ts';
import type { FullAnalysisState, SLBInputParams } from './src/types/slb.ts';
import {
  runAgent1Valuation,
  runAgent2TaxPsak,
  runAgent3LegalRisk,
  runAgent4Orchestrator,
  runDealAdvisorChat,
} from './server/geminiAgents.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const slbParamsSchema = z.object({
  facilityName: z.string().trim().min(1).max(160).default('Fasilitas Pabrik Industri'),
  locationType: z.enum(['tier1', 'tier2', 'non_estate']),
  landArea: z.number().finite().min(100).max(5_000_000),
  buildingArea: z.number().finite().min(50).max(5_000_000),
  marketValue: z.number().finite().min(1_000_000_000).max(50_000_000_000_000),
  targetCashIn: z.number().finite().min(500_000_000).max(50_000_000_000_000),
  ebitda: z.number().finite().min(500_000_000).max(50_000_000_000_000),
  leaseTenor: z.number().finite().min(5).max(15),
  buybackEnabled: z.boolean(),
  buybackYear: z.number().finite().min(1).max(15),
  sellerStatus: z.enum(['PKP', 'Non-PKP']),
  customCapRate: z.number().finite().min(0.05).max(0.14).nullable().optional(),
});

const chatRequestSchema = z.object({
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().min(1).max(6000),
      })
    )
    .min(1)
    .max(40),
  params: slbParamsSchema,
  analysis: z
    .object({
      agent1: z.unknown().nullable().optional(),
      agent2: z.unknown().nullable().optional(),
      agent3: z.unknown().nullable().optional(),
      agent4: z.unknown().nullable().optional(),
      updatedAt: z.string().nullable().optional(),
    })
    .optional(),
});

function formatGeminiError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
    return 'API Key Gemini tidak valid atau belum memiliki izin. Silakan periksa konfigurasi di Settings > Secrets.';
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return 'Kuota Gemini API sementara tercapai (429). Silakan tunggu beberapa saat lalu coba lagi.';
  }
  if (message.includes('GEMINI_API_KEY')) {
    return message;
  }
  return `Terjadi kendala saat menghubungi layanan AI: ${message.slice(0, 220)}`;
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // SSE Multi-Agent Orchestration Endpoint
  app.post('/api/slb/analyze', async (req: Request, res: Response) => {
    const parsed = slbParamsSchema.safeParse(req.body?.params ?? req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Parameter input tidak valid.',
        details: parsed.error.flatten(),
      });
      return;
    }

    const params: SLBInputParams = {
      ...parsed.data,
      customCapRate: parsed.data.customCapRate ?? null,
    };

    const calc = calculateSLB(params);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    let closed = false;
    req.on('close', () => {
      closed = true;
    });

    const emit = (event: string, data: unknown) => {
      if (closed || res.writableEnded) return;
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    try {
      emit('baseline', { params, calc });

      // STEP 1: Agent 1 — Valuation & Cashflow
      emit('agent_status', {
        agent: 'agent1',
        status: 'running',
        note: 'Menganalisis Cap Rate, valuasi pasar & Rent-to-EBITDA...',
      });
      const agent1 = await runAgent1Valuation(params, calc);
      emit('agent_status', {
        agent: 'agent1',
        status: 'done',
        output: agent1,
      });

      // STEP 2: Parallel — Agent 2 (Tax & PSAK 73) & Agent 3 (Legal & Risk)
      emit('agent_status', {
        agent: 'agent2',
        status: 'running',
        note: 'Menghitung PPh Final, PPN, PSAK 73 & Tax Shield...',
      });
      emit('agent_status', {
        agent: 'agent3',
        status: 'running',
        note: 'Menyusun klausul NNN, opsi Buyback & cek legalitas...',
      });

      const agent2Promise = runAgent2TaxPsak(params, calc, agent1).then((out) => {
        emit('agent_status', {
          agent: 'agent2',
          status: 'done',
          output: out,
        });
        return out;
      });

      const agent3Promise = runAgent3LegalRisk(params, calc, agent1).then((out) => {
        emit('agent_status', {
          agent: 'agent3',
          status: 'done',
          output: out,
        });
        return out;
      });

      const [agent2, agent3] = await Promise.all([agent2Promise, agent3Promise]);

      // STEP 3: Agent 4 — Deal Structuring Orchestrator
      emit('agent_status', {
        agent: 'agent4',
        status: 'running',
        note: 'Menyintesis 3 skenario deal & menyusun Indicative Term Sheet...',
      });
      const agent4 = await runAgent4Orchestrator(params, calc, agent1, agent2, agent3);
      emit('agent_status', {
        agent: 'agent4',
        status: 'done',
        output: agent4,
      });

      emit('complete', {
        updatedAt: new Date().toISOString(),
        agent1,
        agent2,
        agent3,
        agent4,
      });
    } catch (err) {
      const msg = formatGeminiError(err);
      emit('pipeline_error', { error: msg });
    } finally {
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  // AI Deal Advisor Chat Endpoint (Context-Aware + Function Calling)
  app.post('/api/slb/chat', async (req: Request, res: Response) => {
    const parsed = chatRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Format permintaan chat tidak valid.',
      });
      return;
    }

    const params: SLBInputParams = {
      ...parsed.data.params,
      customCapRate: parsed.data.params.customCapRate ?? null,
    };

    const calc = calculateSLB(params);
    const analysisState: FullAnalysisState = {
      calc,
      agent1: (parsed.data.analysis?.agent1 as FullAnalysisState['agent1']) ?? null,
      agent2: (parsed.data.analysis?.agent2 as FullAnalysisState['agent2']) ?? null,
      agent3: (parsed.data.analysis?.agent3 as FullAnalysisState['agent3']) ?? null,
      agent4: (parsed.data.analysis?.agent4 as FullAnalysisState['agent4']) ?? null,
      updatedAt: parsed.data.analysis?.updatedAt ?? null,
    };

    try {
      const result = await runDealAdvisorChat(
        parsed.data.messages,
        params,
        analysisState
      );
      res.json(result);
    } catch (err) {
      const msg = formatGeminiError(err);
      res.status(500).json({ error: msg });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Nusantara SLB Planner listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
