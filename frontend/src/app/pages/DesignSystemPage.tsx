import { Pencil, Plus, SkipForward } from 'lucide-react';
import { type CSSProperties, type ReactNode, useRef, useState } from 'react';

import { cubeStateFromMoves, SOLVED_CUBE } from '@/shared/lib/cubeState';
import { useSearchParams } from 'react-router';

import {
  Avatar,
  Button,
  Checkbox,
  Choice,
  Cube,
  CubeNet,
  Dialog,
  Filter,
  IconButton,
  LinkButton,
  PasswordField,
  RecordTag,
  Skeleton,
  StatusMessage,
  StickerFace,
  Switch,
  TextArea,
  TextField,
  toast,
  TurningCube,
  type TurningCubeHandle,
} from '@/shared/ui';

import styles from './DesignSystemPage.module.css';

const COLORS = [
  {
    ground: 'mat',
    names: ['ground', 'deep', 'raised', 'control', 'line', 'text', 'text-light', 'ink'].map(
      (name) => `--mat-${name}`,
    ),
  },
  {
    ground: 'sheet',
    names: [
      ...['ground', 'soft', 'line', 'border', 'text', 'ink'].map((name) => `--sheet-${name}`),
      ...['ground', 'hover', 'pressed', 'busy'].map((name) => `--action-${name}`),
      ...['azure', 'cobalt', 'sky'].map((name) => `--brand-${name}`),
      ...['record', 'ready', 'ready-light', 'stop', 'stop-light', 'stop-soft'].map(
        (name) => `--signal-${name}`,
      ),
    ],
  },
] as const;

/** What the controls show. The second set is the worst that real data does to them. */
const TEXTS = {
  normal: {
    action: 'Continue lesson',
    username: 'yiheng',
    email: 'yiheng@example',
    emailError: 'Enter a valid email address.',
    error: 'Unable to sign in. Check your details and try again.',
    sessions: ['All sessions', 'Evenings', 'School breaks'],
    options: ['Off', '15 s', '17 s'],
    record: 'PB',
    dialogTitle: 'Delete this solve?',
    dialog: '1:03.07, Evenings, today at 19:21. Your averages are worked out again without it.',
    message: 'Solve deleted',
  },
  worst: {
    action: 'Continue “Finishing the last layer: permuting the corners and the edges”',
    username: 'aleksandra_wisniewska_kowalczyk',
    email: 'bartholomew.fitzgerald@northwind-industries-holdings.example.com',
    emailError:
      'bartholomew.fitzgerald@northwind-industries-holdings.example.com already belongs to another account. Sign in, or use a different address.',
    error:
      'Too many attempts from this network. Wait 14 minutes and 59 seconds, then try again, or reset your password.',
    sessions: ['All sessions', 'J', 'Weekend_competition_practice_with_the_new_magnetic_cube'],
    options: ['Off', '15 seconds', '17 seconds', 'Until I start'],
    record: 'New personal best of 100',
    dialogTitle: 'Delete “Weekend_competition_practice_with_the_new_magnetic_cube”?',
    dialog:
      'The session and its 12,847 solves are deleted. Your statistics are worked out again without them. This cannot be undone.',
    message: '“Weekend_competition_practice_with_the_new_magnetic_cube” could not be renamed',
  },
};

const DATA_OPTIONS = [
  { value: 'normal', label: 'Normal data' },
  { value: 'worst', label: 'Worst case' },
] as const;

const TYPE_STYLES = [
  ['Lesson title', 'lesson-title'],
  ['Page title', 'page-title'],
  ['Section title', 'section-title'],
  ['Dialog title', 'dialog-title'],
  ['Row title', 'row-title'],
  ['Lead', 'lead'],
  ['Reading text', 'reading'],
  ['Label', 'label'],
  ['Small', 'small'],
  ['Tag', 'tag'],
] as const;

const FACES = ['R', 'U', 'F', 'L', 'D', 'B'];
const SCRAMBLED = cubeStateFromMoves(
  "U B' D' R2 L' B' D L' U F B2 D2 B L2 F D2 F R2 B U2 F'",
  SOLVED_CUBE,
);

