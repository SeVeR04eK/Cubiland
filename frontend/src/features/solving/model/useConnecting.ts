import { t } from '@lingui/core/macro';
import { useEffect, useRef, useState } from 'react';

import { isBluetoothOn, NoAddressError, UnreadableDeviceError } from '../lib/bluetooth';
import { addCube, addTimer, type DeviceKind } from './connectedDevice';

type AnswerAddress = (address: string | null) => void;

/** Connects a timer or a cube, step by step, for the dialog that asks which one. */
export function useConnecting(onConnected: () => void) {
  const [pending, setPending] = useState<DeviceKind | null>(null);
  const [lastTried, setLastTried] = useState<DeviceKind | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  /** While the address of the cube has to be typed. */
  const [isAsked, setIsAsked] = useState(false);
  const answer = useRef<AnswerAddress>(null);
  const hasLeft = useRef(false);

  const askAddress = () =>
    new Promise<string | null>((resolve) => {
      if (hasLeft.current) return resolve(null);
      answer.current = resolve;
      setIsAsked(true);
    });

  function giveAddress(address: string | null) {
    setIsAsked(false);
    answer.current?.(address);
  }

  // Also when another page opens, or the cube would stay connected and wait.
  useEffect(
    () => () => {
      hasLeft.current = true;
      answer.current?.(null);
    },
    [],
  );

  async function connect(kind: DeviceKind) {
    if (pending) return;
    hasLeft.current = false;
    setPending(kind);
    setLastTried(kind);
    setFailure(null);
    try {
      await (kind === 'timer' ? addTimer() : addCube(askAddress));
      onConnected();
    } catch (error) {
      setFailure(await reasonFor(error, kind));
    }
    setPending(null);
  }

  return {
    pending,
    lastTried,
    failure,
    connect,
    giveAddress: isAsked ? giveAddress : undefined,
    /** Whoever closes the dialog does not want to answer any more. */
    leave() {
      hasLeft.current = true;
      setFailure(null);
      setLastTried(null);
      giveAddress(null);
    },
  };
}

/** What to tell the user; null if they have stopped it themselves. */
async function reasonFor(error: unknown, kind: DeviceKind): Promise<string | null> {
  if (error instanceof NoAddressError) return null;
  if (error instanceof UnreadableDeviceError) {
    return t`The cube was found, but its messages cannot be read. Check its address and try again.`;
  }
  // The browser says the same when it has no Bluetooth and when the user has chosen nothing.
  if (error instanceof DOMException && error.name === 'NotFoundError') {
    const isOn = await isBluetoothOn().catch(() => true);
    return isOn ? null : t`Bluetooth is switched off, or this device has none.`;
  }
  return kind === 'timer'
    ? t`The timer did not answer. Switch it on, keep it near and close other apps that use it.`
    : t`The cube did not answer. Switch it on, keep it near and close other apps that use it.`;
}
