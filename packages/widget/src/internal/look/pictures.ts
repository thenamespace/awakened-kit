const cache = new Map<string, Promise<HTMLImageElement | null>>()

/**
 * A picture whose pixels can be read, or `null` when it does not load or its server does not let other websites read it.
 *
 * @internal
 */
export const loadPicture = (url: string): Promise<HTMLImageElement | null> => {
  const known = cache.get(url)
  if (known !== undefined) return known
  const loading = new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image()
    if (!/^(?:data|blob):/iu.test(url)) image.crossOrigin = "anonymous"
    image.onload = () => resolve(image)
    image.onerror = () => {
      // It may work the next time.
      cache.delete(url)
      resolve(null)
    }
    image.src = url
  })
  cache.set(url, loading)

  return loading
}
