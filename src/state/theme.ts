import { create } from 'zustand';

/** The theme actually on screen ("system" already resolved to dark or light). */
export const useTheme = create<{ resolved: 'dark' | 'light' }>(() => ({ resolved: 'dark' }));
