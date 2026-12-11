/** A data file could not be downloaded or parsed. Base class for the more specific errors. */
export class ResourceLoadError extends Error {
  override name = 'ResourceLoadError'
}

/** Download `url` and parse it as JSON. `label` names the file in error messages. */
export async function fetchJson(
  url: string,
  label: string,
  fetchFn?: typeof fetch,
): Promise<unknown> {
  const doFetch = fetchFn ?? ((input: string) => fetch(input))

  let response: Response
  try {
    response = await doFetch(url)
  } catch (cause) {
    throw new ResourceLoadError(`Could not download the ${label}`, { cause })
  }
  if (!response.ok) {
    throw new ResourceLoadError(`Could not download the ${label} (HTTP ${String(response.status)})`)
  }
  try {
    return (await response.json()) as unknown
  } catch (cause) {
    throw new ResourceLoadError(`The ${label} is not valid JSON`, { cause })
  }
}
