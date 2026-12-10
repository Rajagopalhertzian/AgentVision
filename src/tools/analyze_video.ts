// ============================================================================
// Analyze Video Tool
// ============================================================================

import { VisionTool, ToolContext, AnalyzeVideoInput, VideoAnalysis } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:analyze_video' });

export const analyzeVideoTool: VisionTool<AnalyzeVideoInput, VideoAnalysis> = {
    definition: {
        name: 'analyze_video',
        description: 'Video analysis - summary, action recognition, object tracking, scene understanding, anomaly detection',
        inputSchema: {
            type: 'object',
            properties: {
                video: { type: 'string', description: 'Video path or URL' },
                keyframes: { type: 'array', description: 'Pre-extracted keyframes' },
                analysis_type: { type: 'string', enum: ['summary', 'action_recognition', 'object_tracking', 'scene_understanding', 'anomaly_detection'], default: 'summary' },
                prompt: { type: 'string' },
                sample_rate_fps: { type: 'number', default: 1 },
            },
            required: ['video'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                duration_seconds: { type: 'number' },
                summary: { type: 'string' },
                scenes: { type: 'array' },
                actions: { type: 'array' },
                objects_tracked: { type: 'array' },
                anomalies: { type: 'array' },
                transcript: { type: 'string' },
            },
        },
    },

    async execute(input: AnalyzeVideoInput, context: ToolContext): Promise<VideoAnalysis> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'video' });
            if (!provider) throw new Error('No provider available');

            const videoData = { base64: input.video, mimeType: 'video/mp4' };

            const result = await router.executeWithFallback('video', async (p) => {
                return await p.analyzeVideo(videoData, input);
            }, { task: 'video' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'analyze_video', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('analyze_video', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};