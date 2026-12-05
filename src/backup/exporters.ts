import type { AppData } from '../state/data';
import { balanceAfter, deltaFor, rowsInRange, summarize, type AccountScope } from '../lib/ledger';
import { format } from '../lib/dates';
import { currencySymbol } from '../lib/money';
import { saveFile } from '../native/platform';

type SaveResult = 'downloaded' | 'shared';

export interface ExportRow {
  date: Date;
  type: string;
  category: string;
  account: string;
  note: string;
  inAmt: number;
  outAmt: number;
  balance: number;
}

export interface ExportSpec {
  start: number;
  end: number;
  scope: AccountScope;
  title: string;
  currency: string;
}

/** Rows newest first (same order as the app), amounts in major units. */
export function buildExportRows(data: AppData, spec: ExportSpec): ExportRow[] {
  return rowsInRange(data.ledger, spec.start, spec.end, spec.scope)
    .slice()
    .reverse()
    .map((row) => {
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
        balance: balanceAfter(row, spec.scope) / 100,
      };
    });
}

const stamp = () => format(Date.now(), 'yyyy-MM-dd_HHmm');

export async function exportExcel(data: AppData, spec: ExportSpec): Promise<SaveResult> {
  const XLSX = await import('xlsx');
  const rows = buildExportRows(data, spec);
  const s = summarize(data.ledger, spec.start, spec.end, spec.scope);
  const header = ['Date', 'Time', 'Type', 'Category', 'Account', 'Note', 'In', 'Out', 'Balance'];
  const body = rows.map((r) => [format(r.date, 'yyyy-MM-dd'), format(r.date, 'HH:mm'), r.type, r.category, r.account, r.note, r.inAmt || null, r.outAmt || null, r.balance]);
  const ws = XLSX.utils.aoa_to_sheet([header, ...body]);
  ws['!cols'] = [{ wch: 11 }, { wch: 6 }, { wch: 10 }, { wch: 16 }, { wch: 16 }, { wch: 32 }, { wch: 14 }, { wch: 14 }, { wch: 16 }];
  const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1');
  for (let R = 1; R <= range.e.r; R++) {
    for (const C of [6, 7, 8]) {
      const cell = ws[XLSX.utils.encode_cell({ r: R, c: C })];
      if (cell && typeof cell.v === 'number') cell.z = '#,##0.00';
    }
  }
  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['InOutly report', spec.title],
    ['Currency', spec.currency],
    ['From', format(spec.start, 'yyyy-MM-dd')],
    ['To', format(spec.end, 'yyyy-MM-dd')],
    [],
    ['Opening balance', s.opening / 100],
    ['Total in', s.in / 100],
    ['Total out', s.out / 100],
    ['Adjustments', s.adjustments / 100],
    ['Transfers in', s.transfersIn / 100],
    ['Transfers out', s.transfersOut / 100],
    ['Closing balance', s.closing / 100],
  ]);
  summarySheet['!cols'] = [{ wch: 18 }, { wch: 24 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Entries');
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Summary');
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  return saveFile(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `InOutly_${stamp()}.xlsx`, 'InOutly Excel report');
}

function csvCell(v: string | number | null): string {
  if (v === null) return '';
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCSV(data: AppData, spec: ExportSpec): Promise<SaveResult> {
  const rows = buildExportRows(data, spec);
  const lines = [
    ['Date', 'Time', 'Type', 'Category', 'Account', 'Note', 'In', 'Out', 'Balance'].join(','),
    ...rows.map((r) =>
      [format(r.date, 'yyyy-MM-dd'), format(r.date, 'HH:mm'), r.type, r.category, r.account, r.note, r.inAmt ? r.inAmt.toFixed(2) : '', r.outAmt ? r.outAmt.toFixed(2) : '', r.balance.toFixed(2)]
        .map(csvCell)
        .join(','),
    ),
  ];
  return saveFile(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), `InOutly_${stamp()}.csv`, 'InOutly CSV report');
}

export async function exportPDF(data: AppData, spec: ExportSpec): Promise<SaveResult> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const rows = buildExportRows(data, spec);
  const s = summarize(data.ledger, spec.start, spec.end, spec.scope);
  const sym = currencySymbol(spec.currency).replace(/[^\x20-\x7E]/g, '') || spec.currency;
  const n = (v: number) => (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const gold: [number, number, number] = [184, 137, 58];

  doc.setFont('times', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...gold);
  doc.text('InOutly', 40, 54);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90);
  doc.text(spec.title, 40, 72);
  doc.text(`Generated ${format(Date.now(), 'd MMM yyyy, h:mm a')} · Amounts in ${sym}`, 40, 86);

  autoTable(doc, {
    startY: 102,
    theme: 'plain',
    styles: { fontSize: 10, cellPadding: 4 },
    head: [['Opening', 'Total in', 'Total out', 'Closing']],
    body: [[n(s.opening / 100), n(s.in / 100), n(s.out / 100), n(s.closing / 100)]],
    headStyles: { textColor: 120, fontStyle: 'normal' },
    bodyStyles: { fontStyle: 'bold' },
  });

  autoTable(doc, {
    startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 14,
    head: [['Date', 'Note', 'Category', 'Account', 'In', 'Out', 'Balance']],
    body: rows.map((r) => [format(r.date, 'dd MMM yy'), r.note, r.category || r.type, r.account.replace('→', '>'), r.inAmt ? n(r.inAmt) : '', r.outAmt ? n(r.outAmt) : '', n(r.balance)]),
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [24, 22, 18], textColor: [243, 220, 160] },
    alternateRowStyles: { fillColor: [248, 245, 238] },
    columnStyles: { 4: { halign: 'right', textColor: [11, 122, 75] }, 5: { halign: 'right', textColor: [194, 53, 47] }, 6: { halign: 'right', fontStyle: 'bold' } },
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`InOutly · Page ${doc.getNumberOfPages()}`, 40, doc.internal.pageSize.getHeight() - 20);
    },
  });
  return saveFile(doc.output('blob'), `InOutly_${stamp()}.pdf`, 'InOutly PDF report');
}
