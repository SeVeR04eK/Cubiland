import { t } from '@lingui/core/macro';
import { Trans } from '@lingui/react/macro';
import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';

import { CasePicture, recognitionOf } from '@/features/algorithms';
import { ForKeyboard } from '@/features/solving';
import { cx } from '@/shared/lib/cx';
import { Button, Cube } from '@/shared/ui';

import { inSeconds } from '../lib/caseTexts';
import type { Drill } from '../lib/drills';
import { caseOf, CASES, createQuestions, type Question, QUESTION_COUNT } from '../lib/questions';
import { useChosenGroups } from '../model/chosenGroups';
import { type CaseAttempt, useFinishDrill } from '../model/finishedDrill';
import { useKeys } from '../model/useKeys';
import { Answers } from './Answers';
import { DrillFrame, type DrillProgress } from './DrillFrame';
import { Moves } from './Moves';
import styles from './NameTheCaseDrill.module.css';

/** Router state that asks only for certain cases, such as those that were missed. */
export interface CasesLocationState {
  cases?: string[];
}

/** Ten questions about the last layer. The time runs from the picture to the answer. */
export function NameTheCaseDrill({ drill }: { drill: Drill }) {
  const { set, cases: chosen } = useChosenGroups();
  const given = (useLocation().state as CasesLocationState | null)?.cases;
  const [questions] = useState(() => {
    const only = given?.flatMap((id) => caseOf(id) ?? []) ?? [];
    return createQuestions([only, chosen, CASES[set]].find((cases) => cases.length > 0)!);
  });
  const [attempts, setAttempts] = useState<CaseAttempt[]>([]);
  // The answer to the last question is looked at before the next one comes.
  const [isAnswered, setIsAnswered] = useState(false);
  const finish = useFinishDrill(drill);

  const title = useRef<HTMLHeadingElement>(null);
  const shownAt = useRef(0);
  useEffect(() => {
    if (isAnswered) return;
    title.current?.focus({ preventScroll: true });
    shownAt.current = performance.now();
  }, [isAnswered]);

  const index = isAnswered ? attempts.length - 1 : attempts.length;
  const question = questions[index]!;
  const last = attempts.at(-1);
  const progress: DrillProgress = {
    placeOf: (number, total) => t`Question ${number} of ${total}`,
    total: QUESTION_COUNT,
    done: attempts.map(({ succeeded }) => succeeded),
    isLastShown: isAnswered,
  };

  function answer(choice: number) {
    const answered = question.answers[choice]!;
    const time = Math.round(performance.now() - shownAt.current);
    setAttempts([
      ...attempts,
      {
        caseId: question.right.id,
        answerId: answered.id,
        timeMs: time,
        succeeded: answered === question.right,
      },
    ]);
    setIsAnswered(true);
  }

  function goOn() {
    if (attempts.length < QUESTION_COUNT) {
      setIsAnswered(false);
      return;
    }
    const total = attempts.reduce((sum, { timeMs }) => sum + timeMs, 0);
    finish(attempts, Math.round(total / attempts.length));
  }

  if (!isAnswered || !last) {
    return (
      <DrillFrame drill={drill} progress={progress}>
        <div className={styles.question}>
          <h1 ref={title} tabIndex={-1} className={styles.title}>
            <Trans>Which case is this?</Trans>
          </h1>
          <Cube state={question.cube} shadow label={t`The case to name`} className={styles.cube} />
          <Answers
            answers={question.answers.map(({ name }) => name)}
            notes={question.answers.map(({ nickname }) => nickname)}
            onAnswer={answer}
            className={styles.answers}
          />
        </div>
      </DrillFrame>
    );
  }

  return (
    <DrillFrame drill={drill} progress={progress}>
      <AnsweredQuestion
        question={question}
        attempt={last}
        next={attempts.length < QUESTION_COUNT ? t`Next question` : t`See the result`}
        onNext={goOn}
      />
    </DrillFrame>
  );
}

interface AnsweredQuestionProps {
  question: Question;
  attempt: CaseAttempt;
  /** What the button says. */
  next: string;
  onNext: () => void;
}

/** Whether the answer was right, and how to recognise and solve the case. */
function AnsweredQuestion({ question, attempt, next, onNext }: AnsweredQuestionProps) {
  const { right, cube } = question;
  useKeys([' '], onNext);
  const given = caseOf(attempt.answerId)?.name ?? '';
  const seconds = inSeconds(attempt.timeMs);

  return (
    <div className={styles.answered}>
      <h1 id="answer" className={cx(styles.title, attempt.succeeded ? styles.right : styles.wrong)}>
        {attempt.succeeded
          ? t`Right, that is ${right.name}. ${seconds} seconds.`
          : t`No, that is ${right.name}, not ${given}.`}
      </h1>
      <div className={styles.explanation}>
        <Cube state={cube} shadow className={styles.answeredCube} />
        <div className={styles.about}>
          <div className={styles.picture}>
            <CasePicture algorithm={right} />
          </div>
          <p lang="en" className={styles.recognition}>
            {recognitionOf(right)}
          </p>
          <div className={styles.moves}>
            <Moves algorithm={right} />
          </div>
        </div>
      </div>
      <div className={styles.next}>
        <Button autoFocus aria-describedby="answer" onClick={onNext}>
          {next}
        </Button>
        <p className={styles.hint}>
          <ForKeyboard>
            <Trans>or press Space</Trans>
          </ForKeyboard>
        </p>
      </div>
    </div>
  );
}
