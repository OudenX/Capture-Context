import type { ScrapeResultMessage } from '@capture-context/types';

// Content script — injected into LLM chat tabs to scrape conversation DOM (OUD-63)

const result: ScrapeResultMessage = {
  type: 'SCRAPE_RESULT',
  messages: [],
  platform: 'unknown',
};

export default result;
