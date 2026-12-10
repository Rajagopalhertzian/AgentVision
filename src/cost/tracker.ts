// ============================================================================
// Cost Tracker - Token Usage & Budget Tracking
// ============================================================================

import Database from 'better-sqlite3';
import * as fs from 'fs';
import * as path from 'path';
import { getConfig } from '../core/config.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:cost' });

export interface CostEvent {
  id: string;
  timestamp: number;
  session_id: string;
  project_id: string | null;
  tool: string;
  model: string;
  provider: string;
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  cost_usd: number;
  image_hash: string;
  cache_hit: boolean;
  latency_ms: number;
}

export interface CostSummary {
  session_id: string;
  total_calls: number;
  total_tokens: number;
  total_cost_usd: number;
  cache_hit_rate: number;
  by_tool: Record<string, { calls: number; tokens: number; cost: number }>;
  by_model: Record<string, { calls: number; tokens: number; cost: number }>;
  by_provider: Record<string, { calls: number; tokens: number; cost: number }>;
  budget_used_pct: number;
  budget_remaining_usd: number;
}

export interface BudgetAlert {
  type: 'warning' | 'critical' | 'exceeded';
  message: string;
  current_spend: number;
  budget: number;
  threshold: number;
}

const DEFAULT_PRICING: Record<string, Record<string, { input: number; output: number }>> = {
  ollama: { default: { input: 0, output: 0 } },
  llama_cpp: { default: { input: 0, output: 0 } },
  onnx: { default: { input: 0, output: 0 } },
  openai: {
    'gpt-4o': { input: 2.50, output: 10.00 },
    'gpt-4o-mini': { input: 0.15, output: 0.60 },
    'gpt-4-turbo': { input: 10.00, output: 30.00 },
    'gpt-4-vision-preview': { input: 10.00, output: 30.00 },
    default: { input: 5.00, output: 15.00 },
  },
  anthropic: {
    'claude-3.5-sonnet': { input: 3.00, output: 15.00 },
    'claude-3.5-haiku': { input: 0.80, output: 4.00 },
    'claude-3-opus': { input: 15.00, output: 75.00 },
    default: { input: 3.00, output: 15.00 },
  },
  google: {
    'gemini-1.5-pro': { input: 1.25, output: 5.00 },
    'gemini-1.5-flash': { input: 0.075, output: 0.30 },
    default: { input: 0.50, output: 2.00 },
  },
};

export class CostTracker {
  private db: Database.Database | null = null;
  private dbPath: string;
  private config: any;
  private pricing: Record<string, Record<string, { input: number; output: number }>>;
  private sessionId: string;
  private projectId: string | null = null;
  private alerts: BudgetAlert[] = [];

  constructor() {
    this.config = getConfig().cost;
    this.pricing = { ...DEFAULT_PRICING, ...this.config.pricing_overrides };
    this.sessionId = this.generateSessionId();
    this.dbPath = path.join(process.env.HOME || '', '.agentvision', 'cost.db');
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
  }

  setSessionId(sessionId: string): void {
    this.sessionId = sessionId;
  }

  setProjectId(projectId: string): void {
    this.projectId = projectId;
  }

