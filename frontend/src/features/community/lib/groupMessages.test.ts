import { expect, it } from 'vitest';

import type { ChatMessage } from '../api/chatApi';
import { groupMessages } from './groupMessages';

const written = (username: string, at: Date): ChatMessage => ({
  id: `${username}-${at.getTime()}`,
  person: { username, display_name: username, avatar_media_id: null },
  text: 'Hello',
  created_at: at.toISOString(),
});

it('puts the messages of a person below one name until a pause, another person or a new day', () => {
  // In the time zone of the reader.
  const at = (day: number, hour: number, minute: number) => new Date(2026, 11, day, hour, minute);
  const days = groupMessages([
    written('marta', at(25, 23, 57)),
    written('marta', at(25, 23, 59)),
    written('marta', at(26, 0, 1)),
    written('marta', at(26, 0, 4)),
    written('jonas', at(26, 0, 5)),
    written('marta', at(26, 0, 6)),
    written('marta', at(26, 0, 30)),
  ]);

  expect(
    days.map(({ groups }) =>
      groups.map(({ person, messages }) => `${person.username} ${messages.length}`),
    ),
  ).toEqual([['marta 2'], ['marta 2', 'jonas 1', 'marta 1', 'marta 1']]);
  expect(days[1]?.at).toBe(at(26, 0, 1).toISOString());
});
