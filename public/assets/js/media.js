// Big media files kept in this browser (IndexedDB), so a video picked from the laptop survives a reload
// and the TV tab (same browser, same site) can read it too. Nothing here is uploaded anywhere.
const DB = 'fn-media';
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const run = async (mode, fn) => {
  const db = await open();
  return new Promise((res, rej) => {
    const tx = db.transaction('files', mode);
    const req = fn(tx.objectStore('files'));
    tx.oncomplete = () => { db.close(); res(req && req.result); };
    tx.onerror = tx.onabort = () => { db.close(); rej(tx.error); };
  });
};
export const saveFile = (key, file) => run('readwrite', (s) => s.put(file, key));
export const loadFile = (key) => run('readonly', (s) => s.get(key)).catch(() => null);
export const removeFile = (key) => run('readwrite', (s) => s.delete(key));
