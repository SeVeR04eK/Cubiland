import { Trans } from '@lingui/react/macro';
import { Fragment, type ReactNode } from 'react';

import { TextLink } from '@/shared/ui';

import type { LessonBlock } from '../api/types';
import { imageUrl } from '../lib/imageUrl';
import styles from './LessonBlocks.module.css';

interface LessonBlocksProps {
  blocks: LessonBlock[];
  /** Shows a passage of moves, counted from 0, when each of them is a case of its own. */
  renderCase?: (passage: number, text: string) => ReactNode;
}

/** The body of a lesson. Texts are plain text, so nothing is parsed as markup. */
export function LessonBlocks({ blocks, renderCase }: LessonBlocksProps) {
  const passages = blocks.filter(({ type }) => type === 'moves');
  return (
    <div className={styles.blocks}>
      {blocks.map((block, index) =>
        // The blocks of a lesson never change place while it is shown.
        block.type === 'moves' && renderCase ? (
          <Fragment key={index}>{renderCase(passages.indexOf(block), block.description)}</Fragment>
        ) : (
          <Block key={index} block={block} />
        ),
      )}
    </div>
  );
}

function Block({ block }: { block: LessonBlock }) {
  switch (block.type) {
    case 'heading':
      return <h2 lang="en">{block.text}</h2>;
    case 'paragraph':
      return <p lang="en">{block.text}</p>;
    case 'list': {
      const List = block.style === 'ordered' ? 'ol' : 'ul';
      return (
        <List lang="en" className={styles.list}>
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </List>
      );
    }
    case 'moves':
      // The cube beside the text shows the moves. A single one is listed here,
      // too, because the text explains what its letter means.
      if (block.notation.includes(' ')) return <p lang="en">{block.description}</p>;
      return (
        <p lang="en" className={styles.move}>
          <strong className={styles.letter}>{block.notation}</strong>
          <span>{block.description}</span>
        </p>
      );
    case 'image':
      return (
        <figure lang="en" className={styles.figure}>
          <img src={imageUrl(block.src)} alt={block.alt} />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    case 'practice':
      return (
        <aside className={styles.practice}>
          <p>
            <strong>
              <Trans>Practice.</Trans>
            </strong>{' '}
            <span lang="en">{block.text}</span>
          </p>
          {block.needs_scramble && (
            <TextLink to="/timer">
              <Trans>Get a scramble</Trans>
            </TextLink>
          )}
        </aside>
      );
    default:
      // The API may add block types; an older page leaves them out.
      return null;
  }
}
