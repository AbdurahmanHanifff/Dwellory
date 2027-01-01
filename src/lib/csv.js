// Spreadsheet export. Defuse formulas even when whitespace/control characters precede them.
const cell = (value) => {
  let s = String(value ?? "");
  if (typeof value !== "number" && /^[\u0000-\u0020]*[=+\-@]/.test(s)) s = \`'\${s}\`;
  return /[",\r\n]/.test(s) ? \`"\${s.replaceAll('"', '""')}"\` : s;
};

// The leading byte-order mark makes Excel read this as UTF-8.
export const toCsv = (rows) => "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
