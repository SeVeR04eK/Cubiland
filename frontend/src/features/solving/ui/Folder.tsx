import { ChevronDown, Folder as FolderIcon } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

import { countOf } from '@/shared/lib/countOf';
import { cx } from '@/shared/lib/cx';

import styles from './Folder.module.css';

interface FolderProps {
  name: string;
  /** How many sessions are in it. */
  count: number;
  /** With the current session in it, so that this one is always seen. */
  startsOpen: boolean;
  /** Makes the name a heading, for a list whose sessions have headings too. */
  isHeading?: boolean;
  /** The sessions, as a list. */
  children: ReactNode;
}

/** A folder of sessions, which opens and closes. */
export function Folder({ name, count, startsOpen, isHeading = false, children }: FolderProps) {
  const id = useId();
  const [open, setOpen] = useState(startsOpen);
  const Name = isHeading ? 'h3' : 'div';

  return (
    <>
      <Name className={styles.heading}>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          className={cx(styles.toggle, open && styles.open)}
          onClick={() => setOpen(!open)}
        >
          <FolderIcon aria-hidden="true" size={18} className={styles.icon} />
          <span className={styles.name} title={name}>
            {name}
          </span>{' '}
          <span className={styles.count}>{countOf(count, 'session')}</span>
          <ChevronDown aria-hidden="true" size={20} className={styles.chevron} />
        </button>
      </Name>
      <div id={id} hidden={!open} className={styles.inside}>
        {children}
      </div>
    </>
  );
}
