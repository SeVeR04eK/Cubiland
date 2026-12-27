import type { createBrowserRouter } from 'react-router';

import { apiRequest } from '@/services/api';

type Router = Pick<ReturnType<typeof createBrowserRouter>, 'state' | 'subscribe'>;

/** Long enough that a page which only leads on to another is not counted. */
const SETTLED_AFTER_MS = 1000;
/** The parameters that say which content a page shows. Others can belong to a user. */
const CONTENT_PARAMS = new Set([
  'answer',
  'average',
  'caseId',
  'courseId',
  'drill',
  'lessonId',
  'slug',
]);

/**
 * Tells the API which pages are opened, so that it can count them. It sends
 * nothing that says who opened them, and nothing at all when the browser asks not
 * to be tracked.
 */
export function countPageViews(router: Router): void {
  if (isTrackingRefused()) return;
  let referrer = otherSite(document.referrer);
  let latest: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const look = () => {
    const page = pageOf(router.state);
    if (page === latest) return;
    latest = page;
    clearTimeout(timer);
    if (page === undefined) return;
    timer = setTimeout(() => {
      // A visit that is not counted is no reason to disturb the visitor.
      apiRequest('/page-views', { method: 'POST', auth: false, body: { page, referrer } }).catch(
        () => {},
      );
      referrer = undefined;
    }, SETTLED_AFTER_MS);
  };
  look();
  router.subscribe(look);
}

function isTrackingRefused(): boolean {
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & {
    globalPrivacyControl?: boolean;
  };
  return globalPrivacyControl === true || doNotTrack === '1';
}

/** The path of a page, with the names of private parameters instead of their values. */
function pageOf({ matches }: Router['state']): string | undefined {
  const match = matches.at(-1);
  // No page has this address, so it could be anything.
  if (!match || match.route.path === '*') return undefined;
  // Who looks after the site is no visitor.
  if (match.pathname.startsWith('/admin')) return undefined;
  const names = new Map(
    Object.entries(match.params).map(([name, value]) => [
      value,
      CONTENT_PARAMS.has(name) ? value : `:${name}`,
    ]),
  );
  const parts = match.pathname.split('/').filter(Boolean);
  return `/${parts.map((part) => names.get(decodeURIComponent(part)) ?? part).join('/')}`;
}

function otherSite(address: string): string | undefined {
  if (!URL.canParse(address)) return undefined;
  const { hostname } = new URL(address);
  return hostname && hostname !== window.location.hostname ? hostname : undefined;
}
