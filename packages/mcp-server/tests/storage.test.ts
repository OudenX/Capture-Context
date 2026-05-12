import { describe, expect, it } from 'vitest';
import type { CapturedContext } from '@capture-context/types';

describe('CapturedContext type', () => {
  it('accepts a valid context object', () => {
    const ctx: CapturedContext = {
      id: 'test-id',
      source: 'claude',
      capturedAt: new Date().toISOString(),
      method: 'rule-based',
      totalMessages: 10,
      extractedMessages: 5,
      markdown: '# Captured Context',
    };
    expect(ctx.source).toBe('claude');
    expect(ctx.method).toBe('rule-based');
  });
});
