import { Menu, Settings, Timer, Trophy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorState,
  IconButton,
  LoadingState,
  PasswordField,
  SuccessState,
  TextArea,
  TextField,
  toast,
} from '@/shared/ui';

import styles from './DesignSystemPage.module.css';

const swatches = [
  ['Canvas', '--color-canvas'],
  ['Surface base', '--color-surface-base'],
  ['Surface raised', '--color-surface-raised'],
  ['Surface interactive', '--color-surface-interactive'],
  ['Border control', '--color-border-control'],
  ['Text primary', '--color-text-primary'],
  ['Text secondary', '--color-text-secondary'],
  ['Text muted', '--color-text-muted'],
  ['Action', '--color-action'],
  ['Link and focus', '--color-link'],
  ['Achievement', '--color-achievement'],
  ['Success', '--color-success'],
  ['Warning', '--color-warning'],
  ['Danger', '--color-danger'],
] as const;

const typeStyles = [
  ['H1 · 24/30', '--text-h1'],
  ['H2 · 18/24', '--text-h2'],
  ['Label · 14/20', '--text-label'],
  ['Body · 14/20', '--text-body'],
  ['Caption · 12/16', '--text-caption'],
  ['Scramble · 14/22', '--text-scramble'],
  ['Overline · 12/16', '--text-overline'],
] as const;

const buttonKinds = ['primary', 'secondary', 'outline', 'achievement', 'destructive'] as const;

/**
 * Development-only gallery of the shared UI components and their states,
 * for comparing them with the Figma design system. Not routed in production.
 */
export function DesignSystemPage() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogLoading, setDialogLoading] = useState(false);
  const [toggled, setToggled] = useState(true);
  const confirmTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(confirmTimer.current), []);

  function confirmDialog() {
    setDialogLoading(true);
    confirmTimer.current = setTimeout(() => {
      confirmTimer.current = undefined;
      setDialogLoading(false);
      setDialogOpen(false);
      toast.success('Changes saved', { description: 'The dialog closed after confirming.' });
    }, 1200);
  }

  function closeDialog() {
    // Closing cancels a pending confirmation, so a reopened dialog starts fresh.
    clearTimeout(confirmTimer.current);
    confirmTimer.current = undefined;
    setDialogLoading(false);
    setDialogOpen(false);
  }

  return (
    <main className={styles.page}>
      <header className={styles.intro}>
        <h1>Design system</h1>
        <p>Shared components and their states. Visible in development only.</p>
      </header>

      <section className={styles.section} aria-labelledby="colors">
        <h2 id="colors">Colours</h2>
        <div className={styles.swatches}>
          {swatches.map(([name, token]) => (
            <div key={token} className={styles.swatch}>
              <div className={styles.swatchColor} style={{ backgroundColor: `var(${token})` }} />
              <span>{name}</span>
              <code>{token}</code>
            </div>
          ))}
        </div>
      </section>

      <section className={styles.section} aria-labelledby="typography">
        <h2 id="typography">Typography</h2>
        {typeStyles.map(([label, token]) => (
          <p key={token} className={styles.typeSample}>
            <span className={styles.typeLabel}>{label}</span>
            <span style={{ font: `var(${token})` }}>Build your next personal best.</span>
          </p>
        ))}
      </section>

      <section className={styles.section} aria-labelledby="buttons">
        <h2 id="buttons">Buttons</h2>
        {buttonKinds.map((kind) => (
          <div key={kind} className={styles.row}>
            <Button kind={kind}>Continue</Button>
            <Button kind={kind} icon={<Trophy size={20} />}>
              With icon
            </Button>
            <Button kind={kind} loading>
              Continue
            </Button>
            <Button kind={kind} disabled>
              Continue
            </Button>
          </div>
        ))}
        <div className={styles.row}>
          <IconButton label="Settings" icon={<Settings />} />
          <IconButton
            label="Timer"
            icon={<Timer />}
            pressed={toggled}
            onClick={() => setToggled((value) => !value)}
          />
          <IconButton label="Settings" icon={<Settings />} variant="ghost" />
          <IconButton label="Open navigation" icon={<Menu size={20} />} variant="outline" />
          <IconButton label="Settings" icon={<Settings />} disabled />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="inputs">
        <h2 id="inputs">Inputs</h2>
        <div className={styles.grid}>
          <TextField label="Algorithm" defaultValue="T-perm" hint="Choose an algorithm." />
          <TextField label="Email" type="email" placeholder="you@example.com" />
          <PasswordField label="Password" placeholder="Enter your password" />
          <TextField label="Algorithm" defaultValue="T-perm" error="Check this value." />
          <TextField label="Algorithm" defaultValue="T-perm" success="Value accepted." />
          <TextField label="Algorithm" defaultValue="T-perm" validating />
          <TextField label="Algorithm" defaultValue="T-perm" hint="Choose an algorithm." disabled />
          <TextArea label="Notes" placeholder="What to practise next" hint="Optional." rows={3} />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="cards">
        <h2 id="cards">Cards</h2>
        <div className={styles.grid}>
          <Card
            title="Card title"
            description="A reusable surface for focused learning content."
            meta="Default"
          />
          <Card
            interactive
            title={
              <a href="#cards" style={{ color: 'inherit', textDecoration: 'none' }}>
                Interactive card
              </a>
            }
            description="Hover or focus the link inside."
            meta="Interactive"
          />
          <Card title="Card title" description="Content is on its way." loading />
        </div>
      </section>

      <section className={styles.section} aria-labelledby="feedback">
        <h2 id="feedback">Dialog and toasts</h2>
        <div className={styles.row}>
          <Button onClick={() => setDialogOpen(true)}>Open dialog</Button>
          <Button kind="secondary" onClick={() => toast.info('Timer started')}>
            Info toast
          </Button>
          <Button
            kind="secondary"
            onClick={() =>
              toast.success('Profile saved', { description: 'Your changes are live.' })
            }
          >
            Success toast
          </Button>
          <Button
            kind="secondary"
            onClick={() =>
              toast.error('Could not save your profile', { description: 'Check your connection.' })
            }
          >
            Error toast
          </Button>
        </div>
        <Dialog
          open={dialogOpen}
          onClose={closeDialog}
          title="Modal title"
          description="A short, clear explanation of this action."
          actions={
            <>
              <Button kind="secondary" onClick={closeDialog}>
                Cancel
              </Button>
              <Button loading={dialogLoading} onClick={confirmDialog}>
                Confirm
              </Button>
            </>
          }
        />
      </section>

      <section className={styles.section} aria-labelledby="states">
        <h2 id="states">State displays</h2>
        <div className={styles.grid}>
          <EmptyState
            headingLevel={3}
            title="Sign in"
            description="Enter your account details."
            action={<Button>Sign in</Button>}
          />
          <LoadingState headingLevel={3} title="Sign in" description="Signing in…" />
          <ErrorState
            headingLevel={3}
            title="Overview"
            message="Your activity could not be loaded."
            onRetry={() => toast.info('Retrying')}
          />
          <ErrorState
            headingLevel={3}
            variant="form"
            title="Sign in"
            message="Unable to sign in. Check your details and try again."
            onRetry={() => toast.info('Retrying')}
          />
          <SuccessState
            headingLevel={3}
            title="Recover access"
            message="Your account access has been recovered."
            action={<Button>Back to sign in</Button>}
          />
        </div>
      </section>
    </main>
  );
}
