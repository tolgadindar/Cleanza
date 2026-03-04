export type CsvField<T> = {
  label: string;
  value: (row: T) => string | number | null | undefined;
};

/**
 * Minimal CSV downloader for client pages (UTF-8 with BOM for Excel).
 */
export function downloadCsv<T>(filename: string, rows: T[], fields: CsvField<T>[]) {
  if (!rows.length) return;

  const escape = (val: unknown) => {
    if (val === null || val === undefined) return '';
    const s = String(val);
    if (s.includes('"') || s.includes(',') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const header = fields.map((f) => escape(f.label)).join(',');
  const body = rows
    .map((row) => fields.map((f) => escape(f.value(row))).join(','))
    .join('\n');

  const csv = '\ufeff' + header + '\n' + body; // BOM for Excel
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
