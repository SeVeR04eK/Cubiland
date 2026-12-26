import { spacedMoves } from '@/shared/lib/cubeState';
import { TextLink } from '@/shared/ui';

import type { LessonBlock } from '../api/types';
import styles from './LessonBlocks.module.css';

/** The body of a lesson. Texts are plain text, so nothing is parsed as markup. */
export function LessonBlocks({ blocks }: { blocks: LessonBlock[] }) {
  const hasChoice = blocks.filter(isSequence).length > 1;
  return (
    <div className={styles.blocks}>
      {blocks.map((block, index) => (
        // The blocks of a lesson never change place while it is shown.
        <Block key={index} block={block} hasChoice={hasChoice} />
      ))}
    </div>
  );
}

const isSequence = (block: LessonBlock) => block.type === 'moves' && block.notation.includes(' ');

interface BlockProps {
  block: LessonBlock;
  /** The lesson has more than one sequence of moves, so the text says which one it means. */
  hasChoice: boolean;
}

function Block({ block, hasChoice }: BlockProps) {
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
      if (isSequence(block)) {
        return (
          <div>
            {hasChoice && <p className={styles.sequence}>{spacedMoves(block.notation)}</p>}
            <p>{block.description}</p>
          </div>
        );
      }
      return (
        <p className={styles.move}>
          <strong className={styles.letter}>{block.notation}</strong>
          <span>{block.description}</span>
        </p>
      );
    case 'image':
      return (
        <figure className={styles.figure}>
          <img src={block.src} alt={block.alt} />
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
