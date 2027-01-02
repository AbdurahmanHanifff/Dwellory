import { isValidBackup } from "./validation.js";

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

const byteLength = (value) => new TextEncoder().encode(value).byteLength;

export function serializeBackup(data) {
  if (!isValidBackup(data)) throw new Error("The current records do not form a valid backup. Fix the invalid records before exporting.");
  const content = JSON.stringify(data, null, 2);
  if (byteLength(content) > MAX_BACKUP_BYTES) {
    throw new Error("This backup is larger than 5 MB and cannot be imported by Dwellory. Export a smaller portfolio or split the data before backing it up.");
  }
  return content;
}

export async function parseBackupFile(file) {
  if (!file || typeof file.text !== "function") throw new Error("Choose a valid Dwellory JSON backup.");
  if (!Number.isFinite(file.size) || file.size < 0 || file.size > MAX_BACKUP_BYTES) {
    throw new Error("Backup files must be 5 MB or smaller.");
  }
  const content = await file.text();
  if (byteLength(content) > MAX_BACKUP_BYTES) throw new Error("Backup files must be 5 MB or smaller.");
  let value;
  try {
    value = JSON.parse(content);
  } catch {
    throw new Error("The selected file is not valid JSON.");
  }
  if (!isValidBackup(value)) throw new Error("Backup format is invalid or contains unsupported records.");
  return value;
}
