import { type Params, useLocation, useMatches } from 'react-router';

/** What the frame around a page looks like on a phone. Set it as a route's handle. */
export interface PageFrame {
  /** A way back that stands in place of the logo. It can keep what is after the "?". */
  back?: {
    label: string | ((params: Params) => string);
    to: (params: Params, search: string) => string;
  };
  /** Pages that need the whole height, such as a lesson, have no tab bar. */
  tabBar?: boolean;
  /** Whether the account stands at the end of the top bar. */
  account?: boolean;
}

/** The frame of the current page: every route adds to those above it. */
export function usePageFrame() {
  const matches = useMatches();
  const { search } = useLocation();
  const frame: PageFrame = Object.assign(
    { tabBar: true, account: true },
    ...matches.map((match) => match.handle),
  );
  const params = matches.at(-1)?.params ?? {};
  return {
    tabBar: frame.tabBar,
    account: frame.account,
    back: frame.back && {
      label: typeof frame.back.label === 'string' ? frame.back.label : frame.back.label(params),
      to: frame.back.to(params, search),
    },
  };
}
