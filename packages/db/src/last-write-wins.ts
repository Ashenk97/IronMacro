/**
 * Last-write-wins for a row that exists on more than one device.
 * A missing local timestamp accepts the remote row. A missing or unreadable
 * remote timestamp never overwrites local state. Equal timestamps stay put,
 * so a replay of the same write does not revert a newer log.
 */
export function remoteIsNewer(
  remoteUpdatedAt: string | null | undefined,
  localUpdatedAt: string | null | undefined,
): boolean {
  const remote = timestamp(remoteUpdatedAt);
  if (remote === null) return false;
  const local = timestamp(localUpdatedAt);
  if (local === null) return true;
  return remote > local;
}

function timestamp(value: string | null | undefined): number | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}
