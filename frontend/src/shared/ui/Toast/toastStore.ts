import { create } from 'zustand';

export type ToastTone = 'info' | 'success' | 'error';

export interface Toast {
  id: number;
  tone: ToastTone;
  title: string;
  description?: string;
  action?: ToastAction;
  /** Whether it stays until the user dismisses it. */
  persistent: boolean;
}

/** What the user can do about it, such as "Undo" or "Try again". */
export interface ToastAction {
  label: string;
  onSelect: () => void;
}

export interface ToastOptions {
  description?: string;
  action?: ToastAction;
  /**
   * Milliseconds before the toast closes itself; null keeps it until it is
   * dismissed. That is the default for errors, so that they are not missed, and
   * for toasts with an action, because some users need long to reach it.
   */
  duration?: number | null;
}

interface ToastState {
  toasts: Toast[];
  show: (tone: ToastTone, title: string, options?: ToastOptions) => number;
  dismiss: (id: number) => void;
}

export const DEFAULT_TOAST_DURATION = 5000;
// Older toasts are dropped beyond this, so a burst of events stays readable.
// Those that stay until the user dismisses them are dropped last.
const MAX_TOASTS = 3;

let nextId = 1;
const timers = new Map<number, ReturnType<typeof setTimeout>>();

function clearTimer(id: number) {
  const timer = timers.get(id);
  if (timer !== undefined) {
    clearTimeout(timer);
    timers.delete(id);
  }
}

export const useToastStore = create<ToastState>()((set, get) => ({
  toasts: [],
  show: (tone, title, options = {}) => {
    const id = nextId++;
    const duration =
      options.duration !== undefined
        ? options.duration
        : tone === 'error' || options.action
          ? null
          : DEFAULT_TOAST_DURATION;
    const toast: Toast = {
      id,
      tone,
      title,
      description: options.description,
      action: options.action,
      persistent: duration === null,
    };

    const kept = [...get().toasts, toast];
    while (kept.length > MAX_TOASTS) {
      const oldestPassing = kept.findIndex((existing) => !existing.persistent);
      const [dropped] = kept.splice(Math.max(oldestPassing, 0), 1);
      if (dropped) clearTimer(dropped.id);
    }
    set({ toasts: kept });

    if (duration !== null) {
      timers.set(
        id,
        setTimeout(() => get().dismiss(id), duration),
      );
    }
    return id;
  },
  dismiss: (id) => {
    clearTimer(id);
    set((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
  },
}));

/** Shows notifications from anywhere, including outside React components. */
export const toast = {
  info: (title: string, options?: ToastOptions) =>
    useToastStore.getState().show('info', title, options),
  success: (title: string, options?: ToastOptions) =>
    useToastStore.getState().show('success', title, options),
  error: (title: string, options?: ToastOptions) =>
    useToastStore.getState().show('error', title, options),
  dismiss: (id: number) => useToastStore.getState().dismiss(id),
};
