/**
 * Background scheduler for in-app reminders. Renders nothing; mounted once in `AppShell`.
 *
 * Arms one `setTimeout` to the actor's next due reminder, re-arms on data change, tab focus
 * and visibility return. On fire: stamps `firedAt` first (so a reload never re-toasts),
 * elects a single leader tab over `BroadcastChannel('shelfree-reminders')` to show sonner
 * toasts, and deduplicates per tab by `no@effectiveDue`.
 */
import { useQueryClient } from '@tanstack/react-query'
import { useRouter } from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import {
  reminderKeys,
  useCompleteReminder,
  useDueReminders,
  useMarkRemindersFired,
  useReminderActor,
  useReminders,
  useSnoozeReminder,
} from '@/data/queries/reminders'
import { useMe } from '@/data/queries/session'
import { useReminderSettings, useSettings } from '@/data/queries/settings'
import type { Reminder } from '@/data/schemas'
import { isModuleOn } from '@/domain/modules-capabilities'
import { deliverAt, heldLabel, quietHoursOf } from '@/domain/quiet-hours'
import {
  LEADER_HEARTBEAT_MS,
  LEADER_PEER_TTL_MS,
  clampTimer,
  electLeader,
  prunePeers,
  quickSnoozePreset,
  toastKey,
} from '@/domain/reminder-delivery'
import { recordPath } from '@/domain/reminder-targets'
import {
  SNOOZE_PRESET_LABELS,
  batchForToast,
  dueToFire,
  effectiveDue,
  nextDueTimer,
  resolveDefaultTime,
  resolveSnooze,
  wantsToast,
} from '@/domain/reminders'
import { useBellStore } from './bell-store'
import { appLoadedAt, workspaceNow } from '@/lib/workspace-clock'
import { showNextReminderToast, showReminderToast, showSummaryToast } from './reminder-toast'

const CHANNEL_NAME = 'shelfree-reminders'
/** Brief peer-discovery wait on mount so an existing leader tab can answer `hello` before first fire. */
const DISCOVERY_MS = 100

type ChannelMessage =
  | { type: 'hello'; id: string }
  | { type: 'heartbeat'; id: string }
  | { type: 'bye'; id: string }
  | { type: 'fired' }

function makeTabId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

function isChannelMessage(value: unknown): value is ChannelMessage {
  if (!value || typeof value !== 'object') return false
  const msg = value as { type?: unknown; id?: unknown }
  if (msg.type === 'fired') return true
  return (msg.type === 'hello' || msg.type === 'heartbeat' || msg.type === 'bye') && typeof msg.id === 'string'
}

