import type { AppData } from '../state/data';
import { balanceAfter, deltaFor, rowsInRange, summarize, type AccountScope } from '../lib/ledger';
import { format } from '../lib/dates';
import { currencySymbol } from '../lib/money';
import { saveFile } from '../native/platform';
import { DEFAULT_REPORT_OPTIONS, type ReportOptions } from '../db/types';

type SaveResult = 'downloaded' | 'shared';

export interface ExportRow {
  date: Date;
  type: 'In' | 'Out' | 'Transfer' | 'Adjustment';
  category: string;
  account: string;
  note: string;
  inAmt: number;
  outAmt: number;
  /** All-accounts view only: money moved between two accounts (neither in nor out). */
  transferAmt: number;
  balance: number;
}

export interface ExportSpec {
  start: number;
  end: number;
  scope: AccountScope;
  title: string;
  currency: string;
  /** Report layout. Left out = every column, newest first (the full Excel export). */
  options?: ReportOptions;
  /** File name without extension. */
  fileName?: string;
}

/** Every column, separate In/Out: what "Export everything to Excel" has always produced. */
export const FULL_EXPORT: ReportOptions = { time: true, category: true, account: true, amounts: 'separate', order: 'newest', show: 'all', categoryTotals: false };

/** Saved options may predate newer keys. */
export function withReportDefaults(o: Partial<ReportOptions> | undefined): ReportOptions {
  return { ...DEFAULT_REPORT_OPTIONS, ...(o ?? {}) };
}

/** Rows in the chosen order and filter, amounts in major units. */
export function buildExportRows(data: AppData, spec: ExportSpec): ExportRow[] {
  const o = spec.options ?? FULL_EXPORT;
  const rows = rowsInRange(data.ledger, spec.start, spec.end, spec.scope).map((row): ExportRow => {
    const e = row.entry;
    const d = deltaFor(e, spec.scope);
    const cat = e.categoryId ? data.categoryById.get(e.categoryId)?.name ?? '' : '';
    const from = data.accountById.get(e.accountId)?.name ?? '';
    const to = e.toAccountId ? data.accountById.get(e.toAccountId)?.name ?? '' : '';
    const amountIn = spec.scope === null ? (e.type === 'in' ? e.amount : 0) : d > 0 ? d : 0;
    const amountOut = spec.scope === null ? (e.type === 'out' ? e.amount : 0) : d < 0 ? -d : 0;
    return {
      date: new Date(e.date),
      type: e.adjustment ? 'Adjustment' : e.type === 'in' ? 'In' : e.type === 'out' ? 'Out' : 'Transfer',
      category: e.type === 'transfer' ? '' : cat,
      account: e.type === 'transfer' ? `${from} → ${to}` : from,
      note: e.note,
      inAmt: amountIn / 100,
      outAmt: amountOut / 100,
      transferAmt: spec.scope === null && e.type === 'transfer' ? e.amount / 100 : 0,
      balance: balanceAfter(row, spec.scope) / 100,
    };
  });
  const shown = o.show === 'all' ? rows : rows.filter((r) => (o.show === 'in' ? r.inAmt > 0 : r.outAmt > 0));
  return o.order === 'newest' ? shown.reverse() : shown;
}

/* ------------------------------ columns ------------------------------ */

export type ColumnKey = 'date' | 'time' | 'type' | 'note' | 'category' | 'account' | 'in' | 'out' | 'amount' | 'balance';

export const COLUMN_LABEL: Record<ColumnKey, string> = {
  date: 'Date',
  time: 'Time',
  type: 'Type',
  note: 'Note',
  category: 'Category',
  account: 'Account',
  in: 'In',
  out: 'Out',
  amount: 'Amount',
  balance: 'Balance',
};

