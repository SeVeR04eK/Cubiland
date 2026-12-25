import { cx } from '@/shared/lib/cx';

import { useAnswerKeys } from '../model/useAnswerKeys';
import styles from './Answers.module.css';

interface AnswersProps {
  /** At most four, each with the number of its key. */
  answers: readonly string[];
  onAnswer: (index: number) => void;
  /** While there is nothing to answer yet. */
  disabled?: boolean;
  className?: string;
}

/** The answers to a question, to click, to tap, or to give with the keys 1 to 4. */
export function Answers({ answers, onAnswer, disabled = false, className }: AnswersProps) {
  const answer = (index: number) => {
    if (!disabled) onAnswer(index);
  };
  useAnswerKeys(answers.length, answer);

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
          {text}
        </button>
      ))}
    </div>
  );
}
