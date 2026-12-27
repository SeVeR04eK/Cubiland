import type { TransProps } from '@lingui/react';
import { TransNoContext } from '@lingui/react/server';

import { i18n } from './i18n';

/**
 * What `<Trans>` of `@lingui/react/macro` becomes in the build. The language never
 * changes while the page is open, so nothing has to be passed down to it.
 */
export function Trans(props: TransProps) {
  return <TransNoContext {...props} lingui={{ i18n }} />;
}
