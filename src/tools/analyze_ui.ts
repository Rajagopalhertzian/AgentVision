// ============================================================================
// Analyze UI Tool
// ============================================================================

import { VisionTool, ToolContext, AnalyzeUIInput, UIAnalysis } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:analyze_ui' });

export const analyzeUITool: VisionTool<AnalyzeUIInput, UIAnalysis> = {
    definition: {
        name: 'analyze_ui',
        description: 'UI/screenshot analysis - component tree, accessibility, selectors for testing',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                platform: { type: 'string', enum: ['auto', 'web', 'mobile', 'desktop'] },
                extract_components: { type: 'boolean', default: true },
                check_accessibility: { type: 'boolean', default: true },
                generate_selectors: { type: 'boolean', default: true },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                platform: { type: 'string' },
                components: { type: 'array' },
                layout: { type: 'object' },
                color_scheme: { type: 'object' },
                accessibility_score: { type: 'number' },
                issues: { type: 'array', items: { type: 'string' } },
            },
        },
    },

    async execute(input: AnalyzeUIInput, context: ToolContext): Promise<UIAnalysis> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'ui' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('ui', async (p) => {
                return await p.analyzeUI(imageData, input);
            }, { task: 'ui' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'analyze_ui', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('analyze_ui', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};