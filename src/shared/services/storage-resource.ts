import { toError, type StorageAdapter } from './storage-adapter'

export interface StorageSnapshot<T> {
  readonly value: T
  readonly isLoading: boolean
  readonly isSaving: boolean
  readonly error: string | null
}

/** One subscribed resource per record, shared by all consumers in this page. */
export class StorageResource<T> {
  private snapshot: StorageSnapshot<T>
  private listeners = new Set<() => void>()
  private unsubscribeStorage?: () => void
  private loading?: Promise<void>
  private initialized = false
  private revision = 0
  private mutationRevision = 0
  private latestSaveError: string | null = null
  private pending = 0
  private adapter: () => StorageAdapter
  private key: string
  private normalize: (value: unknown) => T
  private initialize: () => Promise<T>

  constructor(options: {
    key: string
    defaultValue: T
    adapter: () => StorageAdapter
    normalize: (value: unknown) => T
    initialize: () => Promise<T>
  }) {
    this.snapshot = { value: options.defaultValue, isLoading: true, isSaving: false, error: null }
    this.adapter = options.adapter
    this.key = options.key
    this.normalize = options.normalize
    this.initialize = options.initialize
  }

  getSnapshot = (): StorageSnapshot<T> => this.snapshot

  private publish(patch: Partial<StorageSnapshot<T>>) {
    this.snapshot = { ...this.snapshot, ...patch }
    this.listeners.forEach((listener) => listener())
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    if (!this.unsubscribeStorage) {
      this.initialized = false
      try {
        this.unsubscribeStorage = this.adapter().subscribe<unknown>(this.key, (value, error) => {
          this.revision += 1
          try {
            if (error) throw error
            this.publish({
              value: this.normalize(value),
              isLoading: false,
              error: this.latestSaveError,
            })
          } catch (reason) {
            // A bad external record must not discard the last valid view or fail another tab's write.
            this.publish({ isLoading: false, error: toError(reason).message })
          }
        })
      } catch (error) {
        this.publish({ isLoading: false, error: toError(error).message })
      }
    }
    return () => {
      this.listeners.delete(listener)
      if (this.listeners.size === 0) {
        this.unsubscribeStorage?.()
        this.unsubscribeStorage = undefined
      }
    }
  }

  ensureLoaded = (): Promise<void> => {
    if (this.initialized) return Promise.resolve()
    return this.retry()
  }

  retry = (): Promise<void> => {
    if (this.loading) return this.loading
    this.latestSaveError = null
    this.publish({ isLoading: true, error: null })
    const revision = this.revision
    this.loading = Promise.resolve()
      .then(this.initialize)
      .then((value) => {
        if (revision === this.revision) this.publish({ value, error: this.latestSaveError })
      })
      .catch((error: unknown) => {
        if (revision === this.revision)
          this.publish({
            error: this.latestSaveError ?? toError(error, '本机数据读取失败，请重试。').message,
          })
      })
      .finally(() => {
        this.initialized = true
        this.loading = undefined
        this.publish({ isLoading: false })
      })
    return this.loading
  }

  async run<R>(operation: () => Promise<R>): Promise<R> {
    const mutation = ++this.mutationRevision
    this.latestSaveError = null
    this.pending += 1
    this.publish({ isSaving: true, error: null })
    try {
      const result = await operation()
      const revision = this.revision
      try {
        const value = await this.adapter().read<unknown>(this.key)
        if (revision === this.revision)
          this.publish({ value: this.normalize(value), error: this.latestSaveError })
      } catch {
        // The command already committed. Rejecting it would invite a duplicate add/upload.
        // Keep the valid view, and expose a refresh problem without replaying the command.
        if (revision === this.revision && mutation === this.mutationRevision)
          this.publish({
            error: this.latestSaveError ?? '修改已保存，但页面数据暂时无法刷新，请重新读取。',
          })
      }
      return result
    } catch (error) {
      if (mutation === this.mutationRevision) {
        this.latestSaveError = toError(error).message
        this.publish({ error: this.latestSaveError })
      }
      throw error
    } finally {
      this.pending -= 1
      this.publish({ isSaving: this.pending > 0 })
    }
  }
}
