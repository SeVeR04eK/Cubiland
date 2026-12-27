import { Trans } from '@lingui/react/macro';
import { Bluetooth, BluetoothConnected } from 'lucide-react';
import { useState } from 'react';

import { useFeature } from '@/services/features';
import type { Puzzle } from '@/shared/lib/puzzles';

import { canUseBluetooth, prepareBluetooth } from '../lib/bluetooth';
import { useConnectedDevice } from '../model/connectedDevice';
import { DeviceDialog } from './DeviceDialog';
import styles from './Scramble.module.css';

/** Connects a timer or a cube. Browsers that cannot do it show nothing. */
export function DeviceTool({ puzzle }: { puzzle: Puzzle }) {
  return canUseBluetooth() ? <Tool puzzle={puzzle} /> : null;
}

function Tool({ puzzle }: { puzzle: Puzzle }) {
  const isOffered = useFeature('bluetooth');
  const kind = useConnectedDevice((state) => state.kind);
  const [isOpen, setOpen] = useState(false);
  // One that is connected can be disconnected, also while the server does not answer.
  if (!isOffered && !kind) return null;

  return (
    <>
      <button
        type="button"
        className={styles.tool}
        onClick={() => {
          prepareBluetooth();
          setOpen(true);
        }}
      >
        {kind ? (
          <BluetoothConnected aria-hidden="true" size={18} className={styles.connected} />
        ) : (
          <Bluetooth aria-hidden="true" size={18} />
        )}
        <span>
          {kind === 'timer' && (
            <Trans>
              Connected <span className="visually-hidden">timer</span>
            </Trans>
          )}
          {kind === 'cube' && (
            <Trans>
              Connected <span className="visually-hidden">cube</span>
            </Trans>
          )}
          {!kind && (
            <Trans>
              Connect <span className="visually-hidden">a timer or a cube</span>
            </Trans>
          )}
        </span>
      </button>
      <DeviceDialog puzzle={puzzle} open={isOpen} onClose={() => setOpen(false)} />
    </>
  );
}
