// ============================================================================
// Analyze Image Tool - General VQA
// ============================================================================

import { VisionTool, ToolContext, AnalyzeImageInput, ImageAnalysis } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import { CacheManager } from '../cache/cache.js';
import { CostTracker } from '../cost/tracker.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:analyze_image' });

function getImageHash(image: string): string {
    // Simple hash for demo - in production use crypto
    let hash = 0;
    for (let i = 0; i < image.length; i++) {
        hash = ((hash << 5) - hash) + image.charCodeAt(i);
        hash |= 0;
    }
    return Math.abs(hash).toString(16);
}

export const analyzeImageTool: VisionTool<AnalyzeImageInput, ImageAnalysis> = {
    definition: {
        name: 'analyze_image',
        description: 'Analyze and understand image content from files, URLs, or base64. Returns structured JSON with description, objects, scene, colors, and text content.',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string', description: 'Image path, URL, or base64 data' },
                prompt: { type: 'string', description: 'Analysis prompt', default: 'Describe this image in detail.' },
                model: { type: 'string', description: 'Override model (e.g., ollama:llava-next, openai:gpt-4o)' },
                max_tokens: { type: 'number', default: 1000 },
                temperature: { type: 'number', default: 0.1 },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                description: { type: 'string' },
                objects: { type: 'array', items: { type: 'string' } },
                scene: { type: 'string' },
                colors: { type: 'array', items: { type: 'string' } },
                text_content: { type: 'string' },
                confidence: { type: 'number' },
                model_used: { type: 'string' },
                tokens_used: { type: 'number' },
                latency_ms: { type: 'number' },
            },
        },
    },

    async execute(input: AnalyzeImageInput, context: ToolContext): Promise<ImageAnalysis> {
        const startTime = Date.now();

        try {
            // Get model router from context
            const router = (context as any).modelRouter as ModelRouter;
            if (!router) {
                throw new Error('Model router not available in context');
            }

            // Prepare image data
            const imageData = await prepareImage(input.image);

            // Select model via router
            const constraints = {
                task: 'analyze',
                localOnly: context.config?.privacy?.local_only,
                maxCost: context.config?.models?.preferences?.max_cost_per_call,
                maxLatencyMs: context.config?.models?.preferences?.max_latency_ms,
            };

            const provider = router.selectModel(constraints);
            if (!provider) {
                throw new Error('No suitable model provider available');
            }

            // Execute with fallback - let provider select best model
            const result = await router.executeWithFallback('analyze', async (p) => {
                return await p.analyze(imageData, {
                    prompt: input.prompt,
                    max_tokens: input.max_tokens,
                    temperature: input.temperature,
                    model: input.model, // Pass user-specified model only
                });
            }, constraints);

            const latency = Date.now() - startTime;

            // Record cost if tracker available
            const costTracker = (context as any).costTracker as CostTracker;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'analyze_image',
                    model: result.model_used || 'unknown',
                    latency_ms: latency,
                    sessionId: context.sessionId,
                    projectId: context.projectId,
                    cache_hit: false,
                    inputTokens: result.tokens_used ? Math.floor(result.tokens_used * 0.7) : 0,
                    outputTokens: result.tokens_used ? Math.floor(result.tokens_used * 0.3) : 0,
                    totalTokens: result.tokens_used,
                    imageHash: getImageHash(input.image),
                });
            }

            return {
                description: result.description || '',
                objects: result.objects || [],
                scene: result.scene || '',
                colors: result.colors || [],
                text_content: result.text_content || '',
                confidence: result.confidence || 0.8,
                model_used: result.model_used || provider.name,
                tokens_used: result.tokens_used || 0,
                latency_ms: latency,
            };
        } catch (error) {
            logger.error({ error }, 'analyze_image failed');

            // Record error cost
            const costTracker = (context as any).costTracker as CostTracker;
            if (costTracker) {
                await costTracker.recordError('analyze_image', context.sessionId, Date.now() - startTime);
            }

            throw error;
        }
    },
};

async function prepareImage(image: string): Promise<{ base64: string; mimeType: string }> {
    // Handle different image input types
    if (image.startsWith('data:')) {
        // Already base64 data URL
        const match = image.match(/^data:([^;]+);base64,(.+)$/);
        if (match && match[2] && match[1]) {
            return { base64: match[2], mimeType: match[1] };
        }
    }

    if (image.startsWith('http://') || image.startsWith('https://')) {
        // URL - would need to fetch
        // For now, return as-is for providers that support URLs
        return { base64: image, mimeType: 'image/jpeg' };
    }

    // Assume file path or base64
    // In production, read file and convert to base64
    return { base64: image, mimeType: 'image/jpeg' };
}