// Saved-job logic. No I/O here so it stays trivially testable.
export function isValidJobId(id) {
  return typeof id === "string" && id.trim().length > 0;
}

/** Returns a new array; never mutates the input. */
export function addSaved(savedIds, jobId) {
  const ids = Array.isArray(savedIds) ? savedIds : [];
  if (ids.includes(jobId)) return { ids: ids.slice(), added: false };
  return { ids: [...ids, jobId], added: true };
}

export function removeSaved(savedIds, jobId) {
  const ids = Array.isArray(savedIds) ? savedIds : [];
  if (!ids.includes(jobId)) return { ids: ids.slice(), removed: false };
  return { ids: ids.filter((id) => id !== jobId), removed: true };
}

/** Map saved ids to job objects, dropping ids that no longer exist. */
export function joinSaved(savedIds, jobs) {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  return savedIds.map((id) => byId.get(id)).filter(Boolean);
}

/** Defensive parse of whatever is on disk. */
export function normalizeSaved(parsed) {
  const ids = Array.isArray(parsed) ? parsed : parsed?.jobIds;
  if (!Array.isArray(ids)) return [];
  const seen = new Set();
  return ids.filter((id) => typeof id === "string" && id && !seen.has(id) && seen.add(id));
}