/** Date and note first, balance last; the rest as chosen. Spreadsheets also get a Type column. */
export function reportColumns(o: ReportOptions, withType = false): ColumnKey[] {
  const cols: ColumnKey[] = ['date'];
  if (o.time) cols.push('time');
  if (withType) cols.push('type');
  cols.push('note');
  if (o.category) cols.push('category');
  if (o.account) cols.push('account');
  if (o.amounts === 'combined') cols.push('amount');
  else cols.push('in', 'out');
  cols.push('balance');
  return cols;
}

/* ------------------------------ helpers ------------------------------ */

const num = (v: number) => Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const plain = (v: number) => (v < 0 ? '-' : '') + num(v);
const signed = (v: number) => (v > 0 ? '+' : v < 0 ? '-' : '') + num(v);

/** Text for one cell in the PDF/preview. */
export function cellText(r: ExportRow, c: ColumnKey): string {
  switch (c) {
    case 'date':
      return format(r.date, 'dd MMM yy');
    case 'time':
      return format(r.date, 'h:mm a');
    case 'type':
      return r.type;
    case 'note':
      return r.note;
    case 'category':
      return r.category || r.type;
    case 'account':
      return r.account;
    case 'in':
      return r.inAmt ? num(r.inAmt) : '';
    case 'out':
      return r.outAmt ? num(r.outAmt) : '';
    case 'amount':
      return r.inAmt || r.outAmt ? signed(r.inAmt - r.outAmt) : r.transferAmt ? num(r.transferAmt) : '';
    case 'balance':
      return plain(r.balance);
  }
}

/** Colour of an amount cell: money in, money out, or a transfer between accounts. */
export function amountTone(r: ExportRow, c: ColumnKey): 'in' | 'out' | 'transfer' | null {
  if (c === 'in') return 'in';
  if (c === 'out') return 'out';
  if (c !== 'amount') return null;
  const v = r.inAmt - r.outAmt;
  return v > 0 ? 'in' : v < 0 ? 'out' : r.transferAmt ? 'transfer' : null;
}

const PDF_CHARS: Record<string, string> = {
  '–': '-',
  '—': '-',
  '−': '-',
  '‘': "'",
  '’': "'",
  '“': '"',
  '”': '"',
  '…': '...',
  '→': '>',
  '•': '·',
  ' ': ' ',
  ' ': ' ',
};

/**
 * The PDF's built-in fonts only cover Latin-1: typographic dashes, quotes and arrows become plain
 * ones and anything else (emoji, other scripts) is dropped. Excel and CSV keep the original text.
 */
