/**
 * Parses and clamps pagination query parameters to prevent unbounded database queries,
 * negative offsets, or NaN values.
 */
export function parsePaginationParams(
  pageInput: unknown,
  limitInput: unknown,
  defaultLimit = 25,
  maxLimit = 100
): { page: number; limit: number; skip: number } {
  const rawPage = Number.parseInt(String(pageInput ?? '1'), 10);
  const rawLimit = Number.parseInt(String(limitInput ?? String(defaultLimit)), 10);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(rawLimit, maxLimit) : defaultLimit;
  const skip = (page - 1) * limit;

  return { page, limit, skip };
}
