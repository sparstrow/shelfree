/**
 * The record types a reminder can be linked to — a pure registry. Adding a type is one entry here plus the
 * `reminders` prop on that record's page (Sales order and Invoice follow when the Sales stage gives them
 * pages). The data layer reads `collection` + `code` to check a record exists; the picker lists only the
 * types whose module is on. Spec: docs/superpowers/specs/2026-11-28-reminders.md.
 */
import type {
  AssemblyOrder,
  Bom,
  Contact,
  Customer,
  Employee,
  Item,
  PurchaseOrder,
  PurchaseReceipt,
  Vendor,
} from '@/data/schemas'

/** Names a row cannot know itself (a purchase order stores its vendor's number, not its name). */
export interface TargetNames {
  vendor?: (vendorNo: string) => string | undefined
}

export interface ReminderTarget {
  /** Stored in `reminder.entityType`; the same keys Notes uses. */
  type: string
  /** Singular label, sentence case: `Purchase order`. */
  label: string
  /** Owning module id (`purchasing`, `production`, `sales`, `warehouse`, `people`). */
  module: string
  /** Name of the `data/api` collection that holds the records. */
  collection: string
  /** The field holding the record's primary code (`no`, or `id` for employees). */
  code: 'no' | 'id'
  /** One line that says what the record is (vendor name, item description …). */
  title: (row: unknown, names?: TargetNames) => string
  /** Lower-case text the picker searches: code, title and the other words people type. */
  search: (row: unknown, names?: TargetNames) => string
  /** The page that shows the record. Contacts and employees open their list with the row selected (`?sel=`). */
  path: (no: string) => string
}

interface TargetDef<R> {
  type: string
  label: string
  module: string
  collection: string
  code: 'no' | 'id'
  title: (row: R, names?: TargetNames) => string
  /** Extra words beyond the code and title. */
  words?: (row: R, names?: TargetNames) => string[]
  path: (no: string) => string
}

/** Wraps a typed definition into the untyped registry shape (the cast is the one place rows are trusted). */
function target<R extends { no?: string; id?: string }>(def: TargetDef<R>): ReminderTarget {
  const codeOf = (row: R): string => String(def.code === 'id' ? row.id : row.no)
  return {
    type: def.type,
    label: def.label,
    module: def.module,
    collection: def.collection,
    code: def.code,
    title: (row, names) => def.title(row as R, names),
    search: (row, names) =>
      [codeOf(row as R), def.title(row as R, names), ...(def.words?.(row as R, names) ?? [])].join(' ').toLowerCase(),
    path: def.path,
  }
}

const vendorName = (names: TargetNames | undefined, vendorNo: string): string => names?.vendor?.(vendorNo) ?? vendorNo

export const REMINDER_TARGETS: readonly ReminderTarget[] = [
  target<PurchaseOrder>({
    type: 'purchaseOrder',
    label: 'Purchase order',
    module: 'purchasing',
    collection: 'purchaseOrders',
    code: 'no',
    title: (r, names) => vendorName(names, r.vendor),
    words: (r) => [r.vendor, r.status],
    path: (no) => `/purchasing/purchase-orders/${no}`,
  }),
  target<PurchaseReceipt>({
    type: 'purchaseReceipt',
    label: 'Purchase receipt',
    module: 'purchasing',
    collection: 'purchaseReceipts',
    code: 'no',
    title: (r, names) => vendorName(names, r.vendor),
    words: (r) => [r.vendor, r.po, r.vendorDocNo],
    path: (no) => `/purchasing/purchase-receipts/${no}`,
  }),
  target<Bom>({
    type: 'bom',
    label: 'Bill of materials',
    module: 'production',
    collection: 'boms',
    code: 'no',
    title: (r) => r.parentDesc,
    words: (r) => [r.parentItem, r.version],
    path: (no) => `/production/bills-of-materials/${no}`,
  }),
  target<AssemblyOrder>({
    type: 'assemblyOrder',
    label: 'Assembly order',
    module: 'production',
    collection: 'assemblyOrders',
    code: 'no',
    title: (r) => r.desc,
    words: (r) => [r.item],
    path: (no) => `/production/assembly-orders/${no}`,
  }),
  target<Vendor>({
    type: 'vendor',
    label: 'Vendor',
    module: 'purchasing',
    collection: 'vendors',
    code: 'no',
    title: (r) => r.name,
    words: (r) => [r.name2, r.city],
    path: (no) => `/purchasing/vendors/${no}`,
  }),
  target<Customer>({
    type: 'customer',
    label: 'Customer',
    module: 'sales',
    collection: 'customers',
    code: 'no',
    title: (r) => r.name,
    words: (r) => [r.city],
    path: (no) => `/sales/customers/${no}`,
  }),
  target<Item>({
    type: 'item',
    label: 'Item',
    module: 'warehouse',
    collection: 'items',
    code: 'no',
    title: (r) => r.desc,
    words: (r) => [r.category],
    path: (no) => `/warehouse/items/${no}`,
  }),
  target<Contact>({
    type: 'contact',
    label: 'Contact',
    module: 'people',
    collection: 'contacts',
    code: 'no',
    title: (r) => r.name,
    words: (r) => [r.desc],
    path: (no) => `/people/contacts?sel=${no}`,
  }),
  target<Employee>({
    type: 'employee',
    label: 'Employee',
    module: 'people',
    collection: 'employees',
    code: 'id',
    title: (r) => r.name,
    words: (r) => [r.title, r.dept],
    path: (no) => `/people/employees?sel=${no}`,
  }),
]

/** The registry entry for a type, or undefined for a type that is not (or no longer) linkable. */
export const targetFor = (type: string): ReminderTarget | undefined => REMINDER_TARGETS.find((t) => t.type === type)

/** The types whose module is on (ids from `enabledModuleIds`), in registry order — what the picker offers. */
export function targetsForModules(enabled: ReadonlySet<string> | readonly string[]): ReminderTarget[] {
  const on = enabled instanceof Set ? enabled : new Set(enabled as readonly string[])
  return REMINDER_TARGETS.filter((t) => on.has(t.module))
}

/** `Purchase order` for `purchaseOrder`; the raw key when the type is unknown. */
export const targetLabel = (type: string): string => targetFor(type)?.label ?? type

/** The record's one-line title, or '' when the type is unknown. */
export const recordTitle = (type: string, row: unknown, names?: TargetNames): string =>
  targetFor(type)?.title(row, names) ?? ''

/** The record's primary code, read from the field the type declares. */
export function recordCode(type: string, row: unknown): string {
  const t = targetFor(type)
  return t ? String((row as Record<string, unknown>)[t.code] ?? '') : ''
}

/** Where to open the record (the path may carry `?sel=` for list-with-drawer types). */
export const recordPath = (type: string, no: string): string => targetFor(type)?.path(no) ?? '/reminders'

/** The path without its query, for route matching. */
export const pathOnly = (path: string): string => path.split('?')[0]
