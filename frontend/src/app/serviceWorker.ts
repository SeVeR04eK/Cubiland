/**
 * Starts what keeps the files of the app on the device (service-worker/index.ts).
 * The dev server has no such files.
 */
export function startServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // After the page, which needs the connection first. Without it the app only
  // cannot open offline, so a browser that refuses is no error.
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}
