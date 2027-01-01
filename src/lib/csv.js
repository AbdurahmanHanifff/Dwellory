// Spreadsheet export. Text starting with = + - @ is prefixed so it is not run as a formula.
const cell = (value) => {
  let s = String(value ?? "");
  if (typeof value !== "number" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

// The leading byte-order mark makes Excel read the file as UTF-8.
export const toCsv = (rows) => "\uFEFF" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
