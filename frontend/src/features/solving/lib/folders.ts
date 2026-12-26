import type { SolveSession } from '../api/types';

export interface SessionFolder {
  name: string;
  sessions: SolveSession[];
}

/** The sessions in no folder, and the folders. Both keep the order of the sessions. */
export function byFolder(sessions: readonly SolveSession[]): {
  loose: SolveSession[];
  folders: SessionFolder[];
} {
  const loose: SolveSession[] = [];
  const folders = new Map<string, SolveSession[]>();
  for (const session of sessions) {
    if (session.folder === null) loose.push(session);
    else folders.set(session.folder, [...(folders.get(session.folder) ?? []), session]);
  }
  return { loose, folders: [...folders].map(([name, inside]) => ({ name, sessions: inside })) };
}
