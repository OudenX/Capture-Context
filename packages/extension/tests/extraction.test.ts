import { describe, expect, it } from 'vitest';
import { detectPlatform, estimateTokens } from '../src/utils/index.js';

describe('detectPlatform', () => {
  it('detects claude.ai', () => {
    expect(detectPlatform('https://claude.ai/chat/abc')).toBe('claude');
  });

  it('detects chatgpt.com', () => {
    expect(detectPlatform('https://chatgpt.com/c/abc')).toBe('chatgpt');
  });

  it('detects gemini.google.com', () => {
    expect(detectPlatform('https://gemini.google.com/app')).toBe('gemini');
  });

  it('returns unknown for unsupported URLs', () => {
    expect(detectPlatform('https://example.com')).toBe('unknown');
  });

  it('returns unknown for invalid URLs', () => {
    expect(detectPlatform('not-a-url')).toBe('unknown');
  });

  it('does not match claude.ai in query string', () => {
    expect(detectPlatform('https://evil.com/?r=claude.ai')).toBe('unknown');
  });
});

describe('estimateTokens', () => {
  it('estimates ~1 token per 4 chars', () => {
    expect(estimateTokens('hello')).toBe(2); // ceil(5/4)
    expect(estimateTokens('a'.repeat(400))).toBe(100);
  });

  it('returns 0 for empty string', () => {
    expect(estimateTokens('')).toBe(0);
  });
});
