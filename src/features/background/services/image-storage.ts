import { getDataRepository, type DataRepository } from '@/shared/services/data-repository'
import { prepareImage } from '@/shared/services/image-processing'
import { pendingOperations, type LatestOperations } from '@/shared/services/pending-operations'
import { STORAGE_KEYS } from '@/shared/constants/storage-keys'

export function createBackgroundImageService(
  repository: DataRepository,
  transform: typeof prepareImage = prepareImage,
  operations: LatestOperations = pendingOperations,
) {
  async function clean(id?: string) {
    try {
      await repository.removeUnusedAsset(id)
    } catch {
      /* Preserve a successfully saved selection if cleanup fails. */
    }
  }
  return {
    async uploadImage(file: File): Promise<void> {
      const isCurrent = operations.begin('background')
      let assetId: string | undefined
      let committed = false
      try {
        const [restoreEpoch, blob] = await Promise.all([
          repository.adapter.read<unknown>(STORAGE_KEYS.RESTORE_EPOCH),
          transform(file, 'background'),
        ])
        if (!isCurrent()) return
        assetId = await repository.assets.put(blob)
        if (!isCurrent()) return
        let previousAssetId: string | undefined
        const next = await repository.updateSettings(
          (current) => {
            previousAssetId = current.background.assetId
            return { background: { mode: 'image', assetId } }
          },
          async (transaction) => {
            const currentEpoch = await transaction.read<unknown>(STORAGE_KEYS.RESTORE_EPOCH)
            return isCurrent() && currentEpoch === restoreEpoch
          },
        )
        committed = next.background.assetId === assetId
        if (committed) await clean(previousAssetId)
      } catch (error) {
        if (isCurrent()) throw error
      } finally {
        if (!committed) await clean(assetId)
      }
    },
    async clearImage(): Promise<void> {
      operations.cancel('background')
      let previousAssetId: string | undefined
      await repository.updateSettings((current) => {
        previousAssetId = current.background.assetId
        return { background: { mode: 'builtin', assetId: undefined } }
      })
      await clean(previousAssetId)
    },
  }
}

let service: ReturnType<typeof createBackgroundImageService> | undefined
export function getBackgroundImageService() {
  service ??= createBackgroundImageService(getDataRepository())
  return service
}
