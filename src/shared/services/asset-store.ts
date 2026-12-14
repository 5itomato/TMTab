export interface AssetStore {
  get(id: string): Promise<Blob | undefined>
  put(blob: Blob, id?: string): Promise<string>
  remove(id: string): Promise<void>
}

export const ASSET_DATABASE = 'tmt-tab-assets'
const STORE = 'images'

export function createIndexedDbAssetStore(databaseName = ASSET_DATABASE): AssetStore {
  let databasePromise: Promise<IDBDatabase> | undefined
  function open(): Promise<IDBDatabase> {
    if (!databasePromise) {
      let abandoned = false
      const opening = new Promise<IDBDatabase>((resolve, reject) => {
        if (typeof indexedDB === 'undefined') {
          reject(new Error('浏览器无法访问本机图片库，请检查隐私设置后重试。'))
          return
        }
        const request = indexedDB.open(databaseName, 1)
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE))
            request.result.createObjectStore(STORE)
        }
        request.onsuccess = () => {
          const database = request.result
          // A rejected open request can still succeed after the blocking tab closes.
          if (abandoned) {
            database.close()
            return
          }
          const invalidate = () => {
            if (databasePromise === opening) databasePromise = undefined
          }
          database.onclose = invalidate
          database.onversionchange = () => {
            database.close()
            invalidate()
          }
          resolve(database)
        }
        request.onerror = () => reject(request.error ?? new Error('无法打开本机图片库。'))
        request.onblocked = () => {
          abandoned = true
          reject(new Error('图片库正在更新，请关闭其它 TMTab 标签页后重试。'))
        }
      })
      databasePromise = opening
      void opening.catch(() => {
        if (databasePromise === opening) databasePromise = undefined
      })
    }
    return databasePromise
  }

  async function run<T>(
    mode: IDBTransactionMode,
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    const database = await open()
    return new Promise<T>((resolve, reject) => {
      const transaction = database.transaction(STORE, mode)
      const request = operation(transaction.objectStore(STORE))
      transaction.oncomplete = () => resolve(request.result)
      transaction.onabort = () =>
        reject(
          transaction.error ?? request.error ?? new Error('图片保存失败，本机存储空间可能不足。'),
        )
      transaction.onerror = () =>
        reject(transaction.error ?? request.error ?? new Error('无法访问本机图片。'))
    })
  }

  return {
    async get(id) {
      return (await run('readonly', (store) => store.get(id))) as Blob | undefined
    },
    async put(blob, id = crypto.randomUUID()) {
      await run('readwrite', (store) => store.put(blob, id))
      return id
    },
    async remove(id) {
      await run('readwrite', (store) => store.delete(id))
    },
  }
}

export function createMemoryAssetStore(): AssetStore {
  const values = new Map<string, Blob>()
  return {
    async get(id) {
      return values.get(id)
    },
    async put(blob, id = crypto.randomUUID()) {
      values.set(id, blob)
      return id
    },
    async remove(id) {
      values.delete(id)
    },
  }
}

let assetStore: AssetStore | undefined
export function getAssetStore(): AssetStore {
  assetStore ??= createIndexedDbAssetStore()
  return assetStore
}
