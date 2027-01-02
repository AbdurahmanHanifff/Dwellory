// Persist the local demo portfolio and report failures instead of silently losing edits.
export function persistLocalData(storage, key, data) {
  try {
    storage.setItem(key, JSON.stringify(data));
    return "";
  } catch {
    return "This browser could not save your local data. Changes may be lost when you close or refresh the app. Download a backup from Reports.";
  }
}


const RECOVERY_WARNING = "Saved local data could not be read or validated. Dwellory has not overwritten the saved copy. Import a valid backup or deliberately reset the sample data before continuing.";

export function readLocalData(storage, key, fallback, validate) {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return { data: fallback(), warning: "", canPersist: true };
    const value = JSON.parse(raw);
    if (!validate(value)) return { data: fallback(), warning: RECOVERY_WARNING, canPersist: false };
    return { data: value, warning: "", canPersist: true };
  } catch {
    return { data: fallback(), warning: RECOVERY_WARNING, canPersist: false };
  }
}
