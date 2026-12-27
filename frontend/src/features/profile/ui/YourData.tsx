import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { apiRequest, LATE_ANSWER_LIMIT_MS } from '@/services/api';
import { saveFile } from '@/shared/lib/saveFile';
import { Button, TextLink, toast } from '@/shared/ui';

import styles from './AccountPage.module.css';
import { DeleteAccountQuestion } from './DeleteAccountQuestion';

async function downloadData() {
  // Read as JSON, so that an answer that breaks off is not saved as a file.
  const data = await apiRequest<unknown>('/users/me/data', { timeout: LATE_ANSWER_LIMIT_MS });
  const day = new Date().toISOString().slice(0, 10);
  saveFile(`cubiland-data-${day}.json`, 'application/json', JSON.stringify(data, null, 2));
}

interface YourDataProps {
  /** Google has just confirmed that it is the owner who wants to delete the account. */
  isOwnerShown: boolean;
}

/** Everything that is kept about the user: as a file, or gone for good. */
export function YourData({ isOwnerShown }: YourDataProps) {
  const [deleting, setDeleting] = useState(isOwnerShown);
  const download = useMutation({
    mutationFn: downloadData,
    onError: () => {
      toast.error(t`Your data could not be downloaded`, {
        description: t`Try again in a few minutes.`,
      });
    },
  });

  return (
    <section aria-labelledby="your-data">
      <h2 id="your-data" className={styles.signOutHeading}>
        <Trans>Your data</Trans>
      </h2>
      <p className={styles.explanation}>
        <Trans>
          The file holds everything that we keep about you, such as your solves and lessons. What we
          do with it is explained under <TextLink to="/privacy">Privacy</TextLink>.
        </Trans>
      </p>
      <div className={styles.actions}>
        <Button
          kind="secondary"
          size="small"
          loading={download.isPending}
          loadingLabel={t`Downloading`}
          onClick={() => download.mutate()}
        >
          <Trans>Download your data</Trans>
        </Button>
        <Button kind="secondary" size="small" onClick={() => setDeleting(true)}>
          <Trans>Delete account</Trans>
        </Button>
      </div>
      <DeleteAccountQuestion
        open={deleting}
        isOwnerShown={isOwnerShown}
        onClose={() => setDeleting(false)}
      />
    </section>
  );
}