export function ReminderScheduler() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const actor = useReminderActor()
  const meQuery = useMe()
  const settingsQuery = useSettings()
  const reminderSettings = useReminderSettings()
  const dueQuery = useDueReminders()
  const allQuery = useReminders('all')
  const markFiredMutation = useMarkRemindersFired()
  const snoozeMutation = useSnoozeReminder()
  const completeMutation = useCompleteReminder()

  const remindersEnabled = isModuleOn(settingsQuery.data?.modules, 'reminders')
  const [tabId] = useState(makeTabId)
  // Quiet hours never hold reminders that were already overdue when the app loaded (they go straight to the bell).
  useState(appLoadedAt) // pin the session start as the shell mounts
  const [channelReady, setChannelReady] = useState(() => typeof BroadcastChannel === 'undefined')

  const peersRef = useRef<Map<string, number>>(new Map())
  const channelRef = useRef<BroadcastChannel | null>(null)
  const shownKeysRef = useRef<Set<string>>(new Set())
  const timerRef = useRef<number | null>(null)
  const inFlightRef = useRef(false)
  const pendingRearmRef = useRef(false)
  const mountedRef = useRef(true)

  const latestRef = useRef({
    actor,
    list: allQuery.data,
    me: meQuery.data,
    settingsLoaded: settingsQuery.data !== undefined,
    remindersEnabled,
    reminderSettings,
    markFired: markFiredMutation.mutateAsync,
    snoozeReminder: snoozeMutation.mutateAsync,
    completeReminder: completeMutation.mutateAsync,
    refetchDue: dueQuery.refetch,
  })

  useEffect(() => {
    latestRef.current = {
      actor,
      list: allQuery.data,
      me: meQuery.data,
      settingsLoaded: settingsQuery.data !== undefined,
      remindersEnabled,
      reminderSettings,
      markFired: markFiredMutation.mutateAsync,
      snoozeReminder: snoozeMutation.mutateAsync,
      completeReminder: completeMutation.mutateAsync,
      refetchDue: dueQuery.refetch,
    }
  })

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const isLeaderNow = useCallback((): boolean => {
    if (!channelRef.current) return true
    const nowMs = Date.now()
    const live = prunePeers(
      Array.from(peersRef.current.entries(), ([id, seenAt]) => ({ id, seenAt })),
      nowMs,
      LEADER_PEER_TTL_MS,
    )
    peersRef.current = new Map(live.map((p) => [p.id, p.seenAt]))
    return electLeader(tabId, live, nowMs, LEADER_PEER_TTL_MS)
  }, [tabId])

  const checkAndScheduleRef = useRef<() => Promise<void>>(async () => {})

  const checkAndSchedule = useCallback(async () => {
    clearTimer()
    const state = latestRef.current
    if (
      !mountedRef.current ||
      !channelReady ||
      !state.actor ||
      !state.me ||
      !state.settingsLoaded ||
      !state.remindersEnabled ||
      !state.list
    ) {
      return
    }
    if (inFlightRef.current) {
      pendingRearmRef.current = true
      return
    }

    const now = workspaceNow()
    // The assignee's quiet hours (this tab's signed-in person): reminders due inside the window wait for its end.
    const quiet = quietHoursOf(state.me)
    const when = (r: Reminder) => deliverAt(r, quiet, appLoadedAt())
    const delay = clampTimer(nextDueTimer(state.list, state.actor.id, now, when))
    if (delay === null) return

    if (delay > 0) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void checkAndScheduleRef.current()
      }, delay)
      return
    }

    const fresh = dueToFire(state.list, state.actor.id, now, when)
    if (fresh.length === 0) {
      const retry = clampTimer(nextDueTimer(state.list, state.actor.id, workspaceNow(), when))
      if (retry !== null && retry > 0) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null
          void checkAndScheduleRef.current()
        }, retry)
      }
      return
    }

    if (!isLeaderNow()) {
      // Non-leaders never toast; refresh the bell query and check back in case the leader closes.
      void queryClient.invalidateQueries({ queryKey: reminderKeys.all })
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        void checkAndScheduleRef.current()
      }, LEADER_HEARTBEAT_MS)
      return
    }

    let failed = false
    inFlightRef.current = true
    pendingRearmRef.current = false
    try {
      // Mark fired first so a reload never re-toasts; only toast after persistence resolves.
      await state.markFired(fresh.map((r) => r.no))
      if (!mountedRef.current) return

      try {
        channelRef.current?.postMessage({ type: 'fired' } satisfies ChannelMessage)
      } catch {
        // Channel closed mid-flight; ignore.
      }

      const allowToasts = latestRef.current.me?.reminderToasts !== false
      if (!allowToasts) return

      const unshown = fresh.filter((r) => !shownKeysRef.current.has(toastKey(r)))
      const { single, summaryCount } = batchForToast(unshown, state.actor.id, now, when)
      for (const r of unshown) {
        if (wantsToast(r)) shownKeysRef.current.add(toastKey(r))
      }

      for (const r of single) {
        const preset = quickSnoozePreset(latestRef.current.reminderSettings.snoozePresets)
        showReminderToast(r, {
          onOpen: r.orphanedAt
            ? undefined
            : () => {
                router.history.push(recordPath(r.entityType, r.entityNo))
              },
          onSnooze: async () => {
            const cur = latestRef.current
            const snoozePreset = quickSnoozePreset(cur.reminderSettings.snoozePresets)
            const defaultTime = resolveDefaultTime(cur.me?.reminderDefaultTime, cur.reminderSettings.defaultTime)
            const until = resolveSnooze(snoozePreset, workspaceNow(), defaultTime)
            try {
              await cur.snoozeReminder({ no: r.no, until })
            } catch (e) {
              toast.error('Could not snooze reminder', {
                description: e instanceof Error ? e.message : 'Try again.',
              })
            }
          },
          onDone: async () => {
            try {
              const result = await latestRef.current.completeReminder(r.no)
              if (result.next) showNextReminderToast(result.next.dueAt)
            } catch (e) {
              toast.error('Could not complete reminder', {
                description: e instanceof Error ? e.message : 'Try again.',
              })
            }
          },
          snoozeLabel: SNOOZE_PRESET_LABELS[preset],
          heldLabel: heldLabel(effectiveDue(r), when(r)),
        })
      }

      if (summaryCount > 0) {
        showSummaryToast(summaryCount, () => useBellStore.getState().setOpen(true))
      }
    } catch {
      failed = true
      // Persistence failed: do not toast; back off before retrying.
      if (mountedRef.current) {
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null
          void checkAndScheduleRef.current()
        }, LEADER_HEARTBEAT_MS)
      }
    } finally {
      inFlightRef.current = false
      if (!failed && mountedRef.current && pendingRearmRef.current && latestRef.current.list !== state.list) {
        pendingRearmRef.current = false
        void checkAndScheduleRef.current()
      }
    }
  }, [channelReady, clearTimer, isLeaderNow, queryClient, router])

  useEffect(() => {
    checkAndScheduleRef.current = checkAndSchedule
  }, [checkAndSchedule])

  // Track mounted lifetime and clear the timer on unmount.
  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      clearTimer()
    }
  }, [clearTimer])

  // Multi-tab leader election over BroadcastChannel('shelfree-reminders').
  useEffect(() => {
    // No BroadcastChannel: `channelReady` already started true, every tab is leader.
    if (typeof BroadcastChannel === 'undefined') return
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel(CHANNEL_NAME)
    } catch {
      // Channel unavailable (e.g. blocked): act as the only tab. Deferred so state never changes synchronously here.
      const id = window.setTimeout(() => setChannelReady(true), 0)
      return () => window.clearTimeout(id)
    }
    channelRef.current = channel

    const post = (msg: ChannelMessage) => {
      try {
        channel?.postMessage(msg)
      } catch {
        // Ignore posts to a closing channel.
      }
    }

    channel.onmessage = (event: MessageEvent) => {
      const msg = event.data
      if (!isChannelMessage(msg)) return
      if (msg.type === 'fired') {
        void queryClient.invalidateQueries({ queryKey: reminderKeys.all })
        return
      }
      if (msg.id === tabId) return
      if (msg.type === 'hello') {
        peersRef.current.set(msg.id, Date.now())
        post({ type: 'heartbeat', id: tabId })
      } else if (msg.type === 'heartbeat') {
        peersRef.current.set(msg.id, Date.now())
      } else if (msg.type === 'bye') {
        peersRef.current.delete(msg.id)
        void checkAndScheduleRef.current()
      }
    }

    post({ type: 'hello', id: tabId })
    const discoveryTimer = window.setTimeout(() => setChannelReady(true), DISCOVERY_MS)
    const heartbeatInterval = window.setInterval(() => {
      const nowMs = Date.now()
      const live = prunePeers(
        Array.from(peersRef.current.entries(), ([id, seenAt]) => ({ id, seenAt })),
        nowMs,
        LEADER_PEER_TTL_MS,
      )
      peersRef.current = new Map(live.map((p) => [p.id, p.seenAt]))
      post({ type: 'heartbeat', id: tabId })
    }, LEADER_HEARTBEAT_MS)

    const onUnload = () => post({ type: 'bye', id: tabId })
    window.addEventListener('beforeunload', onUnload)

    return () => {
      window.clearTimeout(discoveryTimer)
      window.clearInterval(heartbeatInterval)
      window.removeEventListener('beforeunload', onUnload)
      post({ type: 'bye', id: tabId })
      channel?.close()
      channelRef.current = null
    }
  }, [queryClient, tabId])

  // A reminder that left the due list (done, snoozed or deleted anywhere — bell, page, panel, another tab)
  // takes its toast with it, so a stale toast never offers Done on something already handled.
  useEffect(() => {
    const due = dueQuery.data
    if (!due) return
    const live = new Set(due.map(toastKey))
    for (const key of shownKeysRef.current) {
      if (!live.has(key)) toast.dismiss(`reminder:${key}`)
    }
  }, [dueQuery.data])

  // Re-arm whenever the reminder list, actor, settings, or channel readiness changes.
  useEffect(() => {
    void checkAndSchedule()
  }, [
    checkAndSchedule,
    actor?.id,
    allQuery.data,
    dueQuery.data,
    meQuery.data?.reminderToasts,
    meQuery.data?.quietHoursOn,
    meQuery.data?.quietStart,
    meQuery.data?.quietEnd,
    settingsQuery.data,
    remindersEnabled,
  ])

  // Timers sleep in background tabs: re-arm on visibility return and window focus,
  // and refresh queries when another tab updates stored records.
  useEffect(() => {
    const onWake = () => {
      void latestRef.current.refetchDue()
      void checkAndScheduleRef.current()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') onWake()
    }
    const onStorage = () => {
      void queryClient.invalidateQueries({ queryKey: reminderKeys.all })
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('focus', onWake)
    window.addEventListener('storage', onStorage)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('focus', onWake)
      window.removeEventListener('storage', onStorage)
    }
  }, [queryClient])

  return null
}
