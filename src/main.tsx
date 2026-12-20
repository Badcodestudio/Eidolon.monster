import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom';
import * as Sentry from '@sentry/react';
import { router } from '@/routes'; // This file is used to optimize user experience by automatically displaying the page from the top when switching routes. Do not delete it under any circumstances.
import './index.css'

// Error tracking: errors only, production only. No tracing, no session replay,
// no personal data. The DSN is a public ingest key by design (it can only send events).
if (import.meta.env.PROD) {
  Sentry.init({
    dsn: 'https://43dbc410f0cc86b2dc7383f6de5d60f8@o4512631175708672.ingest.us.sentry.io/4512631192879104',
    environment: 'production',
    sendDefaultPii: false,
    tracesSampleRate: 0,
    // React Router shows its own error page for render errors and only logs them
    // to the console, so capture console errors to see those in Sentry too.
    integrations: [Sentry.captureConsoleIntegration({ levels: ['error'] })],
  });

  // A tab left open across a deploy asks for an old hashed file that is gone.
  window.addEventListener('vite:preloadError', (event) => {
    const payload = (event as Event & { payload?: unknown }).payload;
    Sentry.captureException(payload ?? new Error('vite:preloadError'));
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
