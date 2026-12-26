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
      return <h2>{block.text}</h2>;
    case 'paragraph':
      return <p>{block.text}</p>;
    case 'list': {
      const List = block.style === 'ordered' ? 'ol' : 'ul';
      return (
        <List className={styles.list}>
          {block.items.map((item, index) => (
            <li key={index}>{item}</li>
          ))}
        </List>
      );
    }
    case 'moves':
      // The cube beside the text shows the moves. A single one is listed here,
      // too, because the text explains what its letter means.
      if (block.notation.includes(' ')) return <p>{block.description}</p>;
      return (
        <p className={styles.move}>
          <strong className={styles.letter}>{block.notation}</strong>
          <span>{block.description}</span>
        </p>
      );
    case 'image':
      return (
        <figure className={styles.figure}>
          <img src={imageUrl(block.src)} alt={block.alt} />
          {block.caption && <figcaption>{block.caption}</figcaption>}
        </figure>
      );
    case 'practice':
      return (
        <aside className={styles.practice}>
          <p>
            <strong>Practice.</strong> {block.text}
          </p>
          {block.needs_scramble && <TextLink to="/timer">Get a scramble</TextLink>}
        </aside>
      );
    default:
      // The API may add block types; an older page leaves them out.
      return null;
  }
}