export function pdfSafe(text: string): string {
  if (!text) return '';
  const out = text
    .replace(/[^\x00-\xFF]/gu, (ch) => PDF_CHARS[ch] ?? '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return out || (text.trim() ? '(text not shown)' : '');
}

export interface CategoryTotal {
  side: 'in' | 'out';
  name: string;
  count: number;
  amount: number;
  share: number;
}

/** Money in/out per category for the period (transfers and adjustments excluded, as in Reports). */
export function categoryTotals(data: AppData, spec: ExportSpec): CategoryTotal[] {
  const acc = new Map<string, { side: 'in' | 'out'; id: string; count: number; amount: number }>();
  const totals = { in: 0, out: 0 };
  for (const row of rowsInRange(data.ledger, spec.start, spec.end, spec.scope)) {
    const e = row.entry;
    if (e.type === 'transfer' || e.adjustment) continue;
    const side = e.type;
    const id = e.categoryId ?? '';
    const key = `${side}:${id}`;
    const cur = acc.get(key) ?? { side, id, count: 0, amount: 0 };
    cur.count++;
    cur.amount += e.amount;
    totals[side] += e.amount;
    acc.set(key, cur);
  }
  return [...acc.values()]
    .map((t) => ({
      side: t.side,
      name: data.categoryById.get(t.id)?.name ?? 'Uncategorised',
      count: t.count,
      amount: t.amount / 100,
      share: totals[t.side] ? (t.amount / totals[t.side]) * 100 : 0,
    }))
    .sort((a, b) => (a.side === b.side ? b.amount - a.amount : a.side === 'out' ? -1 : 1));
}

const stamp = () => format(Date.now(), 'yyyy-MM-dd_HHmm');
const SHOW_LABEL = { all: 'All entries', in: 'Money in only', out: 'Money out only' } as const;

/* ------------------------------- Excel ------------------------------- */

const SHEET_WIDTH: Record<ColumnKey, number> = { date: 11, time: 7, type: 10, note: 32, category: 16, account: 20, in: 14, out: 14, amount: 15, balance: 16 };

function sheetValue(r: ExportRow, c: ColumnKey): string | number | null {
  switch (c) {
    case 'date':
      return format(r.date, 'yyyy-MM-dd');
    case 'time':
      return format(r.date, 'HH:mm');
    case 'in':
      return r.inAmt || null;
    case 'out':
      return r.outAmt || null;
    case 'amount':
      return r.inAmt - r.outAmt || null;
    case 'balance':
      return r.balance;
    case 'category':
      return r.category;
    default:
      return cellText(r, c);
  }
}

export async function exportExcel(data: AppData, spec: ExportSpec): Promise<SaveResult> {
  const XLSX = await import('xlsx');
  const o = spec.options ?? FULL_EXPORT;
  const rows = buildExportRows(data, spec);
  const s = summarize(data.ledger, spec.start, spec.end, spec.scope);
  const cols = reportColumns(o, true);
  const ws = XLSX.utils.aoa_to_sheet([cols.map((c) => COLUMN_LABEL[c]), ...rows.map((r) => cols.map((c) => sheetValue(r, c)))]);
  ws['!cols'] = cols.map((c) => ({ wch: SHEET_WIDTH[c] }));
  cols.forEach((c, j) => {
    if (!['in', 'out', 'amount', 'balance'].includes(c)) return;
    for (let i = 1; i <= rows.length; i++) {
      const cell = ws[XLSX.utils.encode_cell({ r: i, c: j })];
      // Signed amounts: green for money in, red with a minus for money out.
      if (cell && typeof cell.v === 'number') cell.z = c === 'amount' ? '[Color10]#,##0.00;[Red]-#,##0.00' : '#,##0.00';
    }
  });
  if (rows.length) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: cols.length - 1 } }) };

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['InOutly report', spec.title],
    ['Currency', spec.currency],
    ['From', format(spec.start, 'yyyy-MM-dd')],
    ['To', format(spec.end, 'yyyy-MM-dd')],
    ['Showing', `${SHOW_LABEL[o.show]}, ${o.order === 'newest' ? 'newest first' : 'oldest first'}`],
    [],
    ['Opening balance', s.opening / 100],
    ['Total in', s.in / 100],
    ['Total out', s.out / 100],
    ['Net', s.net / 100],
    ['Adjustments', s.adjustments / 100],
    ['Transfers in', s.transfersIn / 100],
    ['Transfers out', s.transfersOut / 100],
    ['Closing balance', s.closing / 100],
    ['Entries', rows.length],
  ]);
  summarySheet['!cols'] = [{ wch: 18 }, { wch: 34 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Entries');
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');
  if (o.categoryTotals) {
    const cats = categoryTotals(data, spec).filter((t) => o.show === 'all' || t.side === o.show);
    const cs = XLSX.utils.aoa_to_sheet([
      ['Type', 'Category', 'Entries', 'Amount', 'Share %'],
      ...cats.map((t) => [t.side === 'in' ? 'Money in' : 'Money out', t.name, t.count, t.amount, Math.round(t.share * 10) / 10]),
    ]);
    cs['!cols'] = [{ wch: 11 }, { wch: 22 }, { wch: 9 }, { wch: 15 }, { wch: 9 }];
    for (let i = 1; i <= cats.length; i++) {
      const cell = cs[XLSX.utils.encode_cell({ r: i, c: 3 })];
      if (cell) cell.z = '#,##0.00';
    }
    XLSX.utils.book_append_sheet(wb, cs, 'By category');
  }
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return saveFile(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `${spec.fileName ?? `InOutly_${stamp()}`}.xlsx`, 'InOutly Excel report');
}

/* -------------------------------- CSV -------------------------------- */

function csvCell(v: string | number | null): string {
  if (v === null) return '';
  const s = typeof v === 'number' ? v.toFixed(2) : v;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCSV(data: AppData, spec: ExportSpec): Promise<SaveResult> {
  const o = spec.options ?? FULL_EXPORT;
  const rows = buildExportRows(data, spec);
  const cols = reportColumns(o, true);
  const lines = [cols.map((c) => COLUMN_LABEL[c]).join(','), ...rows.map((r) => cols.map((c) => csvCell(sheetValue(r, c))).join(','))];
  return saveFile(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `${spec.fileName ?? `InOutly_${stamp()}`}.csv`, 'InOutly CSV report');
}

/* -------------------------------- PDF -------------------------------- */

type RGB = [number, number, number];
const GREEN: RGB = [11, 122, 75];
const RED: RGB = [194, 53, 47];
const BLUE: RGB = [47, 91, 211];
const INK: RGB = [24, 22, 18];
const TONE_RGB = { in: GREEN, out: RED, transfer: BLUE } as const;

export async function exportPDF(data: AppData, spec: ExportSpec): Promise<SaveResult> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const o = spec.options ?? FULL_EXPORT;
  const rows = buildExportRows(data, spec);
  const s = summarize(data.ledger, spec.start, spec.end, spec.scope);
  const sym = currencySymbol(spec.currency).replace(/[^\x20-\x7E]/g, '') || spec.currency;
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 40;
  const margin = { left: M, right: M, bottom: 40 };
  const lastY = () => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
  const gold: RGB = [184, 137, 58];

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...gold);
  doc.text('InOutly', M, 54);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(pdfSafe(spec.title), M, 72);
  const notes = [`Generated ${format(Date.now(), 'd MMM yyyy, h:mm a')}`, `Amounts in ${sym}`, `${rows.length} ${rows.length === 1 ? 'entry' : 'entries'}`];
  if (o.show !== 'all') notes.push(SHOW_LABEL[o.show]);
  if (o.order === 'oldest') notes.push('Oldest first');
  doc.text(notes.join(' · '), M, 86);

  // Summary
  autoTable(doc, {
    startY: 100,
    margin,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 4 },
    head: [['Opening', 'Total in', 'Total out', 'Net', 'Closing']],
    body: [[plain(s.opening / 100), num(s.in / 100), num(s.out / 100), signed(s.net / 100), plain(s.closing / 100)]],
    headStyles: { textColor: 120, fontStyle: 'normal' },
    bodyStyles: { fontStyle: 'bold', textColor: INK },
    didParseCell: (d) => {
      if (d.section !== 'body') return;
      if (d.column.index === 1) d.cell.styles.textColor = GREEN;
      if (d.column.index === 2) d.cell.styles.textColor = RED;
      if (d.column.index === 3) d.cell.styles.textColor = s.net >= 0 ? GREEN : RED;
    },
  });

  // Entries
  const cols = reportColumns(o);
  const columnStyles: Record<number, Record<string, unknown>> = {};
  cols.forEach((c, i) => {
    if (c === 'date' || c === 'time') columnStyles[i] = { cellWidth: 'wrap' };
    if (c === 'in' || c === 'out' || c === 'amount') columnStyles[i] = { halign: 'right', cellWidth: 'wrap' };
    if (c === 'balance') columnStyles[i] = { halign: 'right', cellWidth: 'wrap', fontStyle: 'bold' };
  });
  const inSum = rows.reduce((t, r) => t + r.inAmt, 0);
  const outSum = rows.reduce((t, r) => t + r.outAmt, 0);
  const foot: unknown[][] = [];
  if (rows.length) {
    if (o.amounts === 'separate') {
      foot.push([{ content: 'Total', colSpan: cols.indexOf('in') }, num(inSum), num(outSum), '']);
    } else {
      const span = cols.indexOf('amount');
      if (inSum || o.show !== 'out') foot.push([{ content: 'Total in', colSpan: span }, `+${num(inSum)}`, '']);
      if (outSum || o.show !== 'in') foot.push([{ content: 'Total out', colSpan: span }, `-${num(outSum)}`, '']);
    }
  }
  autoTable(doc, {
    startY: lastY() + 12,
    margin,
    head: [cols.map((c) => COLUMN_LABEL[c])],
    body: rows.length ? rows.map((r) => cols.map((c) => pdfSafe(cellText(r, c)))) : [[{ content: 'No entries in this period.', colSpan: cols.length, styles: { halign: 'center', textColor: 120 } }]],
    foot: foot as never,
    showFoot: 'lastPage',
    styles: { fontSize: 8.5, cellPadding: 4, textColor: INK },
    headStyles: { fillColor: INK, textColor: [243, 220, 160] },
    footStyles: { fillColor: [243, 236, 220], textColor: INK, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [248, 245, 238] },
    columnStyles,
    didParseCell: (d) => {
      const key = cols[d.column.index];
      if (d.section === 'head' && (key === 'in' || key === 'out' || key === 'amount' || key === 'balance')) d.cell.styles.halign = 'right';
      if (d.section === 'body' && rows.length) {
        const tone = amountTone(rows[d.row.index], key);
        if (tone) d.cell.styles.textColor = TONE_RGB[tone];
      }
      if (d.section === 'foot') {
        const text = String(d.cell.raw ?? '');
        if (key === 'in' || text.startsWith('+')) d.cell.styles.textColor = GREEN;
        else if (key === 'out' || text.startsWith('-')) d.cell.styles.textColor = RED;
        if (key === 'in' || key === 'out' || key === 'amount') d.cell.styles.halign = 'right';
      }
    },
  });

  // Totals per category
  if (o.categoryTotals) {
    const cats = categoryTotals(data, spec);
    for (const side of o.show === 'all' ? (['out', 'in'] as const) : [o.show]) {
      const list = cats.filter((t) => t.side === side);
      if (!list.length) continue;
      let y = lastY() + 30;
      if (y > H - 120) {
        doc.addPage();
        y = 56;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(...INK);
      doc.text(side === 'out' ? 'Spending by category' : 'Income by category', M, y);
      const total = list.reduce((t, c) => t + c.amount, 0);
      const count = list.reduce((t, c) => t + c.count, 0);
      autoTable(doc, {
        startY: y + 8,
        margin,
        head: [['Category', 'Entries', 'Amount', 'Share']],
        body: list.map((t) => [pdfSafe(t.name), String(t.count), num(t.amount), `${t.share < 1 ? '<1' : t.share.toFixed(0)}%`]),
        foot: [['Total', String(count), num(total), '100%']],
        showFoot: 'lastPage',
        styles: { fontSize: 8.5, cellPadding: 4, textColor: INK },
        headStyles: { fillColor: INK, textColor: [243, 220, 160] },
        footStyles: { fillColor: [243, 236, 220], textColor: INK, fontStyle: 'bold' },
        alternateRowStyles: { fillColor: [248, 245, 238] },
        columnStyles: { 1: { halign: 'right', cellWidth: 'wrap' }, 2: { halign: 'right', cellWidth: 'wrap', textColor: side === 'out' ? RED : GREEN }, 3: { halign: 'right', cellWidth: 'wrap' } },
        didParseCell: (d) => {
          if (d.section === 'head' || d.section === 'foot') {
            if (d.column.index > 0) d.cell.styles.halign = 'right';
          }
        },
      });
    }
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text('InOutly · Daily Money Tracker', M, H - 20);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 20, { align: 'right' });
  }
  return saveFile(doc.output('blob'), `${spec.fileName ?? `InOutly_${stamp()}`}.pdf`, 'InOutly PDF report');
}
