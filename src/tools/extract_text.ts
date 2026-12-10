// ============================================================================
// Extract Text Tool (OCR)
// ============================================================================

import { VisionTool, ToolContext, ExtractTextInput, OCRResult } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:extract_text' });

export const extractTextTool: VisionTool<ExtractTextInput, OCRResult> = {
    definition: {
        name: 'extract_text',
        description: 'OCR with layout preservation - extracts text, blocks, lines, words with bounding boxes',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                languages: { type: 'array', items: { type: 'string' }, default: ['en'] },
                preserve_layout: { type: 'boolean', default: true },
                detect_orientation: { type: 'boolean', default: true },
                return_confidence: { type: 'boolean', default: true },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                text: { type: 'string' },
                blocks: { type: 'array' },
                language_detected: { type: 'string' },
                orientation: { type: 'number' },
            },
        },
    },

    async execute(input: ExtractTextInput, context: ToolContext): Promise<OCRResult> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'ocr' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('ocr', async (p) => {
                return await p.extractText(imageData, input);
            }, { task: 'ocr' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'extract_text', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('extract_text', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};