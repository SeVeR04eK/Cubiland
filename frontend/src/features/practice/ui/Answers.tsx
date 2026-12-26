import { cx } from '@/shared/lib/cx';

import { useKeys } from '../model/useKeys';
import styles from './Answers.module.css';

const KEYS = ['1', '2', '3', '4'];

interface AnswersProps {
  /** At most four, each with the number of its key. */
  answers: readonly string[];
  /** Another name for some of them, in the same order. */
  notes?: readonly (string | undefined)[];
  onAnswer: (index: number) => void;
  /** While there is nothing to answer yet. */
  disabled?: boolean;
  className?: string;
}

/** The answers to a question, to click, to tap, or to give with the keys 1 to 4. */
export function Answers({
  answers,
  notes = [],
  onAnswer,
  disabled = false,
  className,
}: AnswersProps) {
  const answer = (index: number) => {
    if (!disabled) onAnswer(index);
  };
  useKeys(KEYS.slice(0, answers.length), answer);

  return (
    <div className={cx(styles.answers, className)}>
      {answers.map((text, index) => (
        <button
          key={text}
          type="button"
          aria-disabled={disabled || undefined}
          aria-keyshortcuts={String(index + 1)}
          className={styles.answer}
          onClick={() => answer(index)}
        >
          <span aria-hidden="true" className={styles.key}>
            {index + 1}
          </span>
          <span>
            {text} {notes[index] && <span className={styles.note}>{notes[index]}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
