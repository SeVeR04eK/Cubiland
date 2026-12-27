import { plural, t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useMutation } from '@tanstack/react-query';
import { useRef, useState } from 'react';

import { fetchAllSolves, type SolveSession } from '@/features/solving';
import { saveFile } from '@/shared/lib/saveFile';
import { Button, Choice, Dialog } from '@/shared/ui';

import { bySession, toCsTimer, toCsv } from '../lib/exportFiles';
import styles from './ExportDialog.module.css';

type Format = 'csv' | 'cstimer';

const FORMATS: { value: Format; label: string }[] = [
  { value: 'csv', label: t`Spreadsheet` },
  { value: 'cstimer', label: 'csTimer' },
];

const ABOUT: Record<Format, string> = {
  csv: t`A .csv file with a line for each solve, for Excel, Google Sheets and others.`,
  cstimer: t`A .txt file that csTimer and many other timers can read. csTimer replaces its own solves and settings with those in the file.`,
};

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
  sessions: SolveSession[];
  /** The one that the page shows; undefined for all. */
  session: SolveSession | undefined;
}

/** Saves the solves that the page is about as a file for another program. */
export function ExportDialog({ open, onClose, sessions, session }: ExportDialogProps) {
  const [format, setFormat] = useState<Format>('csv');
  const running = useRef<AbortController>(null);
  const saving = useMutation({
    mutationFn: async () => {
      const { signal } = (running.current = new AbortController());
      const solves = bySession(await fetchAllSolves(session?.id ?? null, signal), sessions);
      const name = `cubiland-solves-${new Date().toLocaleDateString('sv-SE')}`;
      if (format === 'csv') saveFile(`${name}.csv`, 'text/csv', toCsv(solves));
      else saveFile(`${name}.txt`, 'text/plain', toCsTimer(solves));
    },
    onSuccess: onClose,
  });
  const count = (session ? [session] : sessions).reduce(
    (sum, { solve_count }) => sum + solve_count,
    0,
  );

  function close() {
    running.current?.abort();
    saving.reset();
    onClose();
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t`Export solves`}
      description={whatIsExported(count, session?.name, sessions.length === 1)}
      status={
        saving.isError
          ? { tone: 'error', message: t`Your solves could not be loaded. Try again.` }
          : undefined
      }
      actions={
        <>
          <Button
            loading={saving.isPending}
            loadingLabel={t`Preparing`}
            onClick={() => saving.mutate()}
          >
            <Trans>Download</Trans>
          </Button>
          <Button kind="secondary" onClick={close}>
            <Trans>Cancel</Trans>
          </Button>
        </>
      }
    >
      <Choice
        label={t`File for`}
        options={FORMATS}
        value={format}
        onChange={setFormat}
        describedBy="about-the-file"
        className={styles.format}
      />
      <p id="about-the-file" className={styles.about}>
        {ABOUT[format]}
      </p>
    </Dialog>
  );
}

function whatIsExported(count: number, session: string | undefined, isOnlyOne: boolean): string {
  if (session !== undefined) {
    return plural(count, {
      one: `# solve of the session “${session}”.`,
      other: `# solves of the session “${session}”.`,
    });
  }
  return isOnlyOne
    ? plural(count, { one: '# solve of your session.', other: '# solves of your session.' })
    : plural(count, {
        one: '# solve of all your sessions.',
        other: '# solves of all your sessions.',
      });
}
