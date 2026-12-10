// ============================================================================
// Ollama Provider
// ============================================================================

import { Ollama } from 'ollama';
import { Provider, ModelInfo } from '../router.js';
import { getConfig } from '../../core/config.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:ollama' });

export class OllamaProvider implements Provider {
  readonly name = 'ollama';
  readonly type: 'local' | 'cloud' = 'local';
  models: ModelInfo[] = [];
  private client: Ollama;
  private host: string;

  constructor() {
    this.host = process.env.OLLAMA_HOST || 'http://localhost:11434';
    this.client = new Ollama({ host: this.host });
  }

  async initialize(): Promise<void> {
    try {
      // List available models
      const response = await this.client.list();

      // Filter for vision-capable models
      const visionModels = ['llava', 'llava-next', 'bakllava', 'moondream', 'minicpm-v', 'qwen2-vl', 'llama3.2-vision'];

      this.models = response.models
        .filter(m => visionModels.some(vm => m.name.toLowerCase().includes(vm)))
        .map(m => ({
          name: `ollama:${m.name}`,
          provider: 'ollama',
          type: 'local' as const,
          capabilities: this.getCapabilities(m.name),
          max_tokens: 4096,
          input_cost_per_1m: 0,
          output_cost_per_1m: 0,
          avg_latency_ms: 5000,
          quality_score: this.getQualityScore(m.name),
          available: true,
          last_checked: Date.now(),
        }));

      logger.info({ models: this.models.length }, 'Ollama provider initialized');
    } catch (error) {
      logger.warn({ error }, 'Failed to list Ollama models, using defaults');
      this.models = this.getDefaultModels();
    }
  }

  private getDefaultModels(): ModelInfo[] {
    return [
      { name: 'ollama:llava-next', provider: 'ollama', type: 'local', capabilities: ['analyze', 'caption', 'ocr'], max_tokens: 4096, input_cost_per_1m: 0, output_cost_per_1m: 0, avg_latency_ms: 5000, quality_score: 0.75, available: true, last_checked: Date.now() },
      { name: 'ollama:qwen2-vl:7b', provider: 'ollama', type: 'local', capabilities: ['analyze', 'caption', 'ocr', 'detect', 'document'], max_tokens: 8192, input_cost_per_1m: 0, output_cost_per_1m: 0, avg_latency_ms: 8000, quality_score: 0.85, available: true, last_checked: Date.now() },
      { name: 'ollama:minicpm-v', provider: 'ollama', type: 'local', capabilities: ['analyze', 'caption', 'ocr', 'detect'], max_tokens: 4096, input_cost_per_1m: 0, output_cost_per_1m: 0, avg_latency_ms: 3000, quality_score: 0.7, available: true, last_checked: Date.now() },
      { name: 'ollama:moondream', provider: 'ollama', type: 'local', capabilities: ['analyze', 'caption', 'detect'], max_tokens: 2048, input_cost_per_1m: 0, output_cost_per_1m: 0, avg_latency_ms: 1000, quality_score: 0.55, available: true, last_checked: Date.now() },
    ];
  }

  private getCapabilities(modelName: string): string[] {
    const name = modelName.toLowerCase();
    const caps = ['analyze', 'caption'];

    if (name.includes('qwen2-vl') || name.includes('minicpm')) {
      caps.push('ocr', 'detect', 'document', 'chart');
    }
    if (name.includes('llava-next') || name.includes('llama3.2-vision')) {
      caps.push('ocr', 'detect', 'document');
    }
    if (name.includes('moondream')) {
      caps.push('detect');
    }

    return caps;
  }