function Sample({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={styles.sample}>
      <span className={styles.name}>{name}</span>
      {children}
    </div>
  );
}

/**
 * Development-only gallery of the shared UI components and their states, for
 * comparing them with the Foundations, Controls and Dialogs boards of the
 * design. Not routed in production.
 */
export function DesignSystemPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const data = searchParams.get('data') === 'worst' ? 'worst' : 'normal';
  const texts = TEXTS[data];
  const [dialogOpen, setDialogOpen] = useState(false);
  const [inspection, setInspection] = useState(1);
  const [alerts, setAlerts] = useState(true);
  const [isShown, setIsShown] = useState(true);
  const [session, setSession] = useState(1);
  const [saving, setSaving] = useState(false);
  const cubeRef = useRef<TurningCubeHandle>(null);

  return (
    <main>
      <h1 className="visually-hidden">Design system</h1>
      <Choice
        label="Data"
        options={DATA_OPTIONS}
        value={data}
        onChange={(value) => setSearchParams({ data: value }, { replace: true })}
        className={styles.data}
      />

      {COLORS.map(({ ground, names }) => (
        <section key={ground} data-ground={ground} className={styles.section}>
          <h2>{ground === 'mat' ? 'Colours of the mat' : 'Colours of the sheet'}</h2>
          <ul className={styles.colors}>
            {names.map((name) => (
              <li key={name}>
                <span
                  className={styles.swatch}
                  style={{ '--swatch': `var(${name})` } as CSSProperties}
                />
                {name.slice(2)}
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section data-ground="sheet" className={styles.section}>
        <h2>Text styles</h2>
        {TYPE_STYLES.map(([name, token]) => (
          <p
            key={token}
            style={{
              font: `var(--type-${token})`,
              letterSpacing: `var(--tracking-${token}, 0)`,
            }}
          >
            {name}
          </p>
        ))}
      </section>

      <section data-ground="sheet" className={styles.section}>
        <h2>Controls on the sheet</h2>
        <div className={styles.row}>
          <Sample name="Main action">
            <Button>{texts.action}</Button>
          </Sample>
          <Sample name="Second action">
            <Button kind="secondary">Cancel</Button>
          </Sample>
          <Sample name="Deletes">
            <Button kind="destructive">Delete solve</Button>
          </Sample>
          <Sample name="Not yet possible">
            <Button disabled>Send it again in 0:45</Button>
          </Sample>
          <Sample name="Working">
            <Button
              loading={saving}
              loadingLabel="Saving"
              onClick={() => {
                setSaving(true);
                setTimeout(() => setSaving(false), 1500);
              }}
            >
              Save changes
            </Button>
          </Sample>
          <Sample name="Small">
            <Button size="small">Continue</Button>
          </Sample>
          <Sample name="Link">
            <LinkButton>Solve history</LinkButton>
          </Sample>
        </div>
        <div className={styles.fields}>
          <TextField
            label="Username"
            key={texts.username}
            defaultValue={texts.username}
            hint="3 to 30 letters, digits or underscores."
          />
          <TextField
            label="Email"
            key={texts.email}
            defaultValue={texts.email}
            error={texts.emailError}
          />
          <PasswordField
            label="Password"
            defaultValue="speedcubing"
            link={<LinkButton>Forgot password?</LinkButton>}
          />
          <TextArea label="About you" count="0 of 500" />
        </div>
        <StatusMessage tone="error" boxed>
          {texts.error}
        </StatusMessage>
        <div className={styles.row}>
          <Sample name="Choice">
            <Choice
              label="Inspection"
              options={texts.options.map((label, value) => ({ value, label }))}
              value={inspection}
              onChange={setInspection}
            />
          </Sample>
          <Sample name="On and off">
            <Switch label="On and off" checked={alerts} onChange={setAlerts} />
          </Sample>
          <Sample name="Included or not">
            <Checkbox checked={isShown} onChange={setIsShown}>
              Ao12
            </Checkbox>
          </Sample>
          <Sample name="Record">
            <span className={styles.inline}>
              <RecordTag>{texts.record}</RecordTag>
              <RecordTag>New today</RecordTag>
            </span>
          </Sample>
          <Sample name="Loading">
            <Skeleton width={150} />
          </Sample>
        </div>
      </section>

      <section data-ground="mat" className={styles.section}>
        <h2>Controls on the mat</h2>
        <div className={styles.row}>
          <Sample name="Main action">
            <Button>{texts.action}</Button>
          </Sample>
          <Sample name="Second action">
            <Button kind="secondary">Time a solve</Button>
          </Sample>
          <Sample name="Third">
            <Button kind="outline">Try it on the timer</Button>
          </Sample>
          <Sample name="With an icon">
            <Button kind="secondary" size="small" icon={<SkipForward size={18} />}>
              Next scramble
            </Button>
          </Sample>
          <Sample name="Link">
            <LinkButton>See solves</LinkButton>
          </Sample>
          <Sample name="Only an icon">
            <span className={styles.inline}>
              <IconButton label="Add" icon={<Plus size={20} />} />
              <IconButton label="Rename" variant="ghost" icon={<Pencil size={18} />} />
            </span>
          </Sample>
          <Sample name="Filter">
            <span className={styles.inline}>
              {texts.sessions.map((name, index) => (
                <Filter key={name} selected={session === index} onSelect={() => setSession(index)}>
                  {name}
                </Filter>
              ))}
            </span>
          </Sample>
        </div>
      </section>

      <section data-ground="sheet" className={styles.section}>
        <h2>Messages and dialogs</h2>
        <div className={styles.row}>
          <Button
            kind="secondary"
            onClick={() =>
              toast.success(texts.message, {
                action: { label: 'Undo', onSelect: () => toast.info('The solve is back') },
              })
            }
          >
            Success
          </Button>
          <Button
            kind="secondary"
            onClick={() =>
              toast.error('The settings could not be saved', {
                action: { label: 'Try again', onSelect: () => toast.success('Settings saved') },
              })
            }
          >
            Error
          </Button>
          <Button kind="secondary" onClick={() => setDialogOpen(true)}>
            Dialog
          </Button>
        </div>
        <Dialog
          open={dialogOpen}
          onClose={() => setDialogOpen(false)}
          title={texts.dialogTitle}
          description={texts.dialog}
          actions={
            <>
              <Button kind="destructive" size="small" onClick={() => setDialogOpen(false)}>
                Delete solve
              </Button>
              <Button kind="secondary" size="small" onClick={() => setDialogOpen(false)}>
                Keep it
              </Button>
            </>
          }
        />
      </section>

      <section data-ground="mat" className={styles.section}>
        <h2>Cubes</h2>
        <div className={styles.cubes}>
          <TurningCube ref={cubeRef} initial={{ state: SOLVED_CUBE }} shadow width={380} />
          <div className={styles.moves}>
            {FACES.flatMap((face) => [face, `${face}'`, `${face}2`]).map((move) => (
              <Button
                key={move}
                kind="secondary"
                size="small"
                onClick={() => cubeRef.current?.turn(move)}
              >
                {move}
              </Button>
            ))}
            <Button
              kind="outline"
              size="small"
              onClick={() => cubeRef.current?.show({ state: SOLVED_CUBE })}
            >
              Solve
            </Button>
          </div>
          <Cube state={SCRAMBLED} width={147} />
          <Cube state={SOLVED_CUBE} move="R" progress={0.33} arrow width={147} />
          <CubeNet state={SCRAMBLED} className={styles.net} />
          <StickerFace
            size={104}
            colors={Array.from({ length: 9 }, (_, index) =>
              index < 2 ? 'var(--brand-azure)' : index === 2 ? '#fff' : 'var(--mat-control)',
            )}
          />
          <Avatar name="Yiheng" size={96} />
        </div>
      </section>
    </main>
  );
}
