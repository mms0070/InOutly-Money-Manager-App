import { db, uid } from '../db/db';
import type { Category, Entry } from '../db/types';
import { parseMinor } from '../lib/money';
import { guessIcon, PALETTE } from '../lib/icons';
import { parseMMDate } from '../import/moneyManager';
import { saveFile } from '../native/platform';

/**
 * InOutly's own Excel template:
 *   Date | Type (In / Out / Transfer) | Amount | Category | Account | To Account | Note
 */
const HEADER = ['Date', 'Type', 'Amount', 'Category', 'Account', 'To Account', 'Note'];

export async function downloadTemplate(): Promise<'downloaded' | 'shared'> {
  const XLSX = await import('xlsx');
  const ws = XLSX.utils.aoa_to_sheet([
    HEADER,
    ['05/12/2026 10:30', 'Out', 1100, 'Health', 'Bank', '', 'Medical test'],
    ['05/12/2026 18:00', 'In', 25000, 'Salary', 'Bank', '', 'Monthly salary'],
    ['06/12/2026 09:00', 'Transfer', 5000, '', 'Bank', 'Cash', 'ATM withdrawal'],
  ]);
  ws['!cols'] = [{ wch: 18 }, { wch: 10 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 14 }, { wch: 30 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Entries');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return saveFile(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'InOutly_import_template.xlsx', 'InOutly import template');
}

export interface ExcelImportResult {
  imported: number;
  skipped: number;
  errors: string[];
}

export async function importInOutlyExcel(file: Blob): Promise<ExcelImportResult> {
  const XLSX = await import('xlsx');
  const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  const table = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' });
  const head = (table[0] ?? []).map((c) => String(c).trim().toLowerCase());
  const col = (name: string) => head.indexOf(name.toLowerCase());
  const [iDate, iType, iAmount, iCat, iAcc, iTo, iNote] = HEADER.map(col);
  if (iDate < 0 || iType < 0 || iAmount < 0 || iAcc < 0) {
    throw new Error('Use the InOutly template: Date, Type, Amount, Category, Account, To Account, Note.');
  }

  return db.transaction('rw', db.accounts, db.categories, db.entries, async () => {
    const accounts = await db.accounts.toArray();
    const categories = await db.categories.toArray();
    const keys = new Set((await db.entries.toArray()).map((e) => e.importKey).filter(Boolean));
    const errors: string[] = [];
    const entries: Entry[] = [];
    const now = Date.now();
    let skipped = 0;

    const accountId = async (name: string) => {
      const n = name.trim() || 'Cash';
      let a = accounts.find((x) => x.name.toLowerCase() === n.toLowerCase());
      if (!a) {
        a = { id: uid(), name: n, kind: 'other', icon: 'wallet', color: PALETTE[accounts.length % PALETTE.length], openingBalance: 0, order: accounts.length, archived: false, createdAt: now };
        accounts.push(a);
        await db.accounts.add(a);
      }
      return a.id;
    };
    const categoryId = async (name: string, type: 'in' | 'out') => {
      const n = name.trim() || 'Other';
      let c = categories.find((x) => x.type === type && x.name.toLowerCase() === n.toLowerCase());
      if (!c) {
        const created: Category = { id: uid(), name: n, type, icon: guessIcon(n), color: PALETTE[categories.length % PALETTE.length], order: categories.length, archived: false, createdAt: now };
        categories.push(created);
        await db.categories.add(created);
        c = created;
      }
      return c.id;
    };

    for (let r = 1; r < table.length; r++) {
      const row = table[r];
      if (row.every((c) => String(c).trim() === '')) continue;
      const date = parseMMDate(row[iDate]) ?? (typeof row[iDate] === 'string' ? Date.parse(String(row[iDate])) : null);
      const amount = parseMinor(String(row[iAmount]));
      const typeRaw = String(row[iType]).trim().toLowerCase();
      const type = typeRaw.startsWith('in') ? 'in' : typeRaw.startsWith('out') || typeRaw.startsWith('exp') ? 'out' : typeRaw.startsWith('trans') ? 'transfer' : null;
      if (!date || Number.isNaN(date) || !amount || amount <= 0 || !type) {
        errors.push(`Row ${r + 1}: check the date, type and amount`);
        skipped++;
        continue;
      }
      const note = iNote >= 0 ? String(row[iNote]).trim() : '';
      const accName = String(row[iAcc]);
      const key = `xl|${date}|${type}|${amount}|${accName.toLowerCase()}|${note.toLowerCase()}`;
      if (keys.has(key)) {
        skipped++;
        continue;
      }
      keys.add(key);
      const base = { id: uid(), amount, note, date, createdAt: now + r, updatedAt: now, deletedAt: 0, importKey: key, accountId: await accountId(accName) };
      if (type === 'transfer') {
        const to = iTo >= 0 ? String(row[iTo]) : '';
        if (!to.trim()) {
          errors.push(`Row ${r + 1}: transfers need a "To Account"`);
          skipped++;
          continue;
        }
        entries.push({ ...base, type, toAccountId: await accountId(to) });
      } else {
        entries.push({ ...base, type, categoryId: await categoryId(iCat >= 0 ? String(row[iCat]) : '', type) });
      }
    }
    await db.entries.bulkAdd(entries);
    return { imported: entries.length, skipped, errors: errors.slice(0, 5) };
  });
}
