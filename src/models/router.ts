// ============================================================================
// Model Router - Smart Model Selection & Fallback Chains
// ============================================================================

import { getConfig } from '../core/config.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:router' });

export interface ModelInfo {
  name: string;
  provider: string;
  type: 'local' | 'cloud';
  capabilities: string[];
  max_tokens: number;
  input_cost_per_1m: number;
  output_cost_per_1m: number;
  avg_latency_ms: number;
  quality_score: number; // 0-1
  available: boolean;
  last_checked: number;
}

export interface Provider {
  name: string;
  type: 'local' | 'cloud';
  models: ModelInfo[];

  analyze(image: any, params: any): Promise<any>;
  detectObjects(image: any, params: any): Promise<any>;
  segment(image: any, params: any): Promise<any>;
  extractText(image: any, params: any): Promise<any>;
  analyzeDocument(image: any, params: any): Promise<any>;
  analyzeChart(image: any, params: any): Promise<any>;
  analyzeDiagram(image: any, params: any): Promise<any>;
  analyzeUI(image: any, params: any): Promise<any>;
  compareImages(imageA: any, imageB: any, params: any): Promise<any>;
  extractKeyframes(video: any, params: any): Promise<any>;
  analyzeVideo(video: any, params: any): Promise<any>;

  estimateCost(params: any): number;
  estimateLatency(params: any): number;
  healthCheck(): Promise<boolean>;
  initialize(): Promise<void>;
  shutdown(): Promise<void>;
}

export interface RoutingConstraints {
  task: string;
  localOnly?: boolean;
  maxCost?: number;
  maxLatencyMs?: number;
  minQuality?: number;
  preferredProvider?: string;
}

export class ModelRouter {
  private providers = new Map<string, Provider>();
  private modelIndex = new Map<string, Provider>(); // model name -> provider
  private config: any;
  private fallbackChain: string[];
  private initialized = false;

  constructor() {
    this.config = getConfig().models;
    this.fallbackChain = this.config.fallback_chain;
  }

  async initialize(): Promise<void> {
    if (this.initialized) return;

    logger.info('Initializing model router...');

    // Initialize providers in order of preference
    await this.initializeProvider('ollama', () => import('./providers/ollama.js').then(m => new m.OllamaProvider()));
    await this.initializeProvider('llama-cpp', () => import('./providers/llama_cpp.js').then(m => new m.LlamaCppProvider()));
    await this.initializeProvider('onnx', () => import('./providers/onnx.js').then(m => new m.OnnxProvider()));
    await this.initializeProvider('openai', () => import('./providers/openai.js').then(m => new m.OpenAIProvider()));
    await this.initializeProvider('anthropic', () => import('./providers/anthropic.js').then(m => new m.AnthropicProvider()));
    await this.initializeProvider('google', () => import('./providers/google.js').then(m => new m.GoogleProvider()));

    // Build model index
    this.buildModelIndex();

    this.initialized = true;
    logger.info({ providers: this.providers.size, models: this.modelIndex.size }, 'Model router initialized');
  }

  private async initializeProvider(name: string, factory: () => Promise<Provider>): Promise<void> {
    try {
      const provider = await factory();
      await provider.initialize();
      this.providers.set(name, provider);

      // Register models
      for (const model of provider.models) {
        this.modelIndex.set(model.name, provider);
      }

      logger.debug({ provider: name, models: provider.models.length }, 'Provider initialized');
    } catch (error) {
      logger.warn({ provider: name, error }, 'Provider initialization failed');
    }
  }

  private buildModelIndex(): void {
    this.modelIndex.clear();
    for (const provider of this.providers.values()) {
      for (const model of provider.models) {
        this.modelIndex.set(model.name, provider);
        // Also index by short name
        const shortName = model.name.split(':').pop() || model.name;
        if (!this.modelIndex.has(shortName)) {
          this.modelIndex.set(shortName, provider);
        }
      }
    }
  }

