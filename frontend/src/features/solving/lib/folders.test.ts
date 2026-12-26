import { expect, it } from 'vitest';

import { session } from '../test/fixtures';
import { byFolder } from './folders';

it('puts the sessions into their folders and keeps their order', () => {
  const inFolder = (id: string, folder: string) => ({ ...session(id, id), folder });
  const sessions = [
    inFolder('final', 'Kyiv Open'),
    session('evening', 'evening'),
    inFolder('oll', 'Drills'),
    inFolder('round 1', 'Kyiv Open'),
  ];

  const { loose, folders } = byFolder(sessions);

  expect(loose.map(({ id }) => id)).toEqual(['evening']);
  expect(folders.map(({ name, sessions }) => [name, sessions.map(({ id }) => id)])).toEqual([
    ['Kyiv Open', ['final', 'round 1']],
    ['Drills', ['oll']],
  ]);
});