  async initialize(): Promise<void> {
    if (!this.config.track) {
      logger.info('Cost tracking disabled');
      return;
    }

    const dir = path.dirname(this.dbPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');

    this.createTables();
    logger.info({ path: this.dbPath, session: this.sessionId }, 'Cost tracker initialized');
  }

  private createTables(): void {
    this.db!.exec(`
      CREATE TABLE IF NOT EXISTS cost_events (
        id TEXT PRIMARY KEY,
        timestamp INTEGER NOT NULL,
        session_id TEXT NOT NULL,
        project_id TEXT,
        tool TEXT NOT NULL,
        model TEXT NOT NULL,
        provider TEXT NOT NULL,
        input_tokens INTEGER NOT NULL,
        output_tokens INTEGER NOT NULL,
        total_tokens INTEGER NOT NULL,
        cost_usd REAL NOT NULL,
        image_hash TEXT NOT NULL,
        cache_hit INTEGER NOT NULL,
        latency_ms INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS budgets (
        id TEXT PRIMARY KEY,
        scope TEXT NOT NULL,
        scope_value TEXT NOT NULL,
        budget_usd REAL NOT NULL,
        alert_threshold REAL NOT NULL,
        created_at INTEGER NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_cost_session ON cost_events(session_id);
      CREATE INDEX IF NOT EXISTS idx_cost_project ON cost_events(project_id);
      CREATE INDEX IF NOT EXISTS idx_cost_timestamp ON cost_events(timestamp);
      CREATE INDEX IF NOT EXISTS idx_cost_tool ON cost_events(tool);
      CREATE INDEX IF NOT EXISTS idx_cost_model ON cost_events(model);
    `);
  }

  private getProviderFromModel(model: string): string {
    if (model.startsWith('ollama:') || model.includes('llava') || model.includes('qwen2-vl') || model.includes('minicpm')) {
      return 'ollama';
    }
    if (model.startsWith('llama-cpp:')) return 'llama_cpp';
    if (model.startsWith('onnx:')) return 'onnx';
    if (model.startsWith('openai:') || model.startsWith('gpt-')) return 'openai';
    if (model.startsWith('anthropic:') || model.startsWith('claude-')) return 'anthropic';
    if (model.startsWith('google:') || model.startsWith('gemini-')) return 'google';
    return 'unknown';
  }

  private getPricing(provider: string, model: string): { input: number; output: number } {
    const providerPricing = this.pricing[provider] || {};
    return providerPricing[model] || providerPricing.default || { input: 0, output: 0 };
  }

  private calculateCost(provider: string, model: string, inputTokens: number, outputTokens: number): number {
    const pricing = this.getPricing(provider, model);
    return (inputTokens * pricing.input + outputTokens * pricing.output) / 1_000_000;
  }

  async recordToolCall(params: {
    tool: string;
    model: string;
    latency_ms: number;
    sessionId: string;
    projectId?: string;
    cache_hit: boolean;
    inputTokens?: number;
    outputTokens?: number;
    totalTokens?: number;
    imageHash?: string;
  }): Promise<void> {
    if (!this.config.track || !this.db) return;

    const provider = this.getProviderFromModel(params.model);
    const inputTokens = params.inputTokens || 0;
    const outputTokens = params.outputTokens || 0;
    const totalTokens = params.totalTokens || inputTokens + outputTokens;
    const cost = this.calculateCost(provider, params.model, inputTokens, outputTokens);
    const imageHash = params.imageHash || 'unknown';

    const event: CostEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
      session_id: params.sessionId,
      project_id: params.projectId || this.projectId,
      tool: params.tool,
      model: params.model,
      provider,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: totalTokens,
      cost_usd: cost,
      image_hash: imageHash,
      cache_hit: params.cache_hit,
      latency_ms: params.latency_ms,
    };

    this.db
      .prepare(
        `INSERT INTO cost_events
         (id, timestamp, session_id, project_id, tool, model, provider, input_tokens, output_tokens, total_tokens, cost_usd, image_hash, cache_hit, latency_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        event.id,
        event.timestamp,
        event.session_id,
        event.project_id,
        event.tool,
        event.model,
        event.provider,
        event.input_tokens,
        event.output_tokens,
        event.total_tokens,
        event.cost_usd,
        event.image_hash,
        event.cache_hit ? 1 : 0,
        event.latency_ms
      );

    // Check budget
    this.checkBudget(params.sessionId);
  }

  async recordCacheHit(tool: string, sessionId: string): Promise<void> {
    if (!this.config.track || !this.db) return;

    const event: CostEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
      session_id: sessionId,
      project_id: this.projectId,
      tool,
      model: 'cache',
      provider: 'cache',
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
      cost_usd: 0,
      image_hash: 'cache_hit',
      cache_hit: true,
      latency_ms: 0,
    };

    this.db
      .prepare(
        `INSERT INTO cost_events
         (id, timestamp, session_id, project_id, tool, model, provider, input_tokens, output_tokens, total_tokens, cost_usd, image_hash, cache_hit, latency_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        event.id,
        event.timestamp,
        event.session_id,
        event.project_id,
        event.tool,
        event.model,
        event.provider,
        event.input_tokens,
        event.output_tokens,
        event.total_tokens,
        event.cost_usd,
        event.image_hash,
        event.cache_hit ? 1 : 0,
        event.latency_ms
      );
  }

  async recordError(tool: string, sessionId: string, latencyMs: number): Promise<void> {
    if (!this.config.track || !this.db) return;

    const event: CostEvent = {
      id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      timestamp: Date.now(),
      session_id: sessionId,
      project_id: this.projectId,
      tool,
      model: 'error',
      provider: 'error',
      input_tokens: 0,
      output_tokens: 0,
      total_tokens: 0,
      cost_usd: 0,
      image_hash: 'error',
      cache_hit: false,
      latency_ms: latencyMs,
    };

    this.db
      .prepare(
        `INSERT INTO cost_events
         (id, timestamp, session_id, project_id, tool, model, provider, input_tokens, output_tokens, total_tokens, cost_usd, image_hash, cache_hit, latency_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        event.id,
        event.timestamp,
        event.session_id,
        event.project_id,
        event.tool,
        event.model,
        event.provider,
        event.input_tokens,
        event.output_tokens,
        event.total_tokens,
        event.cost_usd,
        event.image_hash,
        event.cache_hit ? 1 : 0,
        event.latency_ms
      );
  }

  private checkBudget(sessionId: string): void {
    const summary = this.getSessionSummary(sessionId);
    const budget = this.config.budget_usd;
    const threshold = this.config.alert_threshold;
    const spent = summary.total_cost_usd;
    const pct = spent / budget;

    if (pct >= 1.0 && !this.alerts.some(a => a.type === 'exceeded')) {
      this.alerts.push({
        type: 'exceeded',
        message: `Budget exceeded: $${spent.toFixed(4)} / $${budget.toFixed(2)}`,
        current_spend: spent,
        budget,
        threshold: 1.0,
      });
      logger.warn({ spent, budget }, 'Budget exceeded');
    } else if (pct >= threshold && !this.alerts.some(a => a.type === 'critical')) {
      this.alerts.push({
        type: 'critical',
        message: `Budget critical: ${(pct * 100).toFixed(1)}% used ($${spent.toFixed(4)} / $${budget.toFixed(2)})`,
        current_spend: spent,
        budget,
        threshold,
      });
      logger.warn({ spent, budget, pct }, 'Budget critical');
    } else if (pct >= 0.5 && !this.alerts.some(a => a.type === 'warning')) {
      this.alerts.push({
        type: 'warning',
        message: `Budget warning: ${(pct * 100).toFixed(1)}% used ($${spent.toFixed(4)} / $${budget.toFixed(2)})`,
        current_spend: spent,
        budget,
        threshold: 0.5,
      });
      logger.info({ spent, budget, pct }, 'Budget warning');
    }
  }

  getSessionSummary(sessionId: string): CostSummary {
    if (!this.db) {
      return this.emptySummary(sessionId);
    }

    const events = this.db
      .prepare('SELECT * FROM cost_events WHERE session_id = ?')
      .all(sessionId) as CostEvent[];

    return this.computeSummary(sessionId, events);
  }

  getProjectSummary(projectId: string): CostSummary {
    if (!this.db) {
      return this.emptySummary(projectId);
    }

    const events = this.db
      .prepare('SELECT * FROM cost_events WHERE project_id = ?')
      .all(projectId) as CostEvent[];

    return this.computeSummary(projectId, events);
  }

  getSummary(): CostSummary {
    return this.getSessionSummary(this.sessionId);
  }

  private emptySummary(id: string): CostSummary {
    return {
      session_id: id,
      total_calls: 0,
      total_tokens: 0,
      total_cost_usd: 0,
      cache_hit_rate: 0,
      by_tool: {},
      by_model: {},
      by_provider: {},
      budget_used_pct: 0,
      budget_remaining_usd: this.config.budget_usd,
    };
  }

  private computeSummary(id: string, events: CostEvent[]): CostSummary {
    const cacheHits = events.filter(e => e.cache_hit).length;
    const totalCalls = events.length;

    const byTool: Record<string, { calls: number; tokens: number; cost: number }> = {};
    const byModel: Record<string, { calls: number; tokens: number; cost: number }> = {};
    const byProvider: Record<string, { calls: number; tokens: number; cost: number }> = {};

    let totalTokens = 0;
    let totalCost = 0;

    for (const event of events) {
      totalTokens += event.total_tokens;
      totalCost += event.cost_usd;

      const toolKey = event.tool;
      const modelKey = event.model;
      const providerKey = event.provider;

      if (!byTool[toolKey]) byTool[toolKey] = { calls: 0, tokens: 0, cost: 0 };
      const toolStat = byTool[toolKey]!;
      toolStat.calls++;
      toolStat.tokens += event.total_tokens;
      toolStat.cost += event.cost_usd;

      if (!byModel[modelKey]) byModel[modelKey] = { calls: 0, tokens: 0, cost: 0 };
      const modelStat = byModel[modelKey]!;
      modelStat.calls++;
      modelStat.tokens += event.total_tokens;
      modelStat.cost += event.cost_usd;

      if (!byProvider[providerKey]) byProvider[providerKey] = { calls: 0, tokens: 0, cost: 0 };
      const providerStat = byProvider[providerKey]!;
      providerStat.calls++;
      providerStat.tokens += event.total_tokens;
      providerStat.cost += event.cost_usd;
    }

    return {
      session_id: id,
      total_calls: totalCalls,
      total_tokens: totalTokens,
      total_cost_usd: totalCost,
      cache_hit_rate: totalCalls > 0 ? cacheHits / totalCalls : 0,
      by_tool: byTool,
      by_model: byModel,
      by_provider: byProvider,
      budget_used_pct: totalCost / this.config.budget_usd,
      budget_remaining_usd: Math.max(0, this.config.budget_usd - totalCost),
    };
  }

  getAlerts(): BudgetAlert[] {
    return [...this.alerts];
  }

  clearAlerts(): void {
    this.alerts = [];
  }

  async shutdown(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }
}