  selectModel(constraints: RoutingConstraints): Provider | null {
    const candidates = this.getCandidatesForTask(constraints.task);

    if (candidates.length === 0) {
      logger.warn({ task: constraints.task }, 'No candidates for task');
      return null;
    }

    // Filter by constraints
    let filtered = candidates.filter(p => {
      if (constraints.localOnly && p.type === 'cloud') return false;
      if (constraints.maxCost && p.estimateCost({}) > constraints.maxCost) return false;
      if (constraints.maxLatencyMs && p.estimateLatency({}) > constraints.maxLatencyMs) return false;
      if (constraints.minQuality) {
        const bestModel = p.models.reduce((best, m) => m.quality_score > best.quality_score ? m : best);
        if (bestModel.quality_score < constraints.minQuality!) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      logger.warn({ constraints }, 'No providers match constraints');
      return null;
    }

    // Score and select best
    const scored = filtered.map(p => ({
      provider: p,
      score: this.scoreProvider(p, constraints),
    }));

    scored.sort((a, b) => b.score - a.score);

    if (scored.length === 0) {
      logger.warn({ constraints }, 'No providers scored');
      return null;
    }

    const best = scored[0]!;
    logger.debug({
      selected: best.provider.name,
      score: best.score,
      candidates: scored.map(s => `${s.provider.name}:${s.score.toFixed(2)}`).join(', ')
    }, 'Model selected');

    return best.provider;
  }

  private getCandidatesForTask(task: string): Provider[] {
    const taskCapabilities: Record<string, string[]> = {
      analyze: ['analyze'],
      describe: ['analyze', 'caption'],
      detect: ['detect', 'object_detection'],
      segment: ['segment', 'segmentation'],
      ocr: ['ocr', 'text_extraction'],
      document: ['document', 'ocr'],
      chart: ['chart', 'data_viz'],
      diagram: ['diagram', 'mermaid'],
      ui: ['ui', 'accessibility'],
      compare: ['compare', 'diff'],
      video: ['video', 'keyframe'],
    };

    const required = taskCapabilities[task] || ['analyze'];

    return Array.from(this.providers.values()).filter(p =>
      p.models.some(m => required.some(cap => m.capabilities.includes(cap)))
    );
  }

  private scoreProvider(provider: Provider, constraints: RoutingConstraints): number {
    let score = 0;

    // Prefer local if configured
    if (this.config.preferences.local_first && provider.type === 'local') {
      score += 100;
    }

    // Prefer preferred provider
    if (constraints.preferredProvider && provider.name === constraints.preferredProvider) {
      score += 50;
    }

    // Score based on best model for task
    const bestModel = provider.models.reduce((best, m) => m.quality_score > best.quality_score ? m : best);
    score += bestModel.quality_score * 30;

    // Penalize cost
    if (constraints.maxCost) {
      const cost = provider.estimateCost({});
      score -= (cost / constraints.maxCost) * 20;
    }

    // Penalize latency
    if (constraints.maxLatencyMs) {
      const latency = provider.estimateLatency({});
      score -= (latency / constraints.maxLatencyMs) * 15;
    }

    // Bonus for availability
    if (bestModel.available) score += 10;

    return score;
  }

  // Execute with fallback chain
  async executeWithFallback<T>(
    task: string,
    execute: (provider: Provider) => Promise<T>,
    constraints: RoutingConstraints = { task }
  ): Promise<T> {
    const chain = this.buildFallbackChain(constraints);

    let lastError: Error | null = null;

    for (const provider of chain) {
      try {
        if (!(await provider.healthCheck())) {
          logger.debug({ provider: provider.name }, 'Health check failed, trying next');
          continue;
        }

        logger.debug({ provider: provider.name }, 'Executing with provider');
        return await execute(provider);
      } catch (error) {
        lastError = error as Error;
        logger.warn({ provider: provider.name, error }, 'Provider failed, trying fallback');
        continue;
      }
    }

    throw lastError || new Error('All providers in fallback chain failed');
  }

  private buildFallbackChain(constraints: RoutingConstraints): Provider[] {
    const chain: Provider[] = [];
    const seen = new Set<string>();

    // Add explicitly selected model first
    const selected = this.selectModel(constraints);
    if (selected && !seen.has(selected.name)) {
      chain.push(selected);
      seen.add(selected.name);
    }

    // Add fallback chain from config
    for (const modelName of this.fallbackChain) {
      const provider = this.getProviderForModel(modelName);
      if (provider && !seen.has(provider.name)) {
        // Check constraints
        if (constraints.localOnly && provider.type === 'cloud') continue;
        chain.push(provider);
        seen.add(provider.name);
      }
    }

    // Add any remaining local providers
    for (const provider of this.providers.values()) {
      if (provider.type === 'local' && !seen.has(provider.name)) {
        chain.push(provider);
        seen.add(provider.name);
      }
    }

    // Add remaining cloud providers if not local-only
    if (!constraints.localOnly) {
      for (const provider of this.providers.values()) {
        if (provider.type === 'cloud' && !seen.has(provider.name)) {
          chain.push(provider);
          seen.add(provider.name);
        }
      }
    }

    return chain;
  }

  getProviderForModel(modelName: string): Provider | null {
    return this.modelIndex.get(modelName) || null;
  }

  getAvailableModels(): ModelInfo[] {
    const models: ModelInfo[] = [];
    for (const provider of this.providers.values()) {
      models.push(...provider.models);
    }
    return models;
  }

  getModelInfo(modelName: string): ModelInfo | null {
    const provider = this.modelIndex.get(modelName);
    if (!provider) return null;
    return provider.models.find(m => m.name === modelName) || null;
  }

  async getBenchmark(modelName: string): Promise<any> {
    const provider = this.modelIndex.get(modelName);
    if (!provider) return null;

    // Run quick benchmark if not cached
    return {
      model: modelName,
      provider: provider.name,
      // TODO: implement actual benchmark
      estimated: {
        latency_ms: provider.estimateLatency({}),
        cost_per_call: provider.estimateCost({}),
        quality_score: provider.models.find(m => m.name === modelName)?.quality_score || 0.5,
      },
    };
  }

  async shutdown(): Promise<void> {
    for (const provider of this.providers.values()) {
      try {
        await provider.shutdown();
      } catch (error) {
        logger.warn({ provider: provider.name, error }, 'Provider shutdown failed');
      }
    }
    this.initialized = false;
  }
}