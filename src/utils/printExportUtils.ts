/**
 * Swift, non-hanging Print / Save PDF engine for clinical reports & 1-page patient handouts.
 * - Uses an isolated hidden iframe on desktop/Android so zero CSS leaks onto the live workspace.
 * - Uses a bounded image-decode timeout (max 800ms) so broken/hidden images can NEVER hang UI.
 * - Detects sandboxed/embedded frames that silently suppress `print()` and automatically falls
 *   back to downloading a print-ready A4 HTML file instead of freezing on "Preparing PDF...".
 */

export interface PrintOutcomeSignals {
  threw: boolean;
  sawBeforePrint: boolean;
  sawAfterPrint: boolean;
  elapsedMs: number;
  isEmbeddedFrame: boolean;
}

export type PrintOutcomeKind = 'printed' | 'blocked';

export function classifyPrintOutcome(signals: PrintOutcomeSignals): PrintOutcomeKind {
  if (signals.threw) return 'blocked';
  if (signals.sawBeforePrint || signals.sawAfterPrint) return 'printed';
  if (signals.isEmbeddedFrame && signals.elapsedMs < 250) return 'blocked';
  return 'printed';
}

export function isEmbeddedIframeContext(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top;
  } catch {
    return true;
  }
}

export function isIosOrIpadBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints ?? 0) > 1)
  );
}

/**
 * Reliable cross-browser file download helper (appends & detaches anchor for Safari/iPadOS).
 */
export function triggerBlobDownload(
  content: string,
  filename: string,
  mime = 'text/html;charset=utf-8'
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}

/**
 * Waits for visible non-empty images in a document/container with a strict timeout ceiling
 * so a stalled or empty image can never freeze the Print / Save PDF button.
 */
