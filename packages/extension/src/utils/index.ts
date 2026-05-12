import type { Platform } from '@capture-context/types';

/**
 * @param url - Current tab URL
 * @returns Detected LLM platform
 */
export function detectPlatform(url: string): Platform {
  try {
    const { hostname } = new URL(url);
    if (hostname === 'claude.ai') return 'claude';
    if (hostname === 'chatgpt.com') return 'chatgpt';
    if (hostname === 'gemini.google.com') return 'gemini';
  } catch {
    return 'unknown';
  }
  return 'unknown';
}

/**
 * Rough token estimate — assumes ~4 chars per token.
 * @param text - Input text
 * @returns Estimated token count
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}
