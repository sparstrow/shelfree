import { describe, expect, it } from 'vitest'
import { fitTabs } from './tab-overflow'

const widths = [80, 60, 90, 70, 100, 80]

describe('fitTabs', () => {
  it('shows every tab when they all fit', () => {
    expect(fitTabs({ widths, available: 1000, gap: 20, moreWidth: 70, active: 0 })).toEqual({ visible: [0, 1, 2, 3, 4, 5], hidden: [] })
  })

  it('moves the tabs that do not fit into More, in order', () => {
    // room = 400 - 70 - 20 = 310 → 80 + 20 + 60 + 20 + 90 = 270 fits; + 20 + 70 = 360 does not.
    expect(fitTabs({ widths, available: 400, gap: 20, moreWidth: 70, active: 1 })).toEqual({ visible: [0, 1, 2], hidden: [3, 4, 5] })
  })

  it('keeps the open tab in the strip, giving up the last visible ones', () => {
    // active = 4 (100 wide): 80 + 20 + 60 + 20 + 100 = 280 ≤ 310, so tab 2 goes to More.
    expect(fitTabs({ widths, available: 400, gap: 20, moreWidth: 70, active: 4 })).toEqual({ visible: [0, 1, 4], hidden: [2, 3, 5] })
  })

  it('always shows the open tab, even when nothing else fits', () => {
    expect(fitTabs({ widths, available: 120, gap: 20, moreWidth: 70, active: 5 })).toEqual({ visible: [5], hidden: [0, 1, 2, 3, 4] })
  })

  it('handles no tabs', () => {
    expect(fitTabs({ widths: [], available: 100, gap: 20, moreWidth: 70, active: 0 })).toEqual({ visible: [], hidden: [] })
  })
})
