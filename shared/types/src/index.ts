export type Platform = 'claude' | 'chatgpt' | 'gemini' | 'unknown';

export type ExtractionMethod = 'gemini-nano' | 'rule-based';

export interface ScrapedMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp?: string;
  hasCode: boolean;
  tokenEstimate: number;
}

export interface CapturedContext {
  id: string;
  source: Platform;
  capturedAt: string;
  sessionId?: string;
  method: ExtractionMethod;
  totalMessages: number;
  extractedMessages: number;
  markdown: string;
}

export interface ExtractionConfig {
  lastNMessages: number;
  tokenBudget: number;
  preferGeminiNano: boolean;
}

export interface ExtractedContext {
  systemContext?: string;
  reasoningChain: ScrapedMessage[];
  recentExchange: ScrapedMessage[];
  activeTasks: string[];
  method: ExtractionMethod;
}

// Extension ↔ service worker message types
export interface CaptureMessage {
  type: 'CAPTURE';
}

export interface ScrapeResultMessage {
  type: 'SCRAPE_RESULT';
  messages: ScrapedMessage[];
  platform: Platform;
}

export interface CaptureSuccessMessage {
  type: 'CAPTURE_SUCCESS';
  contextId: string;
}

export interface CaptureErrorMessage {
  type: 'CAPTURE_ERROR';
  error: string;
}

export type ExtensionMessage =
  | CaptureMessage
  | ScrapeResultMessage
  | CaptureSuccessMessage
  | CaptureErrorMessage;
