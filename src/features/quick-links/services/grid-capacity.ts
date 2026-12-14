/** Only complete fixed-height rows belong on the current page. */
export function gridCapacity(
  width: number,
  height: number,
  columns: number,
  row: number,
  gap: number,
) {
  if (width <= 0 || height <= 0 || row <= 0) return 1
  return Math.max(1, columns) * Math.max(1, Math.floor((height + gap) / (row + gap)))
}
