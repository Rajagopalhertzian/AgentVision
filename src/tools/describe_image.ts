// ============================================================================
// Describe Image Tool - Detailed Captioning
// ============================================================================

import { VisionTool, ToolContext, DescribeImageInput, ImageDescription } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:describe_image' });

export const describeImageTool: VisionTool<DescribeImageInput, ImageDescription> = {
    definition: {
        name: 'describe_image',
        description: 'Generate detailed image captions with visual element breakdown',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string', description: 'Image path, URL, or base64' },
                detail_level: { type: 'string', enum: ['brief', 'standard', 'detailed', 'exhaustive'], default: 'standard' },
                focus: { type: 'string', description: 'Focus area: people, text, objects, composition' },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                caption: { type: 'string' },
                detailed_description: { type: 'string' },
                visual_elements: {
                    type: 'object',
                    properties: {
                        foreground: { type: 'array', items: { type: 'string' } },
                        background: { type: 'array', items: { type: 'string' } },
                        lighting: { type: 'string' },
                        composition: { type: 'string' },
                        style: { type: 'string' },
                    },
                },
                detected_text: { type: 'string' },
                model_used: { type: 'string' },
                tokens_used: { type: 'number' },
            },
        },
    },

    async execute(input: DescribeImageInput, context: ToolContext): Promise<ImageDescription> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'describe' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('describe', async (p) => {
                return await p.analyze(imageData, {
                    prompt: `Provide a ${input.detail_level} description. Focus: ${input.focus || 'all'}. Return JSON with caption, detailed_description, visual_elements (foreground, background, lighting, composition, style), detected_text.`,
                });
            }, { task: 'describe' });

            const latency = Date.now() - startTime;

            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'describe_image',
                    model: result.model_used || 'unknown',
                    latency_ms: latency,
                    sessionId: context.sessionId,
                    cache_hit: false,
                    totalTokens: result.tokens_used || 0,
                });
            }

            return {
                caption: result.caption || result.description || '',
                detailed_description: result.detailed_description || '',
                visual_elements: result.visual_elements || { foreground: [], background: [], lighting: '', composition: '', style: '' },
                detected_text: result.detected_text || '',
                model_used: result.model_used || provider.name,
                tokens_used: result.tokens_used || 0,
            };
        } catch (error) {
            if (costTracker) await costTracker.recordError('describe_image', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};