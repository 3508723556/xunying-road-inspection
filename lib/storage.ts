import { restoreBatch } from './domain';
import type { Batch } from './types';
const open = () => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('xunying-inspection-v1', 1);
  request.onupgradeneeded = () => request.result.createObjectStore('batches');
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(new Error('无法打开本地保存空间。'));
});
export async function loadBatch(key='current'): Promise<Batch | null> {
  const db = await open();
  try { return await new Promise((resolve, reject) => {
    const r = db.transaction('batches').objectStore('batches').get(key);
    r.onsuccess = () => { try { resolve(r.result ? restoreBatch(r.result) : null); } catch (e) { reject(e); } };
    r.onerror = () => reject(r.error);
  }); } finally { db.close(); }
}
export async function saveBatch(batch: Batch | null) {
  const db = await open();
  try { await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('batches', 'readwrite');
    const store = tx.objectStore('batches');
    if (batch) { store.put(batch, 'current'); if(batch.video.assetId)store.put(batch,'channel:'+batch.video.assetId); } else store.delete('current');
    tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error);
  }); } finally { db.close(); }
}

export async function clearChannel(assetId:string){const db=await open();try{await new Promise<void>((resolve,reject)=>{const tx=db.transaction('batches','readwrite');tx.objectStore('batches').delete('channel:'+assetId);tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);});}finally{db.close();}}
