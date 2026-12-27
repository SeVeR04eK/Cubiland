import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { Share2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { encode } from '@/shared/lib/pictureFile';
import { saveBlob } from '@/shared/lib/saveFile';
import { Button, Dialog, toast } from '@/shared/ui';

import { drawResult, type SharedResult, SIDE } from '../lib/resultPicture';
import styles from './ShareButton.module.css';

/** "cubiland-1-02.45.png": a colon is not allowed in the name of a file. */
const nameOf = ({ time }: SharedResult) => `cubiland-${time.replaceAll(':', '-')}.png`;

const asFile = async (canvas: HTMLCanvasElement, result: SharedResult) =>
  new File([await encode(canvas, 'image/png')], nameOf(result), { type: 'image/png' });

/** Not every browser can hand a picture to another app. */
const canShare = () =>
  navigator.canShare?.({ files: [new File([], 'x.png', { type: 'image/png' })] }) ?? false;

const canCopy = () => 'ClipboardItem' in window && Boolean(navigator.clipboard?.write);

/** Makes a picture of a result, to send it to someone or to keep it. */
export function ShareButton({ result }: { result: SharedResult }) {
  const [open, setOpen] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const share = useMutation({
    mutationFn: async () => {
      const files = [await asFile(canvasRef.current!, result)];
      try {
        await navigator.share({ files });
      } catch (error) {
        // The user has closed the list of apps.
        if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
      }
    },
  });
  const save = useMutation({
    mutationFn: async () => saveBlob(nameOf(result), await asFile(canvasRef.current!, result)),
  });
  const copy = useMutation({
    mutationFn: () =>
      // Safari allows it only if the picture is promised right after the click.
      navigator.clipboard.write([
        new ClipboardItem({ 'image/png': encode(canvasRef.current!, 'image/png') }),
      ]),
    onSuccess: () => toast.success(t`The picture is copied`),
  });
  const actions = [share, save, copy];

  function close() {
    setOpen(false);
    actions.forEach((action) => action.reset());
  }

  return (
    <>
      <Button
        kind="secondary"
        size="small"
        icon={<Share2 size={18} />}
        onClick={() => setOpen(true)}
      >
        <Trans>Share</Trans>
      </Button>
      <Dialog
        open={open}
        onClose={close}
        closeLabel={t`Close`}
        title={t`Share your result`}
        status={
          actions.some((action) => action.isError)
            ? { tone: 'error', message: t`That did not work. Try another way.` }
            : undefined
        }
        actions={
          <>
            {canShare() && (
              <Button
                loading={share.isPending}
                loadingLabel={t`Sharing`}
                onClick={() => share.mutate()}
              >
                <Trans>Share picture</Trans>
              </Button>
            )}
            <Button
              kind={canShare() ? 'secondary' : 'primary'}
              loading={save.isPending}
              loadingLabel={t`Saving`}
              onClick={() => save.mutate()}
            >
              <Trans>Save picture</Trans>
            </Button>
            {!canShare() && canCopy() && (
              <Button
                kind="secondary"
                loading={copy.isPending}
                loadingLabel={t`Copying`}
                onClick={() => copy.mutate()}
              >
                <Trans>Copy picture</Trans>
              </Button>
            )}
          </>
        }
      >
        <Picture canvasRef={canvasRef} result={result} />
      </Dialog>
    </>
  );
}

interface PictureProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  result: SharedResult;
}

/** What the user sees is exactly what is shared. */
function Picture({ canvasRef, result }: PictureProps) {
  useEffect(() => {
    void drawResult(canvasRef.current!, result);
  }, [canvasRef, result]);

  return (
    <canvas
      ref={canvasRef}
      width={SIDE}
      height={SIDE}
      role="img"
      aria-label={`${result.title}: ${result.time}, ${result.date}`}
      data-ground="mat"
      className={styles.picture}
    />
  );
}
