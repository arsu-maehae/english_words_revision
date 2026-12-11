/** A problem in the source data or overrides that must stop the build. */
export class DataError extends Error {
  override name = 'DataError'
}
