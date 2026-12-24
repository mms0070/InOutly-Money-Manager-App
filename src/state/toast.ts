import { create } from 'zustand';
import type { CoinMoment } from './coin';

export interface Toast {
  id: number;
  message: string;
  /** Second, quieter line. */
  detail?: string;
  /** Shows a small coin instead of an icon, for a saved entry. */
  coin?: CoinMoment;
  tone?: 'default' | 'success' | 'error';
  action?: { label: string; run: () => void };
}

interface ToastState {
  toasts: Toast[];
  show: (t: Omit<Toast, 'id'>, ms?: number) => void;
  dismiss: (id: number) => void;
}

let next = 1;

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  show: (t, ms = 4000) => {
    const id = next++;
    set((st) => ({ toasts: [...st.toasts.slice(-2), { ...t, id }] }));
    window.setTimeout(() => get().dismiss(id), ms);
  },
  dismiss: (id) => set((st) => ({ toasts: st.toasts.filter((t) => t.id !== id) })),
}));

export const toast = (t: Omit<Toast, 'id'>, ms?: number) => useToasts.getState().show(t, ms);
