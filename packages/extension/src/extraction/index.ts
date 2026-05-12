import type { ScrapedMessage, ExtractedContext, ExtractionConfig } from '@capture-context/types';

// Two-tier extraction engine — Gemini Nano primary, rule-based fallback (OUD-64)

/**
 * @param messages - Scraped messages from the conversation
 * @param config - Extraction configuration
 * @returns Structured extracted context ready for markdown generation
 */
export async function extract(
  messages: ScrapedMessage[],
  config: ExtractionConfig,
): Promise<ExtractedContext> {
  if (isGeminiNanoAvailable()) {
    try {
      return await extractWithGeminiNano(messages, config);
    } catch {
      return extractWithRules(messages, config);
    }
  }
  return extractWithRules(messages, config);
}

function isGeminiNanoAvailable(): boolean {
  return (
    'ai' in self &&
    typeof (self as unknown as Record<string, unknown>).ai === 'object'
  );
}

async function extractWithGeminiNano(
  messages: ScrapedMessage[],
  config: ExtractionConfig,
): Promise<ExtractedContext> {
  void messages;
  void config;
  // TODO: implement Gemini Nano extraction (OUD-64)
  throw new Error('Gemini Nano extraction not yet implemented');
}

function extractWithRules(
  messages: ScrapedMessage[],
  config: ExtractionConfig,
): ExtractedContext {
  const systemMessages = messages.filter((m) => m.role === 'system');
  const conversationMessages = messages.filter((m) => m.role !== 'system');

  const keyTurns = conversationMessages.filter(
    (m) => m.tokenEstimate > 500 || m.hasCode,
  );

  const recentExchange = conversationMessages.slice(-config.lastNMessages);

  return {
    systemContext: systemMessages[0]?.content,
    reasoningChain: keyTurns,
    recentExchange,
    activeTasks: [],
    method: 'rule-based',
  };
}
