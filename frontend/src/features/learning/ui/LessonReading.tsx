import { type ReactNode, useMemo, useState } from 'react';

import type { Lesson } from '../api/types';
import { lessonGuide } from '../lib/lessonGuides';
import { areCases, passagesOf } from '../lib/moves';
import { LessonBlocks } from './LessonBlocks';
import { LessonCase } from './LessonCase';
import { LessonCube } from './LessonCube';
import styles from './LessonPage.module.css';
import { LessonPlayer } from './LessonPlayer';
import { WatchLink } from './WatchLink';

interface LessonReadingProps {
  lesson: Pick<Lesson, 'id' | 'title' | 'content'>;
  /** Where the lesson can be watched. It is offered if there are moves to see. */
  videoPath?: string;
  /** Where the reader is, above the cube. */
  place: ReactNode;
  /** What follows the text. */
  children?: ReactNode;
}

/** The text of a lesson, and its moves on a cube beside it. */
export function LessonReading({ lesson, videoPath, place, children }: LessonReadingProps) {
  const { id, title, content } = lesson;
  const guide = lessonGuide(id);
  const passages = useMemo(() => passagesOf(content.blocks, guide), [content.blocks, guide]);
  const allMoves = useMemo(() => passages.flat(), [passages]);
  const hasCases = areCases(passages);
  /** The case on the cube, and how often the reader has asked for one. */
  const [shown, setShown] = useState({ passage: 0, requests: 0 });

  return (
    <main className={styles.page}>
      <div data-ground="mat" className={styles.mat}>
        <div className={styles.tools}>
          <p className={styles.place}>{place}</p>
          {allMoves.length > 0 ? (
            <LessonPlayer
              key={shown.requests}
              moves={hasCases ? passages[shown.passage]! : allMoves}
              playsAtOnce={shown.requests > 0}
            />
          ) : (
            <LessonCube lessonId={id} ground="mat" className={styles.picture} />
          )}
        </div>
      </div>
      <article data-ground="sheet" className={styles.sheet}>
        <h1 lang="en" className={styles.title}>
          {title}
        </h1>
        <p lang="en" className={styles.lead}>
          {content.objective}
        </p>
        {videoPath && allMoves.length > 0 && <WatchLink to={videoPath} />}
        <LessonBlocks
          blocks={content.blocks}
          renderCase={
            hasCases
              ? (passage, text) => (
                  <LessonCase
                    moves={passages[passage]!}
                    text={text}
                    hasPicture={Boolean(guide.end)}
                    fromAbove={guide.fromAbove}
                    isShown={passage === shown.passage}
                    onShow={() => setShown(({ requests }) => ({ passage, requests: requests + 1 }))}
                  />
                )
              : undefined
          }
        />
        {children}
      </article>
    </main>
  );
}
