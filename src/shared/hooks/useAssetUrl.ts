import { useCallback, useEffect, useRef, useState } from 'react'
import { getAssetStore } from '../services/asset-store'
import { toError } from '../services/storage-adapter'
import {
  cacheStartupImage,
  readFirstFrameImage,
  readStartupImage,
} from '../services/startup-images'

interface AssetUrlState {
  readonly id: string | undefined
  readonly url: string | null
  readonly isLoading: boolean
  readonly error: string | null
}

export function useAssetUrl(assetId?: string) {
  const revision = useRef(0)
  const objectUrl = useRef<string | null>(null)
  const [state, setState] = useState<AssetUrlState>(() => ({
    id: assetId,
    url: readFirstFrameImage(assetId) ?? null,
    isLoading: Boolean(assetId),
    error: null,
  }))

  const retry = useCallback(async (): Promise<void> => {
    const request = ++revision.current
    // Starting after this microtask keeps effect setup synchronous and lets a discarded mount cancel the read.
    await Promise.resolve()
    if (request !== revision.current) return
    if (!assetId) {
      setState({ id: undefined, url: null, isLoading: false, error: null })
      return
    }
    const cachedUrl = readStartupImage(assetId)
    setState({ id: assetId, url: cachedUrl ?? null, isLoading: true, error: null })
    try {
      const blob = await getAssetStore().get(assetId)
      if (request !== revision.current) return
      if (!blob) throw new Error('这张本机图片已不可用，请重新上传。')
      const next = cachedUrl ?? URL.createObjectURL(blob)
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = cachedUrl ? null : next
      setState({ id: assetId, url: next, isLoading: false, error: null })
      if (!cachedUrl) void cacheStartupImage(assetId, blob)
    } catch (error) {
      if (request === revision.current)
        setState({ id: assetId, url: null, isLoading: false, error: toError(error).message })
    }
  }, [assetId])

  useEffect(() => {
    void retry()
    return () => {
      revision.current += 1
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
      objectUrl.current = null
    }
  }, [retry])

  const current = state.id === assetId
  return {
    url: assetId && current ? state.url : null,
    isLoading: Boolean(assetId) && (!current || state.isLoading),
    error: assetId && current ? state.error : null,
    retry,
  }
}
