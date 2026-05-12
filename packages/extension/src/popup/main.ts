import type { CaptureMessage, CaptureSuccessMessage, CaptureErrorMessage } from '@capture-context/types';

const btn = document.querySelector<HTMLButtonElement>('#capture-btn')!;
const status = document.querySelector<HTMLDivElement>('#status')!;

btn.addEventListener('click', async () => {
  btn.disabled = true;
  setStatus('Capturing…', '');

  try {
    await chrome.tabs.query({ active: true, currentWindow: true });
    const message: CaptureMessage = { type: 'CAPTURE' };
    const response = (await chrome.runtime.sendMessage(message)) as
      | CaptureSuccessMessage
      | CaptureErrorMessage;

    if (response.type === 'CAPTURE_SUCCESS') {
      setStatus('Copied to clipboard!', 'success');
    } else {
      setStatus(response.error, 'error');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Capture failed';
    setStatus(msg, 'error');
  } finally {
    btn.disabled = false;
  }
});

function setStatus(message: string, type: '' | 'success' | 'error'): void {
  status.textContent = message;
  status.className = type;
}
