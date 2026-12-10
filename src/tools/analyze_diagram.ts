// ============================================================================
// Analyze Diagram Tool
// ============================================================================

import { VisionTool, ToolContext, AnalyzeDiagramInput, DiagramAnalysis } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:analyze_diagram' });

export const analyzeDiagramTool: VisionTool<AnalyzeDiagramInput, DiagramAnalysis> = {
    definition: {
        name: 'analyze_diagram',
        description: 'Diagram understanding - flowcharts, architecture, UML, ER, sequence diagrams with Mermaid output',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                diagram_type: { type: 'string', enum: ['auto', 'flowchart', 'architecture', 'uml', 'er', 'sequence', 'network', 'mindmap'] },
                extract_mermaid: { type: 'boolean', default: true },
                extract_elements: { type: 'boolean', default: true },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                diagram_type: { type: 'string' },
                title: { type: 'string' },
                mermaid_code: { type: 'string' },
                elements: { type: 'array' },
                relationships: { type: 'array' },
                description: { type: 'string' },
                complexity_score: { type: 'number' },
            },
        },
    },

    async execute(input: AnalyzeDiagramInput, context: ToolContext): Promise<DiagramAnalysis> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'diagram' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('diagram', async (p) => {
                return await p.analyzeDiagram(imageData, input);
            }, { task: 'diagram' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'analyze_diagram', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('analyze_diagram', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};