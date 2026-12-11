const DB_NAME = "ironmacro-offline";
const DB_VERSION = 1;

export function offlineStoreAvailable(): boolean {
  return typeof indexedDB !== "undefined";
}

export function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("documents")) db.createObjectStore("documents");
      if (!db.objectStoreNames.contains("foods")) db.createObjectStore("foods", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open offline storage."));
  });
}

export function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Offline storage request failed."));
  });
}

export async function readOfflineDocument<T>(key: string): Promise<T | null> {
  if (!offlineStoreAvailable()) return null;
  const db = await openOfflineDb();
  try {
    const value = await requestToPromise<T | undefined>(
      db.transaction("documents").objectStore("documents").get(key),
    );
    return value ?? null;
  } finally {
    db.close();
  }
}

export async function deleteOfflineDocument(key: string): Promise<void> {
  if (!offlineStoreAvailable()) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction("documents", "readwrite");
    tx.objectStore("documents").delete(key);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function writeOfflineDocument(key: string, value: unknown): Promise<void> {
  if (!offlineStoreAvailable()) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction("documents", "readwrite");
    tx.objectStore("documents").put(value, key);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

export async function readAllFoods<T>(): Promise<T[]> {
  if (!offlineStoreAvailable()) return [];
  const db = await openOfflineDb();
  try {
    const value = await requestToPromise<T[]>(db.transaction("foods").objectStore("foods").getAll());
    return value ?? [];
  } finally {
    db.close();
  }
}

export async function putFoods(foods: readonly { id: number }[]): Promise<void> {
  if (!offlineStoreAvailable() || foods.length === 0) return;
  const db = await openOfflineDb();
  try {
    const tx = db.transaction("foods", "readwrite");
    const store = tx.objectStore("foods");
    for (const food of foods) store.put(food);
    await transactionDone(tx);
  } finally {
    db.close();
  }
}

function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error("Offline storage transaction aborted."));
    tx.onerror = () => reject(tx.error ?? new Error("Offline storage transaction failed."));
  });
}
