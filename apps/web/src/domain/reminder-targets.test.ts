import { api } from '@/data/api'
import { WORKSPACE_MODULES } from './modules-capabilities'
import {
  REMINDER_TARGETS,
  pathOnly,
  recordCode,
  recordPath,
  recordTitle,
  targetFor,
  targetLabel,
  targetsForModules,
} from './reminder-targets'

const routeTreeSource = import.meta.glob('../routeTree.gen.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

/** The real routes: the full paths the generated route tree knows (`$no` and friends are wildcards). */
function routePatterns(): RegExp[] {
  const source = Object.values(routeTreeSource)[0] ?? ''
  const block = /export interface FileRoutesByFullPath \{([\s\S]*?)\n\}/.exec(source)?.[1] ?? ''
  const paths = [...block.matchAll(/^\s*'([^']+)':/gm)].map((m) => m[1])
  return paths.map((p) => new RegExp('^' + p.replace(/\/$/, '').replace(/\$[A-Za-z]+/g, '[^/]+') + '/?$'))
}

describe('the linkable record types', () => {
  it('lists the nine live types with unique keys', () => {
    expect(REMINDER_TARGETS.map((t) => t.type)).toEqual([
      'purchaseOrder',
      'purchaseReceipt',
      'bom',
      'assemblyOrder',
      'vendor',
      'customer',
      'item',
      'contact',
      'employee',
    ])
    expect(new Set(REMINDER_TARGETS.map((t) => t.type)).size).toBe(REMINDER_TARGETS.length)
  })

  it('belongs to a real module and a real data collection', () => {
    const modules = new Set<string>(WORKSPACE_MODULES.map((m) => m.id))
    for (const t of REMINDER_TARGETS) {
      expect(modules.has(t.module), t.type).toBe(true)
      expect(Object.keys(api), t.type).toContain(t.collection)
    }
  })

  it('opens a path that matches a real route', () => {
    const patterns = routePatterns()
    expect(patterns.length).toBeGreaterThan(10)
    for (const t of REMINDER_TARGETS) {
      const path = pathOnly(t.path('X0001'))
      expect(
        patterns.some((re) => re.test(path)),
        `${t.type}: ${path}`,
      ).toBe(true)
    }
  })

  it('opens contacts and employees on their list with the row selected', () => {
    expect(recordPath('contact', 'CON00001')).toBe('/people/contacts?sel=CON00001')
    expect(recordPath('employee', 'EMP00001')).toBe('/people/employees?sel=EMP00001')
    expect(recordPath('purchaseOrder', 'PO00001')).toBe('/purchasing/purchase-orders/PO00001')
    expect(recordPath('unknown', 'X')).toBe('/reminders')
  })
})

describe('lookups', () => {
  it('finds a type and names it', () => {
    expect(targetFor('vendor')?.label).toBe('Vendor')
    expect(targetFor('nope')).toBeUndefined()
    expect(targetLabel('bom')).toBe('Bill of materials')
    expect(targetLabel('nope')).toBe('nope')
  })

  it('offers only the types whose module is on', () => {
    const all = targetsForModules(new Set(WORKSPACE_MODULES.map((m) => m.id)))
    expect(all).toHaveLength(REMINDER_TARGETS.length)
    expect(targetsForModules(['purchasing']).map((t) => t.type)).toEqual(['purchaseOrder', 'purchaseReceipt', 'vendor'])
    expect(targetsForModules(new Set(['people', 'warehouse'])).map((t) => t.type)).toEqual(['item', 'contact', 'employee'])
    expect(targetsForModules([])).toEqual([])
  })
})

describe('every type reads the real seed rows', () => {
  it('finds a code, a title and searchable text on the first record of each collection', async () => {
    for (const t of REMINDER_TARGETS) {
      const rows = await (api[t.collection as keyof typeof api] as { list: () => Promise<unknown[]> }).list()
      expect(rows.length, t.type).toBeGreaterThan(0)
      const row = rows[0]
      const code = recordCode(t.type, row)
      expect(code, t.type).not.toBe('')
      expect(recordTitle(t.type, row), t.type).not.toBe('')
      expect(t.search(row), t.type).toContain(code.toLowerCase())
    }
  })

  it('names a purchase order by its vendor when names are supplied, else by the vendor number', async () => {
    const po = (await api.purchaseOrders.list()).find((p) => p.no === 'PO00001')
    expect(po).toBeDefined()
    expect(recordTitle('purchaseOrder', po)).toBe('V00001')
    expect(recordTitle('purchaseOrder', po, { vendor: (no) => (no === 'V00001' ? 'Kailash Ceramics Works' : undefined) })).toBe(
      'Kailash Ceramics Works',
    )
  })

  it('reads an employee code from id, not no', async () => {
    const emp = (await api.employees.list())[0]
    expect(recordCode('employee', emp)).toBe(emp.id)
  })

  it('returns blanks for an unknown type', () => {
    expect(recordTitle('nope', {})).toBe('')
    expect(recordCode('nope', {})).toBe('')
  })
})
