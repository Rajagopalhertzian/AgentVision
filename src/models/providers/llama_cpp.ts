// ============================================================================
// llama.cpp Provider
// ============================================================================

// Note: node-llama-cpp is an optional dependency. This provider is a stub that compiles
// but requires the user to install node-llama-cpp and adapt to the actual API.
import type { Provider, ModelInfo } from '../router.js';
import * as fs from 'fs';
import * as path from 'path';
import pino from 'pino';

const logger = pino({ name: 'agentvision:llama_cpp' });

// Type definitions for node-llama-cpp (since it's optional)
interface LlamaCppLlama {
  createContext(): any;
}
interface LlamaCppContext {
  getSequence(): any;
  dispose(): void;
}

export class LlamaCppProvider implements Provider {
  readonly name = 'llama-cpp';
  readonly type: 'local' | 'cloud' = 'local';
  models: ModelInfo[] = [];
  private llama: LlamaCppLlama | null = null;
  private modelPath: string;
  private context: LlamaCppContext | null = null;

  constructor() {
    this.modelPath = process.env.LLAMA_CPP_MODEL_PATH || '';
  }

  async initialize(): Promise<void> {
    if (!this.modelPath || !fs.existsSync(this.modelPath)) {
      logger.warn('No llama.cpp model path configured or model not found');
      this.models = this.getDefaultModels();
      return;
    }

    try {
      // Dynamic import to handle optional dependency
      const { Llama } = await import('node-llama-cpp') as any;

      this.llama = new Llama({
        modelPath: this.modelPath,
        nGpuLayers: 32,
        nCtx: 4096,
        verbose: false,
      });

      this.context = this.llama!.createContext();

      const modelName = path.basename(this.modelPath, path.extname(this.modelPath));

      this.models = [
        {
          name: `llama-cpp:${modelName}`,
          provider: 'llama-cpp',
          type: 'local',
          capabilities: ['analyze', 'caption', 'ocr', 'detect'],
          max_tokens: 4096,
          input_cost_per_1m: 0,
          output_cost_per_1m: 0,
          avg_latency_ms: 3000,
          quality_score: 0.75,
          available: true,
          last_checked: Date.now(),
        },
      ];

      logger.info({ model: modelName }, 'llama.cpp provider initialized');
    } catch (error) {
      logger.error({ error }, 'Failed to initialize llama.cpp');
      this.models = this.getDefaultModels();
    }
  }

  private getDefaultModels(): ModelInfo[] {
    return [
      {
        name: 'llama-cpp:llava-v1.6',
        provider: 'llama-cpp',
        type: 'local',
        capabilities: ['analyze', 'caption', 'ocr', 'detect'],
        max_tokens: 4096,
        input_cost_per_1m: 0,
        output_cost_per_1m: 0,
        avg_latency_ms: 3000,
        quality_score: 0.75,
        available: false,
        last_checked: Date.now(),
      },
    ];
  }

  async healthCheck(): Promise<boolean> {
    return this.llama !== null && this.context !== null;
  }

  estimateCost(params: any): number {
    return 0;
  }

  estimateLatency(params: any): number {
    return 3000;
  }

  private async generate(prompt: string, images: string[], options: any = {}): Promise<string> {
    if (!this.llama || !this.context) {
      throw new Error('llama.cpp not initialized');
    }

    // Note: node-llama-cpp doesn't natively support images yet
    // This would need a custom build or different approach
    // For now, return placeholder
    return JSON.stringify({ description: 'llama.cpp vision not fully implemented', model_used: 'llama-cpp' });
  }

  async analyze(image: any, params: any): Promise<any> {
    const result = await this.generate(params.prompt || 'Describe this image.', [image.base64 || image]);
    try {
      return JSON.parse(result);
    } catch {
      return { description: result, model_used: 'llama-cpp', tokens_used: 0, latency_ms: 0 };
    }
  }

  async detectObjects(image: any, params: any): Promise<any> {
    return [];
  }

  async segment(image: any, params: any): Promise<any> {
    return { segments: [] };
  }

  async extractText(image: any, params: any): Promise<any> {
    return { text: '', blocks: [] };
  }

  async analyzeDocument(image: any, params: any): Promise<any> {
    return { document_type: 'unknown', text: '', tables: [], key_value_pairs: {} };
  }

  async analyzeChart(image: any, params: any): Promise<any> {
    return { chart_type: 'unknown', series: [] };
  }

  async analyzeDiagram(image: any, params: any): Promise<any> {
    return { diagram_type: 'unknown', mermaid_code: '', elements: [] };
  }

  async analyzeUI(image: any, params: any): Promise<any> {
    return { platform: 'unknown', components: [] };
  }

  async compareImages(imageA: any, imageB: any, params: any): Promise<any> {
    return { similarity_score: 0, difference_regions: [] };
  }

  async extractKeyframes(video: any, params: any): Promise<any> {
    return { keyframes: [] };
  }

  async analyzeVideo(video: any, params: any): Promise<any> {
    return { summary: '' };
  }

  async shutdown(): Promise<void> {
    if (this.context) {
      this.context.dispose();
      this.context = null;
    }
    this.llama = null;
  }
}