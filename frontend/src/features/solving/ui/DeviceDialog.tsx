import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { type FormEvent, useId, useState } from 'react';

import { cx } from '@/shared/lib/cx';
import { type Puzzle, puzzleName, USUAL_PUZZLE } from '@/shared/lib/puzzles';
import { Button, Dialog, TextField } from '@/shared/ui';

import { parseAddress } from '../lib/cubeAddresses';
import { disconnectDevice, resetCube, useConnectedDevice } from '../model/connectedDevice';
import { useConnecting } from '../model/useConnecting';
import styles from './DeviceDialog.module.css';

interface DeviceDialogProps {
  /** The cube of the session. */
  puzzle: Puzzle;
  open: boolean;
  onClose: () => void;
}

/** Connects a timer or a cube with Bluetooth, and shows the one that is connected. */
export function DeviceDialog({ puzzle, open, onClose }: DeviceDialogProps) {
  const { kind, name, battery } = useConnectedDevice();
  const { pending, lastTried, failure, connect, giveAddress, leave } = useConnecting(onClose);
  const formId = useId();
  const isOther = puzzle !== USUAL_PUZZLE;

  function close() {
    leave();
    onClose();
  }

  if (giveAddress) {
    return (
      <Dialog
        open={open}
        onClose={close}
        title={t`What is the address of your cube?`}
        description={t`Its messages are encrypted with its Bluetooth address, which your browser keeps from websites. It is saved only in this browser.`}
        actions={
          <>
            <Button type="submit" form={formId}>
              <Trans>Connect cube</Trans>
            </Button>
            <Button kind="secondary" onClick={() => giveAddress(null)}>
              <Trans>Back</Trans>
            </Button>
          </>
        }
        className={styles.dialog}
      >
        <AddressForm id={formId} onAddress={giveAddress} />
      </Dialog>
    );
  }

  if (kind) {
    return (
      <Dialog
        open={open}
        onClose={close}
        title={kind === 'timer' ? t`Your timer is connected` : t`Your cube is connected`}
        description={battery === null ? name : t`${name}, battery at ${battery}%`}
        actions={
          <>
            <Button onClick={close}>
              <Trans>Close</Trans>
            </Button>
            <Button
              kind="secondary"
              onClick={() => {
                close();
                disconnectDevice();
              }}
            >
              <Trans>Disconnect</Trans>
            </Button>
          </>
        }
        className={styles.dialog}
      >
        {kind === 'cube' && <CubeState isOther={isOther} puzzle={puzzle} />}
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t`Connect a timer or a cube`}
      description={t`Switch it on and keep it near. Your browser then asks which one to connect.`}
      status={failure ? { tone: 'error', message: failure } : undefined}
      actions={
        <Button kind="secondary" onClick={close}>
          <Trans>Close</Trans>
        </Button>
      }
      className={styles.dialog}
    >
      <ul className={styles.devices}>
        <li className={styles.device}>
          <div>
            <h3 className={styles.name}>
              <Trans>Timer</Trans>
            </h3>
            <p className={styles.text}>
              <Trans>The GAN Smart Timer and the GAN Halo start and stop the clock.</Trans>
            </p>
          </div>
          <Button
            kind="secondary"
            size="small"
            loading={pending === 'timer'}
            loadingLabel={t`Connecting`}
            aria-disabled={pending === 'cube'}
            onClick={() => void connect('timer')}
          >
            <Trans>Connect timer</Trans>
          </Button>
        </li>
        <li className={styles.device}>
          <div>
            <h3 className={styles.name}>
              <Trans>Cube</Trans>
            </h3>
            <p className={styles.text}>
              <Trans>
                Smart cubes of GAN, Monster Go and MoYu AI start the clock with your first turn and
                stop it when they are solved.
              </Trans>{' '}
              {isOther &&
                t`They are 3×3×3 cubes, so in this session for the ${puzzleName(puzzle)} they do nothing.`}
            </p>
          </div>
          <Button
            kind="secondary"
            size="small"
            loading={pending === 'cube'}
            loadingLabel={t`Connecting`}
            aria-disabled={pending === 'timer'}
            // After the question for its address.
            autoFocus={lastTried === 'cube'}
            onClick={() => void connect('cube')}
          >
            <Trans>Connect cube</Trans>
          </Button>
        </li>
      </ul>
    </Dialog>
  );
}

function CubeState({ puzzle, isOther }: { puzzle: Puzzle; isOther: boolean }) {
  const [hasFailed, setFailed] = useState(false);
  const [isReset, setReset] = useState(false);

  async function reset() {
    setFailed(false);
    try {
      await resetCube();
      setReset(true);
    } catch {
      setFailed(true);
    }
  }

  if (isOther) {
    return (
      <p className={cx(styles.text, styles.about)}>
        <Trans>
          This session is for the {puzzleName(puzzle)}, so your cube does not start the clock here.
        </Trans>
      </p>
    );
  }
  return (
    <>
      <p className={cx(styles.text, styles.about)}>
        <Trans>Does the scramble not follow your turns? Solve your cube, then say so here.</Trans>
      </p>
      <Button kind="secondary" size="small" className={styles.reset} onClick={() => void reset()}>
        <Trans>My cube is solved</Trans>
      </Button>
      <p role="status" className={styles.answer}>
        {isReset && !hasFailed && t`The scramble begins with a solved cube again.`}
        {hasFailed && t`Your cube did not answer. Try again.`}
      </p>
    </>
  );
}

interface AddressFormProps {
  id: string;
  onAddress: (address: string) => void;
}

function AddressForm({ id, onAddress }: AddressFormProps) {
  const [text, setText] = useState('');
  const [error, setError] = useState<string>();

  function submit(event: FormEvent) {
    event.preventDefault();
    const address = parseAddress(text);
    if (address) onAddress(address);
    else setError(t`An address has 12 digits from 0 to 9 and A to F.`);
  }

  return (
    <form id={id} noValidate className={styles.form} onSubmit={submit}>
      <TextField
        autoFocus
        label={t`Bluetooth address`}
        placeholder="AB:12:34:5D:34:12"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={text}
        error={error}
        onChange={(event) => {
          setText(event.target.value);
          setError(undefined);
        }}
      />
      <div className={styles.text}>
        <p>
          <Trans>
            In Chrome on Windows and Android, open{' '}
            <span className={styles.address}>chrome://bluetooth-internals/#devices</span> in a new
            tab and start a scan. The address stands beside the name of your cube.
          </Trans>
        </p>
        <p>
          <Trans>
            On a Mac, press “Inspect” beside your cube on that page. Then hold Option and click the
            Bluetooth symbol in the menu bar.
          </Trans>
        </p>
      </div>
    </form>
  );
}
