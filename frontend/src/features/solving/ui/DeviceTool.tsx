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
          {kind ? 'Connected' : 'Connect'}{' '}
          <span className="visually-hidden">{kind ?? 'a timer or a cube'}</span>
        </span>
      </button>
      <DeviceDialog puzzle={puzzle} open={isOpen} onClose={() => setOpen(false)} />
    </>
  );
}
