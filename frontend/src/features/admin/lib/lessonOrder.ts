import type { AdminSection } from '../api/types';

export type Direction = 'up' | 'down';

/** The new order of the lessons in one section. */
export interface LessonOrder {
  sectionId: string;
  ids: string[];
}

/** The list with one item a place further, or null if it is at the end already. */
export function moved<Item>(items: readonly Item[], index: number, by: Direction): Item[] | null {
  const target = by === 'up' ? index - 1 : index + 1;
  if (index < 0 || target < 0 || target >= items.length) return null;
  const result = [...items];
  result[index] = items[target]!;
  result[target] = items[index]!;
  return result;
}

/**
 * Moves a lesson a place further. The first lesson of a section goes to the end of the
 * section before it, and the last one to the beginning of the next. Null if there is
 * no place left.
 */
export function moveLesson(
  sections: readonly AdminSection[],
  lessonId: string,
  by: Direction,
): LessonOrder | null {
  const at = sections.findIndex(({ lessons }) => lessons.some(({ id }) => id === lessonId));
  const section = sections[at];
  if (!section) return null;
  const ids = section.lessons.map(({ id }) => id);
  const within = moved(ids, ids.indexOf(lessonId), by);
  if (within) return { sectionId: section.id, ids: within };

  const neighbour = sections[by === 'up' ? at - 1 : at + 1];
  if (!neighbour) return null;
  const others = neighbour.lessons.map(({ id }) => id);
  return {
    sectionId: neighbour.id,
    ids: by === 'up' ? [...others, lessonId] : [lessonId, ...others],
  };
}
