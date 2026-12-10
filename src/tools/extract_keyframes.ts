// ============================================================================
// Extract Keyframes Tool
// ============================================================================

import { VisionTool, ToolContext, ExtractKeyframesInput, Keyframe } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:extract_keyframes' });

export const extractKeyframesTool: VisionTool<ExtractKeyframesInput, Keyframe[]> = {
    definition: {
        name: 'extract_keyframes',
        description: 'Extract keyframes from video using various strategies (uniform, scene_change, motion, content)',
        inputSchema: {
            type: 'object',
            properties: {
                video: { type: 'string', description: 'Video path or URL' },
                strategy: { type: 'string', enum: ['uniform', 'scene_change', 'motion', 'content', 'keyframe'], default: 'scene_change' },
                max_frames: { type: 'number', default: 20 },
                min_interval_seconds: { type: 'number', default: 1 },
                output_format: { type: 'string', enum: ['base64', 'paths', 'both'], default: 'base64' },
            },
            required: ['video'],
        },
        outputSchema: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    timestamp: { type: 'number' },
                    frame_number: { type: 'number' },
                    image_base64: { type: 'string' },
                    image_path: { type: 'string' },
                    scene_score: { type: 'number' },
                    motion_score: { type: 'number' },
                    description: { type: 'string' },
                },
            },
        },
    },

    async execute(input: ExtractKeyframesInput, context: ToolContext): Promise<Keyframe[]> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'video' });
            if (!provider) throw new Error('No provider available');

            // For video, we'd need special handling - placeholder for now
            const videoData = { base64: input.video, mimeType: 'video/mp4' };

            const result = await router.executeWithFallback('video', async (p) => {
                return await p.extractKeyframes(videoData, input);
            }, { task: 'video' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'extract_keyframes', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: 0,
                });
            }

            return result.keyframes || result || [];
        } catch (error) {
            if (costTracker) await costTracker.recordError('extract_keyframes', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};