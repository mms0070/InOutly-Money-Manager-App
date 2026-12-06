import { describe, expect, it, vi } from 'vitest';

// driveSession pulls in the database and settings; only the pure helper is tested here.
vi.mock('../db/db', () => ({ db: {} }));
vi.mock('dexie-react-hooks', () => ({ useLiveQuery: () => undefined }));

const { nextBackupAt } = await import('./driveSession');

const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime();

describe('nextBackupAt', () => {
  it('is null when automatic backup is off', () => {
    expect(nextBackupAt('off', '21:00', null, at(2026, 12, 6, 10))).toBeNull();
  });

  it('daily: today at the chosen time when it has not passed yet', () => {
    expect(nextBackupAt('daily', '21:00', at(2026, 12, 5, 21), at(2026, 12, 6, 10))).toBe(at(2026, 12, 6, 21));
  });

  it('daily: skips today if a backup was made in the last 20 hours', () => {
    expect(nextBackupAt('daily', '21:00', at(2026, 12, 6, 9, 41), at(2026, 12, 6, 10))).toBe(at(2026, 12, 7, 21));
  });

  it('weekly: a week after the last backup', () => {
    expect(nextBackupAt('weekly', '21:00', at(2026, 12, 1, 21), at(2026, 12, 2, 10))).toBe(at(2026, 12, 8, 21));
  });

  it('monthly: the first check in the next month', () => {
    expect(nextBackupAt('monthly', '21:00', at(2026, 12, 3, 21), at(2026, 12, 6, 10))).toBe(at(2027, 1, 1, 21));
  });

  it('runs at the next slot when there has never been a backup', () => {
    expect(nextBackupAt('weekly', '08:30', null, at(2026, 12, 6, 10))).toBe(at(2026, 12, 7, 8, 30));
  });
});
