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

  const scrapeResult = results[0]?.result as ScrapeResultMessage | undefined;
  if (!scrapeResult) throw new Error('Content script returned no result');

  // TODO: pass scrapeResult.messages to extraction engine (OUD-64)
  // TODO: write markdown to clipboard (OUD-67)
  // TODO: push to MCP server if configured (OUD-67)

  return { type: 'CAPTURE_SUCCESS', contextId: crypto.randomUUID() };
}
