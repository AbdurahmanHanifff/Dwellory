// Calendar dates in the user's own time zone (toISOString would give the UTC day).
export function localDate(now = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export const periodMonth = (now = new Date()) => `${localDate(now).slice(0, 7)}-01`;
