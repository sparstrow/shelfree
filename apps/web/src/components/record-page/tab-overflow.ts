/**
 * Which tabs fit in the record page's tab strip. Tabs keep their order; the ones that don't fit move into a
 * **More** menu at the end. The open tab is always shown in the strip (it takes the last visible place).
 * Pure: widths are measured by the caller.
 */
export function fitTabs(input: {
  /** Width of each tab button, in order. */
  widths: readonly number[]
  /** Room inside the strip (padding already taken off). */
  available: number
  /** Space between buttons. */
  gap: number
  /** Width of the More button. */
  moreWidth: number
  /** Index of the open tab. */
  active: number
}): { visible: number[]; hidden: number[] } {
  const { widths, available, gap, moreWidth, active } = input
  const all = widths.map((_, i) => i)
  const total = widths.reduce((sum, w) => sum + w, 0) + gap * Math.max(0, widths.length - 1)
  if (widths.length === 0 || total <= available) return { visible: all, hidden: [] }

  const room = available - moreWidth - gap
  const visible: number[] = []
  let used = 0
  for (const i of all) {
    const next = used + (visible.length > 0 ? gap : 0) + widths[i]
    if (next > room) break
    visible.push(i)
    used = next
  }
  if (active >= 0 && active < widths.length && !visible.includes(active)) {
    // Make room for the open tab by giving up the last visible ones.
    const need = () => used + (visible.length > 0 ? gap : 0) + widths[active]
    while (visible.length > 0 && need() > room) {
      const dropped = visible.pop() as number
      used -= widths[dropped] + (visible.length > 0 ? gap : 0)
    }
    visible.push(active)
  }
  return { visible, hidden: all.filter((i) => !visible.includes(i)) }
}
