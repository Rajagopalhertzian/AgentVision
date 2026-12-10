import Anthropic from '@anthropic-ai/sdk';
import { Provider, ModelInfo } from './src/models/router.js';

class TestProvider implements Provider {
  readonly name = 'test';
  readonly type = 'cloud';
  models: ModelInfo[] = [];
  
  async analyze(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Not initialized');
    return { description: 'test' };
  }
  
  async detectObjects(image: any, params: any): Promise<any> {
    if (!this.client) throw new Error('Not initialized');
    return [];
  }
  
  private client: Anthropic | null = null;
  
  async segment(image: any, params: any): Promise<any> { return {}; }
  async extractText(image: any, params: any): Promise<any> { return {}; }
  async analyzeDocument(image: any, params: any): Promise<any> { return {}; }
  async analyzeChart(image: any, params: any): Promise<any> { return {}; }
  async analyzeDiagram(image: any, params: any): Promise<any> { return {}; }
  async analyzeUI(image: any, params: any): Promise<any> { return {}; }
  async compareImages(imageA: any, imageB: any, params: any): Promise<any> { return {}; }
  async extractKeyframes(video: any, params: any): Promise<any> { return {}; }
  async analyzeVideo(video: any, params: any): Promise<any> { return {}; }
  
  estimateCost(params: any): number { return 0; }
  estimateLatency(params: any): number { return 0; }
  async healthCheck(): Promise<boolean> { return true; }
  async initialize(): Promise<void> {}
  async shutdown(): Promise<void> {}
}