  private getQualityScore(modelName: string): number {
    const name = modelName.toLowerCase();
    if (name.includes('qwen2-vl')) return 0.85;
    if (name.includes('llama3.2-vision')) return 0.8;
    if (name.includes('llava-next')) return 0.75;
    if (name.includes('minicpm')) return 0.7;
    if (name.includes('bakllava')) return 0.65;
    if (name.includes('moondream')) return 0.55;
    return 0.6;
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.client.list();
      return true;
    } catch {
      return false;
    }
  }

  estimateCost(params: any): number {
    return 0; // Local models are free
  }

  estimateLatency(params: any): number {
    // Estimate based on image size and model
    const baseLatency = 3000;
    const imageSize = params.image_size || 1024 * 1024;
    return baseLatency + (imageSize / (1024 * 1024)) * 2000;
  }

  private selectBestModel(task: string, params: any): string {
    // If model explicitly provided, use it
    if (params.model) {
      return params.model.replace('ollama:', '');
    }
    // If 'auto' or not specified, select best available model for the task
    const taskCapabilities: Record<string, string[]> = {
      analyze: ['analyze', 'caption'],
      detect: ['detect'],
      ocr: ['ocr', 'text_extraction'],
      document: ['document'],
      chart: ['chart', 'data_viz'],
      diagram: ['diagram', 'mermaid'],
      ui: ['ui', 'accessibility'],
      compare: ['compare', 'diff'],
    };
    const required = taskCapabilities[task] || ['analyze'];
    const suitableModels = this.models.filter(m => required.some(cap => m.capabilities.includes(cap)));
    if (suitableModels.length > 0) {
      // Pick highest quality model
      return suitableModels.reduce((best, m) => m.quality_score > best.quality_score ? m : best).name.replace('ollama:', '');
    }
    // Fallback to first available model
    return this.models[0]?.name.replace('ollama:', '') || 'moondream:latest';
  }

  async analyze(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('analyze', params);
    const prompt = params.prompt || 'Describe this image in detail.';

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      options: {
        temperature: params.temperature || 0.1,
        num_predict: params.max_tokens || 1000,
      },
    });

    return {
      description: response.response,
      model_used: `ollama:${model}`,
      tokens_used: response.eval_count + response.prompt_eval_count,
      latency_ms: response.total_duration / 1_000_000,
    };
  }

  async detectObjects(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('detect', params);
    const prompt = `Detect all objects in this image. Return a JSON array with: class, confidence (0-1), bbox {x, y, width, height} in pixels. Confidence threshold: ${params.confidence_threshold || 0.5}. Max objects: ${params.max_objects || 50}.`;

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      options: { temperature: 0.1, num_predict: 2000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      // Try to extract objects from text response
      return [];
    }
  }

  async segment(image: any, params: any): Promise<any> {
    // Segmentation not well supported in current Ollama models
    return { error: 'Segmentation not supported by Ollama models', segments: [] };
  }

  async extractText(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('ocr', params);
    const prompt = 'Extract all text from this image. Preserve layout and structure. Return as JSON with blocks, lines, words, and bounding boxes.';

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      format: 'json',
      options: { temperature: 0.1, num_predict: 3000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      return { text: response.response, blocks: [] };
    }
  }

  async analyzeDocument(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('document', params);
    const prompt = `Analyze this document. Extract: document type, all text, tables (as arrays), key-value pairs, checkboxes, and signatures. Return as structured JSON.`;

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      format: 'json',
      options: { temperature: 0.1, num_predict: 4000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      return { document_type: 'unknown', text: response.response, tables: [], key_value_pairs: {} };
    }
  }

  async analyzeChart(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('chart', params);
    const prompt = `Analyze this chart/data visualization. Identify: chart type, title, axes, data series, trends, anomalies. Extract numerical data if possible. Return as JSON.`;

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      format: 'json',
      options: { temperature: 0.1, num_predict: 3000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      return { chart_type: 'unknown', title: '', axes: {}, series: [], trends: [] };
    }
  }

  async analyzeDiagram(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('diagram', params);
    const prompt = `Analyze this diagram. Identify: diagram type (flowchart, architecture, UML, ER, sequence, etc.), elements with labels and bounding boxes, relationships. Generate Mermaid code if possible. Return as JSON.`;

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      format: 'json',
      options: { temperature: 0.1, num_predict: 4000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      return { diagram_type: 'unknown', title: '', mermaid_code: '', elements: [], relationships: [] };
    }
  }

  async analyzeUI(image: any, params: any): Promise<any> {
    const model = this.selectBestModel('ui', params);
    const prompt = `Analyze this UI screenshot. Identify: platform (web/mobile/desktop), all UI components with types, labels, bounding boxes, CSS/XPath selectors, states (enabled/visible/focused), accessibility issues. Return as JSON.`;

    const response = await this.client.generate({
      model,
      prompt,
      images: [image.base64 || image],
      format: 'json',
      options: { temperature: 0.1, num_predict: 4000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      return { platform: 'unknown', components: [], layout: {}, accessibility_score: 0 };
    }
  }

  async compareImages(imageA: any, imageB: any, params: any): Promise<any> {
    const model = this.selectBestModel('compare', params);
    const prompt = `Compare these two images. Identify differences: added/removed/modified regions, color shifts, structural changes. Return similarity score (0-1), difference count, and regions with bounding boxes.`;

    const response = await this.client.generate({
      model,
      prompt,
      images: [imageA.base64 || imageA, imageB.base64 || imageB],
      format: 'json',
      options: { temperature: 0.1, num_predict: 3000 },
    });

    try {
      return JSON.parse(response.response);
    } catch {
      return { similarity_score: 0.5, difference_count: 0, difference_regions: [] };
    }
  }

  async extractKeyframes(video: any, params: any): Promise<any> {
    return { error: 'Video keyframe extraction not supported by Ollama', keyframes: [] };
  }

  async analyzeVideo(video: any, params: any): Promise<any> {
    return { error: 'Video analysis not supported by Ollama', summary: '' };
  }

  async shutdown(): Promise<void> {
    // No cleanup needed for HTTP client
  }
}