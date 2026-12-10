// ============================================================================
// OpenAI Provider
// ============================================================================

import OpenAI from 'openai';
import { ModelInfo } from '../router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:openai' });

export class OpenAIProvider {
  readonly name = 'openai';
  readonly type: 'local' | 'cloud' = 'cloud';
  models: ModelInfo[] = [];
  private client: OpenAI | null = null;

  constructor() {}

  async initialize(): Promise<void> {
    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      logger.warn('OpenAI API key not configured');
      this.models = this.getDefaultModels(false);
      return;
    }

    this.client = new OpenAI({ apiKey });
    this.models = this.getDefaultModels(true);
    logger.info('OpenAI provider initialized');
  }

  private getDefaultModels(available: boolean): ModelInfo[] {
    return [
      {
        name: 'openai:gpt-4o',
        provider: 'openai',
        type: 'cloud',
        capabilities: ['analyze', 'caption', 'ocr', 'detect', 'document', 'chart', 'diagram', 'ui', 'compare', 'video'],
        max_tokens: 16384,
        input_cost_per_1m: 2.50,
        output_cost_per_1m: 10.00,
        avg_latency_ms: 3000,
        quality_score: 0.94,
        available,
        last_checked: Date.now(),
      },
      {
        name: 'openai:gpt-4o-mini',
        provider: 'openai',
        type: 'cloud',
        capabilities: ['analyze', 'caption', 'ocr', 'detect', 'document', 'chart', 'compare'],
        max_tokens: 16384,
        input_cost_per_1m: 0.15,
        output_cost_per_1m: 0.60,
        avg_latency_ms: 1500,
        quality_score: 0.87,
        available,
        last_checked: Date.now(),
      },
    ];
  }

  async healthCheck(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.chat.completions.create({
        model: 'gpt-4o-mini',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'test' }],
      });
      return true;
    } catch {
      return false;
    }
  }

  estimateCost(params: any): number {
    const model = params.model || 'gpt-4o-mini';
    const pricing = model.includes('mini') ? { input: 0.15, output: 0.60 } : { input: 2.50, output: 10.00 };
    const estimatedInputTokens = 1000;
    const estimatedOutputTokens = 500;
    return (estimatedInputTokens * pricing.input + estimatedOutputTokens * pricing.output) / 1_000_000;
  }

  estimateLatency(params: any): number {
    const model = params.model || 'gpt-4o-mini';
    return model.includes('mini') ? 1500 : 3000;
  }

  private formatImage(image: any): any {
    if (image.base64) {
      return { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image.base64}` } };
    }
    return { type: 'image_url', image_url: { url: `data:image/jpeg;base64,${image}` } };
  }

  async analyze(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o-mini';
    const prompt = params.prompt || 'Describe this image in detail.';

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: params.max_tokens || 1000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    return {
      description: choice?.message?.content || '',
      model_used: `openai:${modelName}`,
      tokens_used: completion.usage?.total_tokens || 0,
      latency_ms: 0,
    };
  }

  async detectObjects(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o-mini';
    const prompt = `Detect all objects in this image. Return a JSON array with: class, confidence (0-1), bbox {x, y, width, height} in pixels. Confidence threshold: ${params.confidence_threshold || 0.5}. Max objects: ${params.max_objects || 50}.`;

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 2000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '[]');
    } catch {
      return [];
    }
  }

  async segment(image: any, params: any): Promise<any> {
    return { segments: [], error: 'Segmentation not supported via OpenAI API' };
  }

  async extractText(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o';
    const prompt = 'Extract all text from this image. Preserve layout and structure. Return as JSON with blocks, lines, words, and bounding boxes.';

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '{}');
    } catch {
      return { text: choice?.message?.content || '', blocks: [] };
    }
  }

  async analyzeDocument(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o';
    const prompt = `Analyze this document. Extract: document type, all text, tables (as arrays), key-value pairs, checkboxes, and signatures. Return as structured JSON.`;

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '{}');
    } catch {
      return { document_type: 'unknown', text: choice?.message?.content || '', tables: [], key_value_pairs: {} };
    }
  }

  async analyzeChart(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o';
    const prompt = `Analyze this chart/data visualization. Identify: chart type, title, axes, data series, trends, anomalies. Extract numerical data if possible. Return as JSON.`;

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 3000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '{}');
    } catch {
      return { chart_type: 'unknown', title: '', axes: {}, series: [], trends: [] };
    }
  }

  async analyzeDiagram(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o';
    const prompt = `Analyze this diagram. Identify: diagram type (flowchart, architecture, UML, ER, sequence, etc.), elements with labels and bounding boxes, relationships. Generate Mermaid code if possible. Return as JSON.`;

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '{}');
    } catch {
      return { diagram_type: 'unknown', title: '', mermaid_code: '', elements: [], relationships: [] };
    }
  }

  async analyzeUI(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o';
    const prompt = `Analyze this UI screenshot. Identify: platform (web/mobile/desktop), all UI components with types, labels, bounding boxes, CSS/XPath selectors, states (enabled/visible/focused), accessibility issues. Return as JSON.`;

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 4000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '{}');
    } catch {
      return { platform: 'unknown', components: [], layout: {}, accessibility_score: 0 };
    }
  }

  async compareImages(imageA: any, imageB: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o-mini';
    const prompt = `Compare these two images. Identify differences: added/removed/modified regions, color shifts, structural changes. Return similarity score (0-1), difference count, and regions with bounding boxes.`;

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 3000,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(imageA), this.formatImage(imageB)] },
      ],
    });

    const choice = completion.choices[0];
    try {
      return JSON.parse(choice?.message?.content || '{}');
    } catch {
      return { similarity_score: 0.5, difference_count: 0, difference_regions: [] };
    }
  }

  async extractKeyframes(video: any, params: any): Promise<any> {
    return { error: 'Video keyframe extraction not supported via OpenAI API', keyframes: [] };
  }

  async analyzeVideo(video: any, params: any): Promise<any> {
    if (!this.client) throw new Error('OpenAI not initialized');

    const modelName = params.model?.replace('openai:', '') || 'gpt-4o';
    const prompt = params.prompt || 'Analyze this video. Provide summary, scenes, actions, objects.';

    const completion = await this.client.chat.completions.create({
      model: modelName,
      max_tokens: 4000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(video)] },
      ],
    });

    const choice = completion.choices[0];
    return {
      summary: choice?.message?.content || '',
      duration_seconds: 0,
      scenes: [],
      actions: [],
      objects_tracked: [],
      anomalies: [],
    };
  }

  async shutdown(): Promise<void> {
    this.client = null;
  }
}