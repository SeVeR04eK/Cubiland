import type { LessonBlock } from '@/features/learning';

import type { LessonDetails } from '../api/types';

/** A block while it is written. Its texts can be empty or wrong. */
export interface DraftBlock {
  /** Stays with the block when it moves. */
  key: number;
  block: LessonBlock;
}

export interface LessonDraft {
  title: string;
  objective: string;
  blocks: DraftBlock[];
}

export type BlockType = LessonBlock['type'];

/** What is wrong, by the names of the fields. */
export type Problems = Record<string, string>;

// As in the backend: domain/entities/course.py and domain/lesson_content.py.
export const MAX_TITLE_LENGTH = 120;
export const MAX_TEXT_LENGTH = 2000;
const MAX_NOTATION_LENGTH = 200;
const MAX_PATH_LENGTH = 200;
const MOVE = "(?:[UDLRFB]w?|[udlrfbMESxyz])[2']?";
const NOTATION = new RegExp(`^${MOVE}(?: ${MOVE})*$`);
const PICTURE =
  /^(?:\/lessons\/[a-z0-9-]+\/[a-z0-9-]+\.(?:svg|png|webp|jpg)|\/media\/[0-9a-f-]{36})$/;

/** Whether a lesson can show what the author has entered. */
export const isPicture = (src: string) => src.length <= MAX_PATH_LENGTH && PICTURE.test(src);

export const BLOCK_LABELS: Record<BlockType, string> = {
  paragraph: 'Text',
  heading: 'Heading',
  moves: 'Moves',
  list: 'List',
  practice: 'Exercise',
  image: 'Picture',
};

const EMPTY_BLOCKS: Record<BlockType, LessonBlock> = {
  paragraph: { type: 'paragraph', text: '' },
  heading: { type: 'heading', text: '' },
  moves: { type: 'moves', notation: '', description: '' },
  list: { type: 'list', style: 'unordered', items: [''] },
  practice: { type: 'practice', text: '', needs_scramble: true },
  image: { type: 'image', src: '', alt: '', caption: null },
};

let latestKey = 0;
const toDraft = (block: LessonBlock): DraftBlock => ({ key: (latestKey += 1), block });

export const emptyBlock = (type: BlockType): DraftBlock => toDraft(EMPTY_BLOCKS[type]);

export const newDraft = (): LessonDraft => ({
  title: '',
  objective: '',
  blocks: [emptyBlock('paragraph')],
});

export const draftOf = ({ title, content }: LessonDetails): LessonDraft => ({
  title,
  objective: content.objective,
  blocks: content.blocks.map(toDraft),
});

/** The draft as it is stored: without spaces around the texts and empty lines in lists. */
export const detailsOf = ({ title, objective, blocks }: LessonDraft): LessonDetails => ({
  title: title.trim(),
  content: {
    version: 1,
    objective: objective.trim(),
    blocks: blocks.map(({ block }) => trimmed(block)),
  },
});

function trimmed(block: LessonBlock): LessonBlock {
  switch (block.type) {
    case 'list':
      return { ...block, items: block.items.map((item) => item.trim()).filter(Boolean) };
    case 'moves':
      return {
        ...block,
        notation: block.notation.trim().replaceAll('’', "'").replace(/\s+/g, ' '),
        description: block.description.trim(),
      };
    case 'image':
      return {
        ...block,
        src: block.src.trim(),
        alt: block.alt.trim(),
        caption: block.caption?.trim() || null,
      };
    default:
      return { ...block, text: block.text.trim() };
  }
}

/** The name of a field of a block. */
export const fieldOf = (key: number, name: string) => `${key}-${name}`;

/** Everything that keeps the draft from being saved, in the order of the page. */
export function problemsOf(draft: LessonDraft): Problems {
  const problems: Problems = {};
  const { title, content } = detailsOf(draft);
  const check = (field: string, text: string, max: number, missing: string) => {
    if (text === '') problems[field] = missing;
    else if (text.length > max)
      problems[field] = `Use at most ${max.toLocaleString('en-GB')} characters.`;
  };

  check('title', title, MAX_TITLE_LENGTH, 'Enter a title.');
  check('objective', content.objective, MAX_TEXT_LENGTH, 'Say what the reader can do afterwards.');
  if (content.blocks.length === 0) problems.blocks = 'A lesson needs some content.';
  content.blocks.forEach((block, index) => {
    const at = (name: string) => fieldOf(draft.blocks[index]!.key, name);
    switch (block.type) {
      case 'list':
        if (block.items.length === 0) problems[at('items')] = 'Enter at least one line.';
        else if (block.items.some((item) => item.length > MAX_TEXT_LENGTH)) {
          problems[at('items')] = 'One of the lines is too long.';
        }
        break;
      case 'moves':
        if (block.notation.length > MAX_NOTATION_LENGTH || !NOTATION.test(block.notation)) {
          problems[at('notation')] = "Enter moves with spaces between them, such as R U R' U'.";
        }
        check(at('description'), block.description, MAX_TEXT_LENGTH, 'Say what the moves do.');
        break;
      case 'image':
        if (!isPicture(block.src)) {
          problems[at('src')] =
            'Upload a picture, or enter a path such as /lessons/cfop/cross.svg.';
        }
        check(at('alt'), block.alt, MAX_TEXT_LENGTH, 'Describe the picture.');
        break;
      default:
        check(at('text'), block.text, MAX_TEXT_LENGTH, 'Enter a text, or remove this part.');
    }
  });
  return problems;
}
