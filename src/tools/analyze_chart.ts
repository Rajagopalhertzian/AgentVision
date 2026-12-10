// ============================================================================
// Analyze Chart Tool
// ============================================================================

import { VisionTool, ToolContext, AnalyzeChartInput, ChartAnalysis } from '../types/tools.js';
import { ModelRouter } from '../models/router.js';
import pino from 'pino';

const logger = pino({ name: 'agentvision:tools:analyze_chart' });

export const analyzeChartTool: VisionTool<AnalyzeChartInput, ChartAnalysis> = {
    definition: {
        name: 'analyze_chart',
        description: 'Data visualization analysis - extracts chart type, data, trends, anomalies, insights',
        inputSchema: {
            type: 'object',
            properties: {
                image: { type: 'string' },
                chart_type: { type: 'string', enum: ['auto', 'bar', 'line', 'pie', 'scatter', 'heatmap', 'area', 'histogram', 'box'] },
                extract_data: { type: 'boolean', default: true },
                analyze_trends: { type: 'boolean', default: true },
            },
            required: ['image'],
        },
        outputSchema: {
            type: 'object',
            properties: {
                chart_type: { type: 'string' },
                title: { type: 'string' },
                axes: { type: 'object' },
                series: { type: 'array' },
                extracted_data: { type: 'array' },
                trends: { type: 'array' },
                anomalies: { type: 'array' },
                insights: { type: 'array', items: { type: 'string' } },
                business_impact: { type: 'string' },
            },
        },
    },

    async execute(input: AnalyzeChartInput, context: ToolContext): Promise<ChartAnalysis> {
        const router = (context as any).modelRouter as ModelRouter;
        const costTracker = (context as any).costTracker;
        const startTime = Date.now();

        try {
            const provider = router.selectModel({ task: 'chart' });
            if (!provider) throw new Error('No provider available');

            const imageData = { base64: input.image, mimeType: 'image/jpeg' };

            const result = await router.executeWithFallback('chart', async (p) => {
                return await p.analyzeChart(imageData, input);
            }, { task: 'chart' });

            const latency = Date.now() - startTime;
            if (costTracker) {
                await costTracker.recordToolCall({
                    tool: 'analyze_chart', model: result.model_used || 'unknown',
                    latency_ms: latency, sessionId: context.sessionId, cache_hit: false, totalTokens: result.tokens_used || 0,
                });
            }

            return result;
        } catch (error) {
            if (costTracker) await costTracker.recordError('analyze_chart', context.sessionId, Date.now() - startTime);
            throw error;
        }
    },
};