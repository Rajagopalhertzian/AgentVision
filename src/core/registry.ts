// ============================================================================
// Tool Registry
// ============================================================================

import { VisionTool, ToolContext, ToolName, ToolInput, ToolOutput } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import { CacheManager } from '../cache/cache.js';
import { CostTracker } from '../cost/tracker.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:registry' });

export class ToolRegistry {
  private tools = new Map<string, VisionTool>();
  private modelRouter: ModelRouter;
  private cache: CacheManager;
  private costTracker: CostTracker;

  constructor(modelRouter: ModelRouter, cache: CacheManager, costTracker: CostTracker) {
    this.modelRouter = modelRouter;
    this.cache = cache;
    this.costTracker = costTracker;
  }

  register(tool: VisionTool): void {
    if (this.tools.has(tool.definition.name)) {
      logger.warn({ tool: tool.definition.name }, 'Overwriting existing tool');
    }
    this.tools.set(tool.definition.name, tool);
    logger.debug({ tool: tool.definition.name }, 'Tool registered');
  }

  getTool(name: string): VisionTool | undefined {
    return this.tools.get(name);
  }

  getAllTools(): VisionTool[] {
    return Array.from(this.tools.values());
  }

  hasTool(name: string): boolean {
    return this.tools.has(name);
  }

  async initialize(): Promise<void> {
    // Import and register all built-in tools
    // This is done dynamically to avoid circular dependencies
    await this.registerBuiltinTools();
    logger.info({ count: this.tools.size }, 'All tools registered');
  }

  private async registerBuiltinTools(): Promise<void> {
    // Import tools dynamically
    const { analyzeImageTool } = await import('../tools/analyze_image.js');
    const { describeImageTool } = await import('../tools/describe_image.js');
    const { detectObjectsTool } = await import('../tools/detect_objects.js');
    const { segmentImageTool } = await import('../tools/segment_image.js');
    const { extractTextTool } = await import('../tools/extract_text.js');
    const { analyzeDocumentTool } = await import('../tools/analyze_document.js');
    const { analyzeChartTool } = await import('../tools/analyze_chart.js');
    const { analyzeDiagramTool } = await import('../tools/analyze_diagram.js');
    const { analyzeUITool } = await import('../tools/analyze_ui.js');
    const { compareImagesTool } = await import('../tools/compare_images.js');
    const { extractKeyframesTool } = await import('../tools/extract_keyframes.js');
    const { analyzeVideoTool } = await import('../tools/analyze_video.js');

    this.register(analyzeImageTool);
    this.register(describeImageTool);
    this.register(detectObjectsTool);
    this.register(segmentImageTool);
    this.register(extractTextTool);
    this.register(analyzeDocumentTool);
    this.register(analyzeChartTool);
    this.register(analyzeDiagramTool);
    this.register(analyzeUITool);
    this.register(compareImagesTool);
    this.register(extractKeyframesTool);
    this.register(analyzeVideoTool);
  }

  async execute<T extends ToolName>(
    name: T,
    input: ToolInput<T>,
    context: ToolContext
  ): Promise<ToolOutput<T>> {
    const tool = this.getTool(name);
    if (!tool) {
      throw new Error(`Tool not found: ${name}`);
    }

    // Generate cache key
    const cacheKey = await this.generateCacheKey(name, input);

    // Check cache
    const cached = this.cache.get(cacheKey);
    if (cached) {
      logger.debug({ tool: name, cacheKey }, 'Cache hit');
      await this.costTracker.recordCacheHit(name, context.sessionId);
      return cached.result as ToolOutput<T>;
    }

    logger.debug({ tool: name, cacheKey }, 'Cache miss, executing tool');

    // Execute tool
    const startTime = Date.now();
    try {
      const result = await tool.execute(input, context);
      const latency = Date.now() - startTime;

      // Record cost
      await this.costTracker.recordToolCall({
        tool: name,
        model: (result as any).model_used || 'unknown',
        latency_ms: latency,
        sessionId: context.sessionId,
        projectId: context.projectId,
        cache_hit: false,
      });

      // Cache result
      this.cache.set(cacheKey, {
        result,
        model: (result as any).model_used,
        tool: name,
        model_version: (result as any).model_used || 'unknown',
        image_hash: '',
        prompt: '',
        params_hash: '',
      });

      return result as ToolOutput<T>;
    } catch (error) {
      const latency = Date.now() - startTime;
      await this.costTracker.recordError(name, context.sessionId, latency);
      throw error;
    }
  }

  private async generateCacheKey(name: string, input: any): Promise<string> {
    // Create a deterministic cache key from tool name and input
    const crypto = await import('crypto');
    const hash = crypto.createHash('sha256');
    hash.update(name);
    hash.update(JSON.stringify(input, Object.keys(input).sort()));
    return hash.digest('hex');
  }
}