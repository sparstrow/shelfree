/**
 * Demo reminders for Kanalora. Dates are relative to "today" (the moment the seed is read), so a fresh
 * workspace always has an overdue reminder (it fires on first load) and upcoming ones.
 *
 * The signed-in demo user is Kavitha Elumalai, `USR00007`. Cases covered:
 *  - REM00001  mine, open, upcoming — chase Kailash Ceramics Works on PO00001 (a record that has two reminders)
 *  - REM00002  mine, repeats weekly — Monday call to a pooja store before the Pournami rush
 *  - REM00003  mine, OVERDUE and never delivered — fires on first load; check the part load on GRN00005
 *  - REM00004  mine, snoozed until tomorrow
 *  - REM00005  mine, done
 *  - REM00006  mine, orphaned — its purchase order (PO00011, a draft) was deleted
 *  - REM00007  owned by a colleague, assigned to Kavitha
 *  - REM00008  owned by one colleague, assigned to another: Kavitha sees it on PO00001 as a private note
 *  - REM00009  Kavitha's, assigned to Deepa (shows under "Assigned by me"); delivery both
 *  - REM00010  mine, repeats monthly with an end date
 *  - REM00011  mine, morning cluster (same slot as REM00012) — kiln batch check on PO00002 (Kailash Ceramics Works)
 *  - REM00012  mine, morning cluster (same slot as REM00011) — confirm cone packs with Malaimayil Dhoop & Sambrani Works
 *  - REM00013  mine, upcoming — Vinayaka Pooja Store Pournami order
 *  - REM00014  mine, repeats monthly — monthly stock count of finished holders (ASH-TER-18)
 *  - REM00015  mine, upcoming — review AO00001 Pournami build-ahead
 */
import type { Reminder } from '@/data/schemas'
import { resolveSnooze } from '@/domain/reminders'
import { workspaceNow } from '@/lib/workspace-clock'

const KAVITHA = 'USR00007'
const BHUVANESWARI = 'USR00006'
const MURUGAN = 'USR00002'
const DEEPA = 'USR00004'

