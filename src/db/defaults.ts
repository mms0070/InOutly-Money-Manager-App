import type { Account, Category, CategoryType } from './types';
import { PALETTE } from '../lib/icons';

type Def = [name: string, icon: string, color: string];

const OUT: Def[] = [
  ['Food', 'food', PALETTE[1]],
  ['Groceries', 'groceries', PALETTE[6]],
  ['Household', 'household', PALETTE[8]],
  ['Transport', 'transport', PALETTE[4]],
  ['Bills & Utilities', 'bills', PALETTE[0]],
  ['Rent', 'rent', PALETTE[3]],
  ['Shopping', 'shopping', PALETTE[2]],
  ['Health', 'health', PALETTE[5]],
  ['Education', 'education', PALETTE[4]],
  ['Family', 'family', PALETTE[7]],
  ['Social', 'social', PALETTE[3]],
  ['Gift', 'gift', PALETTE[2]],
  ['Other', 'other', PALETTE[9]],
];

const IN: Def[] = [
  ['Salary', 'salary', PALETTE[6]],
  ['Business', 'business', PALETTE[0]],
  ['Bonus', 'bonus', PALETTE[8]],
  ['Allowance', 'allowance', PALETTE[5]],
  ['Profit', 'profit', PALETTE[4]],
  ['Gift', 'gift', PALETTE[2]],
  ['Other', 'other', PALETTE[9]],
];

export function defaultCategories(now = Date.now()): Category[] {
  const make = (defs: Def[], type: CategoryType) =>
    defs.map(([name, icon, color], i) => ({
      id: `cat-${type}-${icon}`,
      name,
      type,
      icon,
      color,
      order: i,
      archived: false,
      createdAt: now,
    }));
  return [...make(OUT, 'out'), ...make(IN, 'in')];
}

export function defaultAccounts(now = Date.now()): Account[] {
  return [
    { id: 'acc-cash', name: 'Cash', kind: 'cash', icon: 'cash', color: PALETTE[6], openingBalance: 0, order: 0, archived: false, createdAt: now },
    { id: 'acc-bank', name: 'Bank', kind: 'bank', icon: 'bank', color: PALETTE[0], openingBalance: 0, order: 1, archived: false, createdAt: now },
    { id: 'acc-wallet', name: 'Mobile Wallet', kind: 'wallet', icon: 'mobile', color: PALETTE[4], openingBalance: 0, order: 2, archived: false, createdAt: now },
  ];
}
