// ============================================================================
// Compare Images Tool
// ============================================================================

import { VisionTool, ToolContext, CompareImagesInput, VisualDiff } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:compare_images' });

export const compareImagesTool: VisionTool<CompareImagesInput, VisualDiff> = {
    definition: {
        name: 'compare_images',
        description: 'Visual diff - pixel, perceptual, structural, or semantic comparison with difference regions',
        inputSchema: {
            type: 'object',
            properties: {
                image_a: { type: 'string', description: 'First image' },
                image_b: { type: 'string', description: 'Second image' },
                mode: { type: 'string', enum: ['pixel', 'perceptual', 'structural', 'semantic'], default: 'perceptual' },
                threshold: { type: 'number', default: 0.1 },
                highlight_differences: { type: 'boolean', default: true },
                ignore_regions: { type: 'array' },
            },
            required: ['image_a', 'image_b'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                similarity_score: { type: 'number' },
                difference_count: { type: 'number' },
                difference_regions: { type: 'array' },
                diff_image_base64: { type: 'string' },
                semantic_summary: { type: 'string' },
            },
        },
    },

    async execute(input: CompareImagesInput, context: ToolContext): Promise<VisualDiff> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'compare' });
            if (!provider) throw new Error('No provider available');

            const imageDataA = { base64: input.image_a, mimeType: 'image/jpeg' };
            const imageDataB = { base64: input.image_b, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('compare', async (p) => {
                return await p.compareImages(imageDataA, imageDataB, input);
            }, { task: 'compare' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'compare_images', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('compare_images', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};