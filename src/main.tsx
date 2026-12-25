import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { UiPreferencesProvider } from './components/UiPreferencesContext.tsx';
import './index.css';

// Ultra-fast mobile QR capture entry:
// When opened from a scanned QR code (?capture=<token>&s=<slot>), load ONLY the tiny
// MobileCapturePage chunk and skip downloading App.tsx & all 4 desktop studios completely.
const searchParams =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search)
    : null;
const captureToken = searchParams?.get('capture')?.trim() || '';
const captureSlotHint = searchParams?.get('s')?.trim() || undefined;

const LazyMobileCapturePage = lazy(() =>
  import('./components/MobileCapturePage.tsx').then((m) => ({
    default: m.MobileCapturePage,
  }))
);

const LazyApp = lazy(() => import('./App.tsx'));

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {captureToken ? (
      <Suspense
        fallback={
          <div className="min-h-[100dvh] bg-slate-950 text-slate-200 flex items-center justify-center text-sm font-medium">
            Opening Camera Link…
          </div>
        }
      >
        <LazyMobileCapturePage tokenId={captureToken} slotHint={captureSlotHint} />
      </Suspense>
    ) : (
      <UiPreferencesProvider>
        <Suspense
          fallback={
            <div className="min-h-[100dvh] bg-[#f8fafc] dark:bg-[#050810] text-slate-600 dark:text-slate-300 flex items-center justify-center text-sm font-medium">
              Loading inKD Clinical Studio…
            </div>
          }
        >
          <LazyApp />
        </Suspense>
      </UiPreferencesProvider>
    )}
  </ErrorBoundary>
);
