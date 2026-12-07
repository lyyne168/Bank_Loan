// CSV serialization with escaping to prevent malformed rows and spreadsheet formula injection.
export const toCsv = (columns, rows) => {
  const cell = (value) => {
    if (value === null || value === undefined) return '';
    let text = value instanceof Date ? value.toISOString() : String(value);
    if (/^[\s]*[=+@-]/.test(text)) text = `'${text}`;
    return `"${text.replace(/"/g, '""')}"`;
  };
  return [columns.map((c) => cell(c.label)).join(','), ...rows.map((row) => columns.map((c) => cell(typeof c.value === 'function' ? c.value(row) : row[c.value])).join(','))].join('\r\n');
};
