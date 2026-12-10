// ============================================================================
// Segment Image Tool
// ============================================================================

import { VisionTool, ToolContext, SegmentImageInput, SegmentationMask } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:segment_image' });

export const segmentImageTool: VisionTool<SegmentImageInput, SegmentationMask[]> = {
    definition: {
        name: 'segment_image',
        description: 'Instance, semantic, or panoptic segmentation',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                mode: { type: 'string', enum: ['instance', 'semantic', 'panoptic'], default: 'instance' },
                classes: { type: 'array', items: { type: 'string' } },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    class: { type: 'string' },
                    confidence: { type: 'number' },
                    mask_rle: { type: 'string' },
                    bbox: { type: 'object' },
                    area: { type: 'number' },
                },
            },
        },
    },

    async execute(input: SegmentImageInput, context: ToolContext): Promise<SegmentationMask[]> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'segment' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('segment', async (p) => {
                return await p.segment(imageData, { mode: input.mode, classes: input.classes });
            }, { task: 'segment' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'segment_image', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: 0,
                });
            }

            return result.segments || result || [];
        } catch (error) {
            if (costTracker) await costTracker.recordError('segment_image', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};