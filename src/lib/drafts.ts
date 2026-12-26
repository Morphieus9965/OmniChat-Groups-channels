const DB = 'omnichat';
const STORE = 'drafts';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveDraft(spaceId: number, text: string) {
  try {
    const db = await open();
    const tx = db.transaction(STORE, 'readwrite');
    if (!text) tx.objectStore(STORE).delete(String(spaceId));
    else tx.objectStore(STORE).put({ text, at: Date.now() }, String(spaceId));
  } catch { /* ignore */ }
}

export async function loadDraft(spaceId: number): Promise<string> {
  try {
    const db = await open();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE, 'readonly');
      const req = tx.objectStore(STORE).get(String(spaceId));
      req.onsuccess = () => resolve(req.result?.text || '');
      req.onerror = () => resolve('');
    });
  } catch {
    return '';
  }
}

export async function clearDraft(spaceId: number) {
  await saveDraft(spaceId, '');
}
