import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';

import { RecordTag } from '@/shared/ui';

/** Marks the fastest of all the user's solves wherever it is shown. */
export function PersonalBestBadge() {
  return (
    <RecordTag>
      <abbr title={t`Personal best`}>
        <Trans>PB</Trans>
      </abbr>
    </RecordTag>
  );
}
