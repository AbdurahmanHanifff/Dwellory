// Persist the local demo portfolio and report failures instead of silently losing edits.
export function persistLocalData(storage, key, data) {
  try {
    storage.setItem(key, JSON.stringify(data));
    return "";
  } catch {
    return "This browser could not save your local data. Changes may be lost when you close or refresh the app. Download a backup from Reports.";
  }
}
