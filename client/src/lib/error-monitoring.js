const dsn = String(import.meta.env.VITE_SENTRY_DSN || '').trim();
let sentryClient = null;

export function initErrorMonitoring() {
  if (!dsn || sentryClient) return sentryClient;
  sentryClient = import('@sentry/react')
    .then((Sentry) => {
      Sentry.init({
        dsn,
        environment: import.meta.env.VITE_SENTRY_ENVIRONMENT || import.meta.env.MODE,
        release: import.meta.env.VITE_SENTRY_RELEASE || undefined,
        sendDefaultPii: false,
        tracesSampleRate: Math.max(
          0,
          Math.min(1, Number(import.meta.env.VITE_SENTRY_TRACES_SAMPLE_RATE || 0.05))
        )
      });
      return Sentry;
    })
    .catch((error) => {
      console.warn('Sentry kunde inte startas:', error.message);
      return null;
    });
  return sentryClient;
}

export function captureClientError(error, context = {}) {
  const client = initErrorMonitoring();
  if (!client) return;
  void client.then((Sentry) => {
    if (!Sentry) return;
    Sentry.withScope((scope) => {
      for (const [key, value] of Object.entries(context)) {
        scope.setExtra(key, value);
      }
      Sentry.captureException(error instanceof Error ? error : new Error(String(error)));
    });
  });
}
