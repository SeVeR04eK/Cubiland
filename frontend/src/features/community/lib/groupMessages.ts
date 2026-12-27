import type { ChatMessage } from '../api/chatApi';

/** What someone has written without a long pause, below one name. */
export interface MessageGroup {
  person: ChatMessage['person'];
  messages: ChatMessage[];
}

export interface MessageDay {
  /** When the first message of the day was written. */
  at: string;
  groups: MessageGroup[];
}

const PAUSE_MS = 5 * 60_000;

/** The messages of a conversation, the oldest first, by day and by person. */
export function groupMessages(messages: ChatMessage[]): MessageDay[] {
  const days: MessageDay[] = [];
  let before: ChatMessage | undefined;
  for (const message of messages) {
    const at = new Date(message.created_at);
    let day = days.at(-1);
    if (!day || new Date(day.at).toDateString() !== at.toDateString()) {
      day = { at: message.created_at, groups: [] };
      days.push(day);
    }
    const group = day.groups.at(-1);
    const continues =
      group?.person.username === message.person.username &&
      at.getTime() - Date.parse(before?.created_at ?? '') < PAUSE_MS;
    if (continues) group.messages.push(message);
    else day.groups.push({ person: message.person, messages: [message] });
    before = message;
  }
  return days;
}
