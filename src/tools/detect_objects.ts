// ============================================================================
// Detect Objects Tool
// ============================================================================

import { VisionTool, ToolContext, DetectObjectsInput, ObjectDetection } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:detect_objects' });

export const detectObjectsTool: VisionTool<DetectObjectsInput, ObjectDetection[]> = {
    definition: {
        name: 'detect_objects',
        description: 'Detect objects with bounding boxes and confidence scores',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                classes: { type: 'array', items: { type: 'string' } },
                confidence_threshold: { type: 'number', default: 0.5 },
                max_objects: { type: 'number', default: 50 },
                return_crops: { type: 'boolean', default: false },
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
                    bbox: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } } },
                    bbox_normalized: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' } } },
                    crop_base64: { type: 'string' },
                },
            },
        },
    },

    async execute(input: DetectObjectsInput, context: ToolContext): Promise<ObjectDetection[]> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('detect', async (p) => {
                return await p.detectObjects(imageData, {
                    classes: input.classes,
                    confidence_threshold: input.confidence_threshold,
                    max_objects: input.max_objects,
                    return_crops: input.return_crops,
                });
            }, { task: 'detect' });

            const latency = Date.now() - startTime;

            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'detect_objects',
                    model: result.model_used || 'unknown',
                    latency_ms: latency,
                    sessionId: context.sessionId,
                    cache_hit: false,
                    totalTokens: result.tokens_used || 0,
                });
            }

            return result.objects || result || [];
        } catch (error) {
            if (costTracker) await costTracker.recordError('detect_objects', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};