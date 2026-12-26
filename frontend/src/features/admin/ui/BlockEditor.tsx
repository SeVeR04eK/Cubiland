import { Trash2 } from 'lucide-react';

import type { LessonBlock } from '@/features/learning';
import {
  Button,
  Checkbox,
  Choice,
  IconButton,
  StatusMessage,
  TextArea,
  TextField,
} from '@/shared/ui';

import {
  BLOCK_LABELS,
  type BlockType,
  type DraftBlock,
  emptyBlock,
  fieldOf,
  MAX_TEXT_LENGTH,
  type Problems,
} from '../lib/lessonDraft';
import { type Direction, moved } from '../lib/lessonOrder';
import { moveButtonIds } from '../lib/moveButtonId';
import { useFocusAfter } from '../model/useFocusAfter';
import styles from './BlockEditor.module.css';
import { MoveButtons } from './MoveButtons';
import { PictureUpload } from './PictureUpload';

const TYPES = Object.keys(BLOCK_LABELS) as BlockType[];
/** The field that a new part begins with. */
const FIRST_FIELDS: Record<BlockType, string> = {
  paragraph: 'text',
  heading: 'text',
  moves: 'notation',
  list: 'items',
  practice: 'text',
  image: 'src',
};
const ADD_FIRST_ID = 'add-first-part';
const removeButtonId = ({ key }: DraftBlock) => `${key}-remove`;
const LIST_STYLES = [
  { value: 'unordered', label: 'Bullets' },
  { value: 'ordered', label: 'Numbers' },
] as const;

interface BlockEditorProps {
  blocks: DraftBlock[];
  problems: Problems;
  readOnly: boolean;
  onChange: (blocks: DraftBlock[]) => void;
}

/** The content of a lesson, one part below the other. */
export function BlockEditor({ blocks, problems, readOnly, onChange }: BlockEditorProps) {
  const focusAfter = useFocusAfter(blocks);

  function move(index: number, by: Direction) {
    const next = moved(blocks, index, by);
    if (!next) return;
    focusAfter(moveButtonIds(String(blocks[index]!.key), by));
    onChange(next);
  }

  function remove(index: number) {
    const neighbour = blocks[index + 1] ?? blocks[index - 1];
    focusAfter([neighbour ? removeButtonId(neighbour) : ADD_FIRST_ID]);
    onChange(blocks.filter((_, at) => at !== index));
  }

  function add(type: BlockType) {
    const added = emptyBlock(type);
    focusAfter([fieldOf(added.key, FIRST_FIELDS[type])]);
    onChange([...blocks, added]);
  }

  return (
    <>
      {blocks.map((item, index) => {
        const label = BLOCK_LABELS[item.block.type];
        // Numbered, because a lesson has several of the same kind.
        const name = `${label} ${index + 1}`;
        return (
          <fieldset key={item.key} className={styles.block}>
            <legend className="visually-hidden">{name}</legend>
            <div className={styles.tools}>
              <MoveButtons
                id={String(item.key)}
                name={name}
                canMoveUp={!readOnly && index > 0}
                canMoveDown={!readOnly && index < blocks.length - 1}
                onMove={(by) => move(index, by)}
              />
              <IconButton
                id={removeButtonId(item)}
                variant="ghost"
                label={`Remove ${name}`}
                icon={<Trash2 size={20} />}
                disabled={readOnly}
                onClick={() => remove(index)}
              />
            </div>
            <BlockFields
              item={item}
              problems={problems}
              readOnly={readOnly}
              onChange={(block) =>
                onChange(blocks.map((other) => (other === item ? { ...item, block } : other)))
              }
            />
          </fieldset>
        );
      })}
      {problems.blocks && <StatusMessage tone="error">{problems.blocks}</StatusMessage>}
      <div role="group" aria-label="Add a part" className={styles.add}>
        <span aria-hidden="true" className={styles.kind}>
          Add
        </span>
        {TYPES.map((type) => (
          <Button
            key={type}
            id={type === TYPES[0] ? ADD_FIRST_ID : undefined}
            kind="secondary"
            size="small"
            disabled={readOnly}
            onClick={() => add(type)}
          >
            {BLOCK_LABELS[type]}
          </Button>
        ))}
      </div>
    </>
  );
}

interface BlockFieldsProps {
  item: DraftBlock;
  problems: Problems;
  readOnly: boolean;
  onChange: (block: LessonBlock) => void;
}

function BlockFields({ item: { key, block }, problems, readOnly, onChange }: BlockFieldsProps) {
  /** What the fields for a text have in common. */
  const field = (name: string, value: string, write: (text: string) => LessonBlock) => ({
    id: fieldOf(key, name),
    name: fieldOf(key, name),
    value,
    error: problems[fieldOf(key, name)],
    readOnly,
    maxLength: MAX_TEXT_LENGTH,
    autoComplete: 'off',
    onChange: (event: { target: { value: string } }) => onChange(write(event.target.value)),
  });

  switch (block.type) {
    case 'heading':
      return (
        <TextField label="Heading" {...field('text', block.text, (text) => ({ ...block, text }))} />
      );
    case 'paragraph':
      return (
        <TextArea
          label="Text"
          rows={4}
          {...field('text', block.text, (text) => ({ ...block, text }))}
        />
      );
    case 'list':
      return (
        <>
          <TextArea
            label="List, one entry in each line"
            rows={4}
            {...field('items', block.items.join('\n'), (text) => ({
              ...block,
              items: text.split('\n'),
            }))}
            maxLength={undefined}
          />
          <Choice
            label="Style of the list"
            options={LIST_STYLES}
            value={block.style}
            disabled={readOnly}
            onChange={(style) => onChange({ ...block, style })}
          />
        </>
      );
    case 'moves':
      return (
        <>
          <TextField
            label="Moves"
            autoCapitalize="none"
            spellCheck={false}
            {...field('notation', block.notation, (notation) => ({ ...block, notation }))}
          />
          <TextArea
            label="What they do"
            rows={3}
            {...field('description', block.description, (description) => ({
              ...block,
              description,
            }))}
          />
        </>
      );
    case 'practice':
      return (
        <>
          <TextArea
            label="Exercise"
            rows={3}
            {...field('text', block.text, (text) => ({ ...block, text }))}
          />
          <Checkbox
            checked={block.needs_scramble}
            disabled={readOnly}
            onChange={(needs_scramble) => onChange({ ...block, needs_scramble })}
          >
            Begins with a scramble
          </Checkbox>
        </>
      );
    case 'image':
      return (
        <>
          <TextField
            label="Picture"
            autoCapitalize="none"
            spellCheck={false}
            hint="Upload one, or enter the path of a file in frontend/public, such as /lessons/cfop/cross.svg."
            {...field('src', block.src, (src) => ({ ...block, src }))}
          />
          <PictureUpload
            src={block.src}
            disabled={readOnly}
            onUploaded={(src) => onChange({ ...block, src })}
          />
          <TextField
            label="What it shows"
            hint="Read out to people who cannot see it."
            {...field('alt', block.alt, (alt) => ({ ...block, alt }))}
          />
          <TextField
            label="Caption"
            hint="Can stay empty."
            {...field('caption', block.caption ?? '', (caption) => ({ ...block, caption }))}
          />
        </>
      );
  }
}
