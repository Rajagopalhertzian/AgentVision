// ============================================================================
// Analyze Document Tool
// ============================================================================

import { VisionTool, ToolContext, AnalyzeDocumentInput, DocumentAnalysis } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:analyze_document' });

export const analyzeDocumentTool: VisionTool<AnalyzeDocumentInput, DocumentAnalysis> = {
    definition: {
        name: 'analyze_document',
        description: 'Document understanding - extracts text, tables, key-value pairs, checkboxes, signatures',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                document_type: { type: 'string', enum: ['auto', 'invoice', 'receipt', 'form', 'table', 'letter', 'id_card', 'contract'] },
                extract_tables: { type: 'boolean', default: true },
                extract_key_value_pairs: { type: 'boolean', default: true },
                extract_checkboxes: { type: 'boolean', default: true },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                document_type: { type: 'string' },
                text: { type: 'string' },
                tables: { type: 'array' },
                key_value_pairs: { type: 'object' },
                checkboxes: { type: 'array' },
                signature_regions: { type: 'array' },
                fields: { type: 'object' },
            },
        },
    },

    async execute(input: AnalyzeDocumentInput, context: ToolContext): Promise<DocumentAnalysis> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'document' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('document', async (p) => {
                return await p.analyzeDocument(imageData, input);
            }, { task: 'document' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'analyze_document', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('analyze_document', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};