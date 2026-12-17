import type { Hotel, TravelRecord, WishItem } from '../types'

const DB_NAME = 'travel-jot-local'
const DB_VERSION = 1

let dbPromise: Promise<IDBDatabase> | null = null

function openDatabase() {
  if (!dbPromise) {
    dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains('records')) {
          db.createObjectStore('records', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('wishlist')) {
          db.createObjectStore('wishlist', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error ?? new Error('无法打开本地数据库'))
    })
  }
  return dbPromise
}

function requestResult<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('本地数据读写失败'))
  })
}

function transactionDone(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('本地数据保存失败'))
    transaction.onabort = () => reject(transaction.error ?? new Error('本地数据保存已取消'))
  })
}

export async function getAllRecords() {
  const db = await openDatabase()
  const tx = db.transaction('records', 'readonly')
  return requestResult(tx.objectStore('records').getAll() as IDBRequest<TravelRecord[]>)
}

export async function putRecord(record: TravelRecord) {
  const db = await openDatabase()
  const tx = db.transaction('records', 'readwrite')
  tx.objectStore('records').put(record)
  await transactionDone(tx)
}

export async function deleteRecordFromDb(id: string) {
  const db = await openDatabase()
  const tx = db.transaction('records', 'readwrite')
  tx.objectStore('records').delete(id)
  await transactionDone(tx)
}

export async function getAllWishlist() {
  const db = await openDatabase()
  const tx = db.transaction('wishlist', 'readonly')
  return requestResult(tx.objectStore('wishlist').getAll() as IDBRequest<WishItem[]>)
}

export async function putWishItem(item: WishItem) {
  const db = await openDatabase()
  const tx = db.transaction('wishlist', 'readwrite')
  tx.objectStore('wishlist').put(item)
  await transactionDone(tx)
}

export async function deleteWishItemFromDb(id: string) {
  const db = await openDatabase()
  const tx = db.transaction('wishlist', 'readwrite')
  tx.objectStore('wishlist').delete(id)
  await transactionDone(tx)
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const db = await openDatabase()
  const tx = db.transaction('meta', 'readonly')
  const row = await requestResult(tx.objectStore('meta').get(key) as IDBRequest<{ key: string; value: T } | undefined>)
  return row?.value ?? null
}

export async function setMeta<T>(key: string, value: T | null) {
  const db = await openDatabase()
  const tx = db.transaction('meta', 'readwrite')
  const store = tx.objectStore('meta')
  if (value === null) store.delete(key)
  else store.put({ key, value })
  await transactionDone(tx)
}

export async function getHotel() {
  return getMeta<Hotel>('hotel')
}

export async function saveHotel(hotel: Hotel | null) {
  await setMeta('hotel', hotel)
}
