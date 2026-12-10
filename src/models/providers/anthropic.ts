// ============================================================================
// Anthropic (Claude) Provider
// ============================================================================

import Anthropic from '@anthropic-ai/sdk';
import { ModelInfo } from '../router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:anthropic' });

// Use structural typing instead of `implements Provider` to avoid TS parser conflicts
export class AnthropicProvider {
  readonly name = 'anthropic';
  readonly type: 'local' | 'cloud' = 'cloud';
  models: ModelInfo[] = [];
  private client: Anthropic | null = null;

  constructor() {}

  async initialize(): Promise<void> {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      logger.warn('Anthropic API key not configured');
      this.models = this.getDefaultModels(false);
      return;
    }

    this.client = new Anthropic({ apiKey });
    this.models = this.getDefaultModels(true);
    logger.info('Anthropic provider initialized');
  }

  private getDefaultModels(available: boolean): ModelInfo[] {
    return [
      {
        name: 'anthropic:claude-3-5-sonnet-20241022',
        provider: 'anthropic',
        type: 'cloud',
        capabilities: ['analyze', 'caption', 'ocr', 'detect', 'document', 'chart', 'diagram', 'ui', 'compare'],
        max_tokens: 8192,
        input_cost_per_1m: 3.00,
        output_cost_per_1m: 15.00,
        avg_latency_ms: 3000,
        quality_score: 0.95,
        available,
        last_checked: Date.now(),
      },
      {
        name: 'anthropic:claude-3-5-haiku-20241022',
        provider: 'anthropic',
        type: 'cloud',
        capabilities: ['analyze', 'caption', 'ocr', 'detect', 'document', 'compare'],
        max_tokens: 8192,
        input_cost_per_1m: 0.25,
        output_cost_per_1m: 1.25,
        avg_latency_ms: 1000,
        quality_score: 0.88,
        available,
        last_checked: Date.now(),
      },
    ];
  }

  async healthCheck(): Promise<boolean> {
    if (!this.client) return false;
    try {
      await this.client.messages.create({
        model: 'claude-3-5-haiku-20241022',
        max_tokens: 1,
        messages: [{ role: 'user', content: 'test' }],
      });
      return true;
    } catch {
      return false;
    }
  }

  estimateCost(params: any): number {
    const model = params.model || 'claude-3-5-haiku-20241022';
    const pricing = model.includes('haiku') ? { input: 0.25, output: 1.25 } : { input: 3.00, output: 15.00 };
    const estimatedInputTokens = 1000;
    const estimatedOutputTokens = 500;
    return (estimatedInputTokens * pricing.input + estimatedOutputTokens * pricing.output) / 1_000_000;
  }

  estimateLatency(params: any): number {
    const model = params.model || 'claude-3-5-haiku-20241022';
    return model.includes('haiku') ? 1000 : 3000;
  }

  private formatImage(image: any): any {
    if (image.base64) {
      return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image.base64 } };
    }
    return { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: image } };
  }

  async analyze(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-haiku-20241022';
    const prompt = params.prompt || 'Describe this image in detail.';

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: params.max_tokens || 1000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const content = message.content[0];
    return {
      description: content?.type === 'text' ? content.text : '',
      model_used: `anthropic:${modelName}`,
      tokens_used: (message.usage?.input_tokens || 0) + (message.usage?.output_tokens || 0),
      latency_ms: 0,
    };
  }

  async detectObjects(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-haiku-20241022';
    const prompt = `Detect all objects in this image. Return a JSON array with: class, confidence (0-1), bbox {x, y, width, height} in pixels. Confidence threshold: ${params.confidence_threshold || 0.5}. Max objects: ${params.max_objects || 50}.`;

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 2000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const content = message.content[0];
    try {
      return JSON.parse(content?.type === 'text' ? content.text : '[]');
    } catch {
      return [];
    }
  }

  async segment(image: any, params: any): Promise<any> {
    return { segments: [], error: 'Segmentation not supported via Anthropic API' };
  }

  async extractText(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-sonnet-20241022';
    const prompt = 'Extract all text from this image. Preserve layout and structure. Return as JSON with blocks, lines, words, and bounding boxes.';

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 4000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const content = message.content[0];
    try {
      return JSON.parse(content?.type === 'text' ? content.text : '{}');
    } catch {
      return { text: content?.type === 'text' ? content.text : '', blocks: [] };
    }
  }

  async analyzeDocument(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-sonnet-20241022';
    const prompt = `Analyze this document. Extract: document type, all text, tables (as arrays), key-value pairs, checkboxes, and signatures. Return as structured JSON.`;

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 4000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const docContent = message.content[0];
    try {
      return JSON.parse(docContent?.type === 'text' ? docContent.text : '{}');
    } catch {
      return { document_type: 'unknown', text: docContent?.type === 'text' ? docContent.text : '', tables: [], key_value_pairs: {} };
    }
  }

  async analyzeChart(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-sonnet-20241022';
    const prompt = `Analyze this chart/data visualization. Identify: chart type, title, axes, data series, trends, anomalies. Extract numerical data if possible. Return as JSON.`;

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 3000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const chartContent = message.content[0];
    try {
      return JSON.parse(chartContent?.type === 'text' ? chartContent.text : '{}');
    } catch {
      return { chart_type: 'unknown', title: '', axes: {}, series: [], trends: [] };
    }
  }

  async analyzeDiagram(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-sonnet-20241022';
    const prompt = `Analyze this diagram. Identify: diagram type (flowchart, architecture, UML, ER, sequence, etc.), elements with labels and bounding boxes, relationships. Generate Mermaid code if possible. Return as JSON.`;

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 4000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const diagContent = message.content[0];
    try {
      return JSON.parse(diagContent?.type === 'text' ? diagContent.text : '{}');
    } catch {
      return { diagram_type: 'unknown', title: '', mermaid_code: '', elements: [], relationships: [] };
    }
  }

  async analyzeUI(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-sonnet-20241022';
    const prompt = `Analyze this UI screenshot. Identify: platform (web/mobile/desktop), all UI components with types, labels, bounding boxes, CSS/XPath selectors, states (enabled/visible/focused), accessibility issues. Return as JSON.`;

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 4000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(image)] },
      ],
    });

    const uiContent = message.content[0];
    try {
      return JSON.parse(uiContent?.type === 'text' ? uiContent.text : '{}');
    } catch {
      return { platform: 'unknown', components: [], layout: {}, accessibility_score: 0 };
    }
  }

  async compareImages(imageA: any, imageB: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Anthropic not initialized');

    const modelName = params.model?.replace('anthropic:', '') || 'claude-3-5-haiku-20241022';
    const prompt = `Compare these two images. Identify differences: added/removed/modified regions, color shifts, structural changes. Return similarity score (0-1), difference count, and regions with bounding boxes.`;

    const message = await this.client.messages.create({
      model: modelName,
      max_tokens: 3000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: prompt }, this.formatImage(imageA), this.formatImage(imageB)] },
      ],
    });

    const cmpContent = message.content[0];
    try {
      return JSON.parse(cmpContent?.type === 'text' ? cmpContent.text : '{}');
    } catch {
      return { similarity_score: 0.5, difference_count: 0, difference_regions: [] };
    }
  }

  async extractKeyframes(video: any, params: any): Promise<any> {
    return { error: 'Video keyframe extraction not supported via Anthropic API', keyframes: [] };
  }

  async analyzeVideo(video: any, params: any): Promise<any> {
    return { error: 'Video analysis not supported via Anthropic API', summary: '' };
  }

  async shutdown(): Promise<void> {
    this.client = null;
  }
}