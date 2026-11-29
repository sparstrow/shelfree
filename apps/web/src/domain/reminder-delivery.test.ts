import {
  LEADER_PEER_TTL_MS,
  MAX_TIMER_MS,
  bellBadge,
  clampTimer,
  electLeader,
  formatDueStamp,
  formatNextOccurrence,
  notePreview,
  prunePeers,
  quickSnoozePreset,
  timedSnoozePresets,
  toastKey,
} from './reminder-delivery'

describe('prunePeers', () => {
  const now = 100_000

  it('keeps peers within the default 12 s TTL and drops older ones', () => {
    const peers = [
      { id: 'tab-a', seenAt: now - 1_000 },
      { id: 'tab-b', seenAt: now - LEADER_PEER_TTL_MS },
      { id: 'tab-c', seenAt: now - LEADER_PEER_TTL_MS - 1 },
      { id: 'tab-d', seenAt: now - 60_000 },
    ]
    expect(prunePeers(peers, now).map((p) => p.id)).toEqual(['tab-a', 'tab-b'])
  })

  it('respects a custom TTL', () => {
    const peers = [
      { id: 'tab-a', seenAt: now - 3_000 },
      { id: 'tab-b', seenAt: now - 5_001 },
    ]
    expect(prunePeers(peers, now, 5_000).map((p) => p.id)).toEqual(['tab-a'])
  })
})

describe('electLeader', () => {
  const now = 50_000

  it('elects the tab with the lowest id among live peers', () => {
    const peers = [
      { id: 'b', seenAt: now - 2_000 },
      { id: 'c', seenAt: now - 4_000 },
    ]
    expect(electLeader('a', peers, now)).toBe(true)
    expect(electLeader('b', [{ id: 'a', seenAt: now - 1_000 }], now)).toBe(false)
    expect(electLeader('d', peers, now)).toBe(false)
  })

  it('is leader when there are no peers or when lower-id peers have expired', () => {
    expect(electLeader('z', [], now)).toBe(true)
    expect(electLeader('z', [{ id: 'a', seenAt: now - LEADER_PEER_TTL_MS - 1 }], now)).toBe(true)
  })

  it('ignores self if present in the peer list', () => {
    expect(electLeader('a', [{ id: 'a', seenAt: now }, { id: 'b', seenAt: now }], now)).toBe(true)
  })
})

describe('clampTimer', () => {
  it('passes null and NaN through as null', () => {
    expect(clampTimer(null)).toBeNull()
    expect(clampTimer(Number.NaN)).toBeNull()
  })

  it('clamps negative values to 0 and huge values to 2^31 - 1', () => {
    expect(clampTimer(-500)).toBe(0)
    expect(clampTimer(0)).toBe(0)
    expect(clampTimer(30_000)).toBe(30_000)
    expect(clampTimer(MAX_TIMER_MS)).toBe(MAX_TIMER_MS)
    expect(clampTimer(MAX_TIMER_MS + 10_000)).toBe(MAX_TIMER_MS)
    expect(clampTimer(Number.POSITIVE_INFINITY)).toBe(MAX_TIMER_MS)
  })
})

describe('toastKey', () => {
  it('combines reminder number and effective due time', () => {
    expect(
      toastKey({ no: 'REM00003', status: 'open', dueAt: '2026-11-27T15:00', snoozedUntil: null }),
    ).toBe('REM00003@2026-11-27T15:00')
  })

  it('changes when a reminder is snoozed so it can toast again after snooze', () => {
    expect(
      toastKey({
        no: 'REM00003',
        status: 'snoozed',
        dueAt: '2026-11-27T15:00',
        snoozedUntil: '2026-11-28T16:00',
      }),
    ).toBe('REM00003@2026-11-28T16:00')
  })
})

describe('bellBadge', () => {
  it('hides at 0 or below, shows counts up to 99, and caps at 99+', () => {
    expect(bellBadge(-2)).toBe('')
    expect(bellBadge(0)).toBe('')
    expect(bellBadge(1)).toBe('1')
    expect(bellBadge(7)).toBe('7')
    expect(bellBadge(99)).toBe('99')
    expect(bellBadge(100)).toBe('99+')
    expect(bellBadge(250)).toBe('99+')
    expect(bellBadge(Number.NaN)).toBe('')
  })
})

describe('snooze preset helpers', () => {
  it('filters out pick from snooze presets', () => {
    expect(timedSnoozePresets(['15m', '1h', 'tomorrow', 'nextMonday', 'pick'])).toEqual([
      '15m',
      '1h',
      'tomorrow',
      'nextMonday',
    ])
  })

  it('picks 1h when enabled, else the first non-pick preset, else 1h', () => {
    expect(quickSnoozePreset(['15m', '1h', 'tomorrow', 'pick'])).toBe('1h')
    expect(quickSnoozePreset(['15m', 'tomorrow', 'pick'])).toBe('15m')
    expect(quickSnoozePreset(['pick', 'nextMonday'])).toBe('nextMonday')
    expect(quickSnoozePreset(['pick'])).toBe('1h')
    expect(quickSnoozePreset([])).toBe('1h')
  })
})

describe('notePreview', () => {
  it('returns Private note when redacted', () => {
    expect(notePreview({ notes: 'Secret', notesHidden: true })).toBe('Private note')
    expect(notePreview({ notes: '', notesHidden: true })).toBe('Private note')
  })

  it('collapses whitespace and truncates notes longer than 80 characters', () => {
    expect(notePreview({ notes: '  Delayed\nlids  ' })).toBe('Delayed lids')
    expect(notePreview({ notes: '   ' })).toBe('')
    const long = 'a'.repeat(100)
    const out = notePreview({ notes: long })
    expect(out.length).toBe(80)
    expect(out.endsWith('…')).toBe(true)
  })
})

describe('stamp formatting', () => {
  it('formats the next occurrence as weekday d Mon HH:MM', () => {
    expect(formatNextOccurrence('2025-12-08T09:00')).toBe('Mon 8 Dec 09:00')
    expect(formatNextOccurrence('2026-12-03T14:05')).toBe('Thu 3 Dec 14:05')
  })

  it('formats due stamps relative to today and yesterday', () => {
    const now = '2026-11-28T16:30:00'
    expect(formatDueStamp('2026-11-28T10:00', now)).toBe('Today 10:00')
    expect(formatDueStamp('2026-11-27T15:00', now)).toBe('Yesterday 15:00')
    expect(formatDueStamp('2026-11-20T09:15', now)).toBe('20 Nov 09:15')
    expect(formatDueStamp('2025-12-01T08:00', now)).toBe('1 Dec 2025 08:00')
  })
})
