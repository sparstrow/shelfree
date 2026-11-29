/**
 * Short-lived UI state for the top-bar reminders bell popover.
 * Shared so the summary toast's *Show* button and `Alt+B` can open the bell.
 */
import { create } from 'zustand'

interface BellState {
  open: boolean
  setOpen: (open: boolean) => void
  toggle: () => void
}

export const useBellStore = create<BellState>()((set) => ({
  open: false,
  setOpen: (open) => set({ open }),
  toggle: () => set((s) => ({ open: !s.open })),
}))
