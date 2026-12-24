import { create } from 'zustand';

/**
 * App start: the splash coin flies into its place on Home.
 * `revealed` — Home is being uncovered, so its content can rise in and numbers can roll.
 * `landed` — the splash coin has arrived and Home's own coin takes over.
 */
export const useIntro = create<{ revealed: boolean; landed: boolean }>(() => ({ revealed: false, landed: false }));