async function waitForImagesBounded(
  root: Document | HTMLElement,
  timeoutMs = 800
): Promise<void> {
  const imgs = Array.from(root.querySelectorAll('img')).filter((img) => {
    const src = img.getAttribute('src') || '';
    return src.trim().length > 0;
  });
  if (imgs.length === 0) return;

  const decodeAll = Promise.allSettled(
    imgs.map((img) => {
      if (img.complete && img.naturalWidth > 0) return Promise.resolve();
      if (typeof img.decode === 'function') {
        return img.decode().catch(() => undefined);
      }
      return new Promise<void>((resolve) => {
        const done = () => resolve();
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', done, { once: true });
      });
    })
  ).then(() => undefined);

  await Promise.race([
    decodeAll,
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

export interface PrintStandaloneHtmlOptions {
  /** Complete standalone HTML document (with <!DOCTYPE html>, <style>, @media print) */
  html: string;
  /** Fallback download filename when direct printing is blocked by an embedded sandbox */
  fallbackFilename: string;
  /** Optional pre-scoped inner HTML for the iOS Safari #inkd-print-sheet path */
  iosSheetBodyHtml?: string;
}

export interface PrintExecutionResult {
  status: 'printed' | 'fallback_downloaded' | 'error';
  message?: string;
}

/**
 * Prints a standalone HTML report swiftly and reliably without ever hanging the UI.
 */
export async function printStandaloneHtmlDocument(
  opts: PrintStandaloneHtmlOptions
): Promise<PrintExecutionResult> {
  const embedded = isEmbeddedIframeContext();

  // Path 1: iOS / iPadOS top-level Safari prints the top document most reliably via #inkd-print-sheet
  if (isIosOrIpadBrowser() && !embedded && opts.iosSheetBodyHtml) {
    const existing = document.getElementById('inkd-print-sheet');
    if (existing?.parentNode) existing.parentNode.removeChild(existing);

    const sheet = document.createElement('div');
    sheet.id = 'inkd-print-sheet';
    sheet.setAttribute('data-testid', 'inkd-print-sheet');
    sheet.innerHTML = opts.iosSheetBodyHtml;
    document.body.appendChild(sheet);

    await waitForImagesBounded(sheet, 800);
    await new Promise<void>((resolve) =>
      window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
    );

    let sawBeforePrint = false;
    let sawAfterPrint = false;
    let cleaned = false;
    const onBefore = () => {
      sawBeforePrint = true;
    };
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      window.removeEventListener('beforeprint', onBefore);
      window.removeEventListener('afterprint', cleanup);
      if (sheet.parentNode) sheet.parentNode.removeChild(sheet);
    };
    const onAfter = () => {
      sawAfterPrint = true;
      cleanup();
    };

    window.addEventListener('beforeprint', onBefore, { once: true });
    window.addEventListener('afterprint', onAfter, { once: true });
    // Keep sheet alive briefly for iOS print sheet rendering, then clean up automatically
    window.setTimeout(cleanup, 8000);

    const t0 = performance.now();
    let threw = false;
    try {
      window.print();
    } catch {
      threw = true;
    }
    const elapsedMs = performance.now() - t0;
    const outcome = classifyPrintOutcome({
      threw,
      sawBeforePrint,
      sawAfterPrint,
      elapsedMs,
      isEmbeddedFrame: embedded,
    });
    if (outcome === 'blocked') {
      cleanup();
      triggerBlobDownload(opts.html, opts.fallbackFilename, 'text/html;charset=utf-8');
      return {
        status: 'fallback_downloaded',
        message: 'Direct print unavailable — downloaded print-ready report (open & Save as PDF)',
      };
    }
    return { status: 'printed' };
  }

  // Path 2: Isolated hidden iframe with srcdoc (Desktop Chrome/Edge/Firefox/macOS Safari & Android)
  const existingFrame = document.getElementById('inkd-print-iframe');
  if (existingFrame?.parentNode) {
    existingFrame.parentNode.removeChild(existingFrame);
  }

  const iframe = document.createElement('iframe');
  iframe.id = 'inkd-print-iframe';
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '1px';
  iframe.style.height = '1px';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  const loadPromise = new Promise<void>((resolve) => {
    const done = () => resolve();
    iframe.addEventListener('load', done, { once: true });
    window.setTimeout(done, 1500);
  });

  iframe.srcdoc = opts.html;
  document.body.appendChild(iframe);
  await loadPromise;

  const frameWin = iframe.contentWindow;
  const frameDoc = iframe.contentDocument;
  if (!frameWin || !frameDoc) {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    triggerBlobDownload(opts.html, opts.fallbackFilename, 'text/html;charset=utf-8');
    return {
      status: 'fallback_downloaded',
      message: 'Downloaded print-ready report — open it and tap Print / Save PDF',
    };
  }

  await waitForImagesBounded(frameDoc, 800);
  await new Promise<void>((resolve) =>
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve()))
  );

  let sawBeforePrint = false;
  let sawAfterPrint = false;
  let cleaned = false;
  const onBefore = () => {
    sawBeforePrint = true;
  };
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      frameWin.removeEventListener('beforeprint', onBefore);
      frameWin.removeEventListener('afterprint', onAfter);
    } catch {
      // Ignore cross-frame teardown errors
    }
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  };
  const onAfter = () => {
    sawAfterPrint = true;
    window.setTimeout(cleanup, 150);
  };

  try {
    frameWin.addEventListener('beforeprint', onBefore, { once: true });
    frameWin.addEventListener('afterprint', onAfter, { once: true });
  } catch {
    // Some browsers restrict listener attachment
  }

  // Always schedule safe teardown so iframe never leaks in DOM
  window.setTimeout(cleanup, 6000);

  const t0 = performance.now();
  let threw = false;
  try {
    frameWin.focus();
    frameWin.print();
  } catch {
    threw = true;
  }
  const elapsedMs = performance.now() - t0;

  const outcome = classifyPrintOutcome({
    threw,
    sawBeforePrint,
    sawAfterPrint,
    elapsedMs,
    isEmbeddedFrame: embedded,
  });

  if (outcome === 'blocked') {
    cleanup();
    triggerBlobDownload(opts.html, opts.fallbackFilename, 'text/html;charset=utf-8');
    return {
      status: 'fallback_downloaded',
      message:
        'Print dialog is restricted in this preview window — downloaded a print-ready report (open & tap Print / Save PDF)',
    };
  }

  return { status: 'printed' };
}
