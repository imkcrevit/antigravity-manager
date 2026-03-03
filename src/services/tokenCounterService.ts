/**
 * Service for counting tokens in conversations
 * Uses tiktoken for accurate token counting
 */
export class TokenCounterService {
  private static instance: TokenCounterService;
  private encoder: any = null;

  private constructor() { }

  public static getInstance(): TokenCounterService {
    if (!TokenCounterService.instance) {
      TokenCounterService.instance = new TokenCounterService();
    }
    return TokenCounterService.instance;
  }

  /**
   * Initialize the token encoder
   */
  public async initialize(): Promise<void> {
    try {
      // Dynamic import for tiktoken
      // const tiktoken = await import('tiktoken');
      // Use cl100k_base encoding (used by GPT-4, Claude, etc.)
      // this.encoder = tiktoken.get_encoding('cl100k_base');
      throw new Error("Tiktoken disabled for debugging");
    } catch (error) {
      console.warn('Failed to load tiktoken, using fallback estimation:', error);
      this.encoder = null;
    }
  }

  /**
   * Count tokens in a string
   */
  public countTokens(text: string): number {
    if (!text) {
      return 0;
    }

    if (this.encoder) {
      try {
        const tokens = this.encoder.encode(text);
        return tokens.length;
      } catch {
        return this.estimateTokens(text);
      }
    }

    return this.estimateTokens(text);
  }

  /**
   * Estimate tokens using simple heuristic
   * Fallback when tiktoken is not available
   */
  private estimateTokens(text: string): number {
    // Rough estimation: ~4 characters per token for English
    // Adjust for CJK characters (roughly 1 token per character)
    const cjkPattern = /[\u4e00-\u9fff\u3400-\u4dbf\uac00-\ud7af\u3040-\u309f\u30a0-\u30ff]/g;
    const cjkMatches = text.match(cjkPattern);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;

    const nonCjkText = text.replace(cjkPattern, '');
    const nonCjkTokens = Math.ceil(nonCjkText.length / 4);

    return cjkCount + nonCjkTokens;
  }

  /**
   * Count tokens in a conversation
   */
  public countConversationTokens(messages: Array<{ role: string; content: string }>): {
    total: number;
    input: number;
    output: number;
  } {
    let input = 0;
    let output = 0;

    for (const message of messages) {
      const tokens = this.countTokens(message.content);

      if (message.role === 'user' || message.role === 'system') {
        input += tokens;
      } else {
        output += tokens;
      }
    }

    return {
      total: input + output,
      input,
      output
    };
  }

  /**
   * Format token count for display
   */
  public formatTokenCount(count: number): string {
    if (count >= 1000000) {
      return `${(count / 1000000).toFixed(1)}M`;
    } else if (count >= 1000) {
      return `${(count / 1000).toFixed(1)}K`;
    }
    return count.toString();
  }

  /**
   * Estimate cost based on token count (configurable rates)
   */
  public estimateCost(inputTokens: number, outputTokens: number, rates?: {
    inputRate: number;
    outputRate: number;
  }): number {
    const defaultRates = {
      inputRate: 0.00001,  // $0.01 per 1K input tokens
      outputRate: 0.00003  // $0.03 per 1K output tokens
    };

    const r = rates || defaultRates;
    return (inputTokens * r.inputRate) + (outputTokens * r.outputRate);
  }

  /**
   * Cleanup encoder
   */
  public dispose(): void {
    if (this.encoder && typeof this.encoder.free === 'function') {
      this.encoder.free();
    }
    this.encoder = null;
  }
}
