export class SyncRequestError extends Error {
  readonly retryable: boolean;
  readonly offline: boolean;
  readonly stop: boolean;
  readonly conflict: boolean;

  constructor(
    message: string,
    options: { retryable: boolean; offline?: boolean; stop?: boolean; conflict?: boolean },
  ) {
    super(message);
    this.name = "SyncRequestError";
    this.retryable = options.retryable;
    this.offline = options.offline ?? false;
    this.stop = options.stop ?? this.offline;
    this.conflict = options.conflict ?? false;
  }
}

export function asSyncError(error: unknown): SyncRequestError {
  if (error instanceof SyncRequestError) return error;
  return new SyncRequestError("Could not sync this workout.", { retryable: true });
}