/** The seed for a given moment (default: now). */
export function seedReminders(now: Date = new Date()): Reminder[] {
  const nowStamp = workspaceNow(now)
  /** `days` from today at `time` (`HH:MM`), as `YYYY-MM-DDTHH:mm`. */
  const at = (days: number, time: string): string => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days)
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    return `${date}T${time}`
  }
  const date = (days: number): string => at(days, '00:00').slice(0, 10)
  const stamp = (days: number, time: string): string => `${at(days, time)}:00`

  const base: Omit<Reminder, 'no' | 'entityType' | 'entityNo' | 'entityLabel' | 'notes' | 'dueAt' | 'createdAt' | 'updatedAt'> = {
    ownerId: KAVITHA,
    assigneeId: KAVITHA,
    delivery: 'in-app',
    repeat: 'never',
    repeatUntil: null,
    seriesId: null,
    status: 'open',
    snoozedUntil: null,
    firedAt: null,
    completedAt: null,
    completedBy: null,
    orphanedAt: null,
  }

  return [
    {
      ...base,
      no: 'REM00001',
      entityType: 'purchaseOrder',
      entityNo: 'PO00001',
      entityLabel: 'Kailash Ceramics Works',
      notes: 'Delayed lids — confirm new dispatch date',
      dueAt: at(5, '10:00'),
      createdAt: stamp(-2, '16:20'),
      updatedAt: stamp(-2, '16:20'),
    },
    {
      ...base,
      no: 'REM00002',
      entityType: 'customer',
      entityNo: 'CUS00001',
      entityLabel: 'Sri Annamalaiyar Pooja Stores',
      notes: 'Monday call — confirm the Pournami week order before the rush',
      dueAt: resolveSnooze('nextMonday', nowStamp, '10:30'),
      repeat: 'weekly',
      createdAt: stamp(-9, '12:05'),
      updatedAt: stamp(-9, '12:05'),
    },
    {
      ...base,
      no: 'REM00003',
      entityType: 'purchaseReceipt',
      entityNo: 'GRN00005',
      entityLabel: 'Kailash Ceramics Works',
      notes: 'Recount the pearl-white lids and post the receipt',
      dueAt: at(-1, '15:00'),
      createdAt: stamp(-3, '11:10'),
      updatedAt: stamp(-3, '11:10'),
    },
    {
      ...base,
      no: 'REM00004',
      entityType: 'bom',
      entityNo: 'BOM00001',
      entityLabel: 'Arunachala Mountain Sambrani Holder, Pearl White',
      notes: 'Re-check the 15-minute cure wait with the assemblers',
      dueAt: at(-1, '11:00'),
      status: 'snoozed',
      snoozedUntil: at(1, '09:00'),
      createdAt: stamp(-6, '09:30'),
      updatedAt: stamp(-1, '11:02'),
    },
    {
      ...base,
      no: 'REM00005',
      entityType: 'vendor',
      entityNo: 'V00002',
      entityLabel: 'Malaimayil Dhoop & Sambrani Works',
      notes: 'Ask for the shrink-wrapped 50-pack count on the last delivery',
      dueAt: at(-2, '10:00'),
      status: 'done',
      firedAt: stamp(-2, '10:00'),
      completedAt: stamp(-2, '10:12'),
      completedBy: KAVITHA,
      createdAt: stamp(-7, '14:45'),
      updatedAt: stamp(-2, '10:12'),
    },
    {
      ...base,
      no: 'REM00006',
      entityType: 'purchaseOrder',
      entityNo: 'PO00011',
      entityLabel: 'Vellore Silicone Components',
      notes: 'Get the gasket quote confirmed before the order is raised again',
      dueAt: at(1, '09:30'),
      orphanedAt: stamp(-1, '17:40'),
      createdAt: stamp(-5, '10:05'),
      updatedAt: stamp(-1, '17:40'),
    },
    {
      ...base,
      no: 'REM00007',
      entityType: 'vendor',
      entityNo: 'V00003',
      entityLabel: 'Sri Annamalai Packaging Co.',
      notes: 'Ask for the revised carton rate for the Karthigai Deepam run',
      dueAt: at(1, '11:00'),
      ownerId: BHUVANESWARI,
      createdAt: stamp(-1, '15:30'),
      updatedAt: stamp(-1, '15:30'),
    },
    {
      ...base,
      no: 'REM00008',
      entityType: 'purchaseOrder',
      entityNo: 'PO00001',
      entityLabel: 'Kailash Ceramics Works',
      notes: 'Confirm the kiln dispatch slot with the owner',
      dueAt: at(2, '12:00'),
      ownerId: MURUGAN,
      assigneeId: BHUVANESWARI,
      createdAt: stamp(-1, '09:10'),
      updatedAt: stamp(-1, '09:10'),
    },
    {
      ...base,
      no: 'REM00009',
      entityType: 'customer',
      entityNo: 'CUS00004',
      entityLabel: 'Ramana Ashram Gift Corner',
      notes: 'Part payment was promised — nothing new ships until it clears',
      dueAt: at(3, '16:00'),
      assigneeId: DEEPA,
      delivery: 'both',
      createdAt: stamp(-1, '13:25'),
      updatedAt: stamp(-1, '13:25'),
    },
    {
      ...base,
      no: 'REM00010',
      entityType: 'item',
      entityNo: 'ASH-PWH-18',
      entityLabel: 'Arunachala Mountain Sambrani Holder, Pearl White',
      notes: 'Stock check before each full-moon week',
      dueAt: at(14, '09:00'),
      repeat: 'monthly',
      repeatUntil: date(200),
      createdAt: stamp(-12, '18:00'),
      updatedAt: stamp(-12, '18:00'),
    },
    {
      ...base,
      no: 'REM00011',
      entityType: 'purchaseOrder',
      entityNo: 'PO00002',
      entityLabel: 'Kailash Ceramics Works',
      notes: 'Kiln batch check — confirm second half of split lid & gasket delivery',
      dueAt: at(7, '10:00'),
      createdAt: stamp(-1, '10:15'),
      updatedAt: stamp(-1, '10:15'),
    },
    {
      ...base,
      no: 'REM00012',
      entityType: 'vendor',
      entityNo: 'V00002',
      entityLabel: 'Malaimayil Dhoop & Sambrani Works',
      notes: 'Confirm bulk and 12-pack cone dispatch before Pournami',
      dueAt: at(7, '10:00'),
      createdAt: stamp(-1, '10:20'),
      updatedAt: stamp(-1, '10:20'),
    },
    {
      ...base,
      no: 'REM00013',
      entityType: 'customer',
      entityNo: 'CUS00011',
      entityLabel: 'Vinayaka Pooja Store',
      notes: 'Check Pournami order quantities for terracotta and charcoal holders',
      dueAt: at(10, '16:30'),
      createdAt: stamp(-2, '14:10'),
      updatedAt: stamp(-2, '14:10'),
    },
    {
      ...base,
      no: 'REM00014',
      entityType: 'item',
      entityNo: 'ASH-TER-18',
      entityLabel: 'Arunachala Mountain Sambrani Holder, Terracotta',
      notes: 'Monthly stock count of finished holders',
      dueAt: at(4, '09:00'),
      repeat: 'monthly',
      createdAt: stamp(-4, '09:15'),
      updatedAt: stamp(-4, '09:15'),
    },
    {
      ...base,
      no: 'REM00015',
      entityType: 'assemblyOrder',
      entityNo: 'AO00001',
      entityLabel: 'Mountain Holder + 12 Dhoop Cones Combo, Pearl White',
      notes: 'Review Pournami build-ahead output and component readiness',
      dueAt: at(21, '11:00'),
      createdAt: stamp(-1, '11:30'),
      updatedAt: stamp(-1, '11:30'),
    },
  ]
}
