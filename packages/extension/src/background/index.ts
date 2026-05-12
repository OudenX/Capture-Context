import type {
  CaptureMessage,
  CaptureSuccessMessage,
  CaptureErrorMessage,
  ScrapeResultMessage,
} from '@capture-context/types';

// Service worker — orchestrates the full capture pipeline (OUD-67)
chrome.runtime.onMessage.addListener(
  (message: CaptureMessage, _sender, sendResponse) => {
    if (message.type !== 'CAPTURE') return false;

    handleCapture()
      .then((result: CaptureSuccessMessage) => sendResponse(result))
      .catch((err: unknown) => {
        const error: CaptureErrorMessage = {
          type: 'CAPTURE_ERROR',
          error: err instanceof Error ? err.message : 'Unknown error',
        };
        sendResponse(error);
      });

    return true; // keep message channel open for async response
  },
);

async function handleCapture(): Promise<CaptureSuccessMessage> {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new Error('No active tab found');

  const results = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ['src/content/index.js'],
  });

  const raw = results[0]?.result;
  if (
    !raw ||
    typeof raw !== 'object' ||
    (raw as { type?: string }).type !== 'SCRAPE_RESULT' ||
    !Array.isArray((raw as { messages?: unknown }).messages)
  ) {
    throw new Error('Content script returned invalid result');
  }
  const scrapeResult = raw as ScrapeResultMessage;
  void scrapeResult; // consumed by OUD-67 pipeline wiring

  // TODO: pass scrapeResult.messages to extraction engine (OUD-64)
  // TODO: write markdown to clipboard (OUD-67)
  // TODO: push to MCP server if configured (OUD-67)

  return { type: 'CAPTURE_SUCCESS', contextId: crypto.randomUUID() };
}
