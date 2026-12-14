import { useCallback, useState } from 'react'
import { useSettings } from '@/shared/contexts/SettingsContext'
import { useAssetUrl } from '@/shared/hooks/useAssetUrl'
import { settingsResource } from '@/shared/services/app-data'
import { toError } from '@/shared/services/storage-adapter'
import { getBackgroundImageService } from '../services/image-storage'

interface UseBackgroundResult {
  readonly imageUrl: string | null
  readonly isLoading: boolean
  readonly error: string | null
  readonly uploadImage: (file: File) => Promise<void>
  readonly clearImage: () => Promise<void>
  readonly retry: () => Promise<void>
}

export function useBackground(): UseBackgroundResult {
  const { settings } = useSettings()
  const asset = useAssetUrl(
    settings.background.mode === 'image' ? settings.background.assetId : undefined,
  )
  const retryAsset = asset.retry
  const [pending, setPending] = useState(0)
  const [operationError, setOperationError] = useState<string | null>(null)

  const run = useCallback(async (operation: () => Promise<void>) => {
    setPending((count) => count + 1)
    setOperationError(null)
    try {
      await settingsResource.run(operation)
    } catch (error) {
      setOperationError(toError(error).message)
      throw error
    } finally {
      setPending((count) => count - 1)
    }
  }, [])

  const uploadImage = useCallback(
    (file: File) => run(() => getBackgroundImageService().uploadImage(file)),
    [run],
  )
  const clearImage = useCallback(() => run(() => getBackgroundImageService().clearImage()), [run])
  const retry = useCallback(async () => {
    setOperationError(null)
    await settingsResource.retry()
    await retryAsset()
  }, [retryAsset])

  return {
    imageUrl: asset.url,
    isLoading: asset.isLoading || pending > 0,
    error: operationError ?? asset.error,
    uploadImage,
    clearImage,
    retry,
  }
}
