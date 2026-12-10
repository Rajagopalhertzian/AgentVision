import Anthropic from '@anthropic-ai/sdk';

class Test {
  private client: Anthropic | null = null;
  
  async test(): Promise<any> {
    if (!this.client) throw new Error('Not initialized');
    const response = await this.client.messages.create({
      model: 'claude-3.5-haiku',
      max_tokens: 1000,
      messages: [
        { role: 'user', content: [{ type: 'text', text: 'test' }] },
      ],
    });
    return response;
  }
}
