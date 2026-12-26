import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Whether times are typed in, for example from a timer on the table. It belongs
 * to the device and not to the user, who may use the clock on the phone.
 */
export const useTimeEntry = create<{ isTyped: boolean }>()(
  persist((): { isTyped: boolean } => ({ isTyped: false }), { name: 'cubiland-time-entry' }),
);
