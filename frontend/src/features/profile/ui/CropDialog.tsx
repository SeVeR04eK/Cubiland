import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp } from 'lucide-react';
import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';

import type { CurrentUser } from '@/features/identity';
import { pictureFile } from '@/shared/lib/pictureFile';
import { Button, Dialog, IconButton } from '@/shared/ui';

import * as profileApi from '../api/profileApi';
import { type Crop, MAX_ZOOM, middleOf, moved, zoomed } from '../lib/pictureCrop';
import { pictureFailure } from '../lib/pictureFailure';
import styles from './CropDialog.module.css';

/** The size that the API stores. */
const SIDE = 384;
/** How far an arrow key moves the picture, as a part of the square. */
const STEP = 0.04;
const ARROWS: Record<string, readonly [right: number, down: number]> = {
  ArrowLeft: [-STEP, 0],
  ArrowRight: [STEP, 0],
  ArrowUp: [0, -STEP],
  ArrowDown: [0, STEP],
};
/** For those who can neither drag nor type. */
const BUTTONS = [
  { label: t`Move left`, arrow: 'ArrowLeft', icon: ArrowLeft },
  { label: t`Move up`, arrow: 'ArrowUp', icon: ArrowUp },
  { label: t`Move down`, arrow: 'ArrowDown', icon: ArrowDown },
  { label: t`Move right`, arrow: 'ArrowRight', icon: ArrowRight },
];

interface CropDialogProps {
  /** The chosen picture. The dialog is open as long as there is one. */
  picture: ImageBitmap | null;
  onClose: () => void;
  onSaved: (profile: CurrentUser) => void;
}

/** Lets the user choose the square of a picture that others will see. */
export function CropDialog({ picture, onClose, onSaved }: CropDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const saving = useMutation({
    mutationFn: async () => profileApi.uploadPicture(await pictureFile(canvasRef.current!)),
    onSuccess: onSaved,
  });

  function close() {
    if (saving.isPending) return;
    saving.reset();
    onClose();
  }

  return (
    <Dialog
      open={picture !== null}
      onClose={close}
      title={t`Choose what to show`}
      description={t`Drag the picture or use the arrows to move it.`}
      status={
        saving.isError
          ? { tone: 'error', message: pictureFailure(saving.error, 'saved') }
          : undefined
      }
      actions={
        <>
          <Button
            loading={saving.isPending}
            loadingLabel={t`Saving`}
            onClick={() => saving.mutate()}
          >
            <Trans>Save picture</Trans>
          </Button>
          <Button kind="secondary" disabled={saving.isPending} onClick={close}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
    >
      {picture && <CropArea picture={picture} canvasRef={canvasRef} disabled={saving.isPending} />}
    </Dialog>
  );
}

interface CropAreaProps {
  picture: ImageBitmap;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  disabled: boolean;
}

function CropArea({ picture, canvasRef, disabled }: CropAreaProps) {
  const [zoom, setZoom] = useState(1);
  const [crop, setCrop] = useState<Crop>(() => middleOf(picture));

  // What the user sees is exactly what is sent.
  useEffect(() => {
    const context = canvasRef.current?.getContext('2d');
    if (!context) return;
    context.clearRect(0, 0, SIDE, SIDE);
    context.imageSmoothingQuality = 'high';
    context.drawImage(picture, crop.x, crop.y, crop.side, crop.side, 0, 0, SIDE, SIDE);
  }, [canvasRef, picture, crop]);

  const move = (right: number, down: number) => {
    if (!disabled) setCrop((current) => moved(picture, current, right, down));
  };

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const canvas = event.currentTarget;
    if (!canvas.hasPointerCapture(event.pointerId)) return;
    move(event.movementX / canvas.clientWidth, event.movementY / canvas.clientHeight);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    move(...arrow);
  }

  const size = useId();

  return (
    <div className={styles.area}>
      <canvas
        ref={canvasRef}
        width={SIDE}
        height={SIDE}
        tabIndex={0}
        role="application"
        aria-label={t`The picture. The arrow keys move it.`}
        className={styles.picture}
        onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
        onPointerMove={handlePointerMove}
        onKeyDown={handleKeyDown}
      />
      <div className={styles.controls}>
        <label htmlFor={size}>
          <Trans>Size</Trans>
        </label>
        <input
          id={size}
          type="range"
          min={1}
          max={MAX_ZOOM}
          step={0.05}
          value={zoom}
          disabled={disabled}
          onChange={(event) => {
            const next = event.target.valueAsNumber;
            setZoom(next);
            setCrop((current) => zoomed(picture, current, next));
          }}
        />
        <div role="group" aria-label={t`Place`} className={styles.arrows}>
          {BUTTONS.map(({ label, arrow, icon: Icon }) => (
            <IconButton
              key={arrow}
              label={label}
              icon={<Icon size={20} />}
              variant="ghost"
              disabled={disabled}
              onClick={() => move(...ARROWS[arrow]!)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
