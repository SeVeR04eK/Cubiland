import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { MonitorDown } from 'lucide-react';
import { useState } from 'react';

import { useInstall } from '@/shared/lib/installApp';
import { Button, Dialog } from '@/shared/ui';

import styles from './AccountMenu.module.css';

/** Puts Cubiland among the apps of the device, where the browser can do that. */
export function InstallItem() {
  const install = useInstall();
  const [explains, setExplains] = useState(false);
  if (!install) return null;

  return (
    <li>
      <button
        type="button"
        className={styles.item}
        onClick={() => (install === 'byHand' ? setExplains(true) : install.ask())}
      >
        <MonitorDown aria-hidden="true" size={20} className={styles.icon} />
        <Trans>Install the app</Trans>
      </button>
      <Dialog
        open={explains}
        onClose={() => setExplains(false)}
        title={t`Install the app`}
        description={t`Open the Share menu of your browser, then choose “Add to Home Screen”. Cubiland then opens from its icon, like any other app.`}
        actions={
          <Button kind="secondary" onClick={() => setExplains(false)}>
            <Trans>Close</Trans>
          </Button>
        }
      />
    </li>
  );
}
