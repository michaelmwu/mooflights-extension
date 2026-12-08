// The extension origin owns this database. Flight-site content scripts cannot open it.
let opening: Promise<IDBDatabase> | undefined;
async function store<T>(mode: IDBTransactionMode, operation: (records: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  opening ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("mooflights-social", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("private");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  }).catch((error: unknown) => {
    opening = undefined;
    throw error;
  });
  const db = await opening;
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("private", mode);
    const request = operation(transaction.objectStore("private"));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
  });
}
export const privateState = {
  read: () => store("readonly", (s) => s.get("current")),
  write: (value: unknown) => store("readwrite", (s) => s.put(value, "current")),
  clear: () => store("readwrite", (s) => s.delete("current")),
};
