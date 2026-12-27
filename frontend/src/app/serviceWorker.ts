/**
 * Starts what keeps the files of the app on the device (service-worker/index.ts).
 * The dev server has no such files.
 */
export function startServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  // Without it the app only cannot open offline, so a browser that refuses is no error.
  const register = () => void navigator.serviceWorker.register('/sw.js').catch(() => {});
  // After the page, which needs the connection first. The app waits for its language, so
  // the page has often been loaded before.
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}
