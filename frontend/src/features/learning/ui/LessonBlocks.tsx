import { ButtonLink } from '@/shared/ui';

import type { LessonBlock } from '../api/types';
import learning from './Learning.module.css';
import styles from './LessonBlocks.module.css';

/** The body of a lesson. Texts are plain text, so nothing is parsed as markup. */
export function LessonBlocks({ blocks }: { blocks: LessonBlock[] }) {
  return (
    <div className={styles.blocks}>
      {blocks.map((block, index) => (
        // The blocks of a lesson never change place while it is shown.
        <Block key={index} block={block} />
      ))}
    </div>
  );
}

function Block({ block }: { block: LessonBlock }) {
  switch (block.type) {
    case 'heading':
      return <h2 className={`${learning.overline} ${styles.heading}`}>{block.text}</h2>;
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
      return (
        <div className={styles.moves}>
          <code className={styles.notation}>{block.notation}</code>
          <p>{block.description}</p>
        </div>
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
        <section className={styles.practice}>
          <h2 className={`${learning.overline} ${styles.heading}`}>Practice</h2>
          <p>{block.text}</p>
          <ButtonLink to="/timer" kind="secondary" className={styles.practiceAction}>
            Practise with timer
          </ButtonLink>
        </section>
      );
    default:
      // The API may add block types; an older page leaves them out.
      return null;
  }
}
