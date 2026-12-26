import type { Direction } from './lessonOrder';

export const moveButtonId = (id: string, by: Direction) => `${id}-move-${by}`;

/** The pressed button, and the other one for when the end of the list is reached. */
export const moveButtonIds = (id: string, by: Direction) => [
  moveButtonId(id, by),
  moveButtonId(id, by === 'up' ? 'down' : 'up'),
];
