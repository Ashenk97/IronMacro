export function browserOnline(): boolean {
  return typeof navigator === "undefined" || navigator.onLine !== false;
}
