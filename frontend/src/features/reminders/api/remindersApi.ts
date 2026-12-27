import { queryOptions } from '@tanstack/react-query';

import { apiRequest } from '@/services/api';

/** When the emails come that remind of the next lesson. */
export interface ReminderSchedule {
  /** From 1 for Monday to 7 for Sunday. */
  weekdays: number[];
  /** Hours and minutes, such as "18:30", in the time zone below. */
  time: string;
  time_zone: string;
}

const PATH = '/learning/reminder';

/** The user's reminders, or null while they are off. */
export const reminderQuery = () =>
  queryOptions({
    queryKey: ['reminder'],
    queryFn: async ({ signal }) => {
      const answer = await apiRequest<{ reminder: ReminderSchedule | null }>(PATH, { signal });
      return answer.reminder;
    },
  });

/** Changes when the reminders come, or turns them off with null. */
export async function saveReminder(
  schedule: ReminderSchedule | null,
): Promise<ReminderSchedule | null> {
  if (!schedule) {
    await apiRequest<void>(PATH, { method: 'DELETE' });
    return null;
  }
  const answer = await apiRequest<{ reminder: ReminderSchedule }>(PATH, {
    method: 'PUT',
    body: schedule,
  });
  return answer.reminder;
}

/** Turns the reminders off with the code from an email, also for someone who is not signed in. */
export const stopReminders = (code: string) =>
  apiRequest<void>(`${PATH}/stop?${new URLSearchParams({ code })}`, {
    method: 'POST',
    auth: false,
  });
