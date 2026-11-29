import { sessionApi } from '@/data/api/session'
import { settingsApi } from '@/data/api/settings'
import { REMINDER_SETTINGS_DEFAULTS } from '@/domain/reminders'

afterEach(() => localStorage.clear())

describe('Workspace ▸ Reminders block', () => {
  it('defaults to email on, 09:00, all presets, anyone can assign', async () => {
    expect((await settingsApi.get()).reminders).toEqual(REMINDER_SETTINGS_DEFAULTS)
  })

  it('saves without touching the other blocks, and an older store without the block gets the defaults', async () => {
    localStorage.setItem('shelfree.v2.settings', JSON.stringify({ purchasing: { lockCostToPriceList: false } }))
    expect((await settingsApi.get()).reminders).toEqual(REMINDER_SETTINGS_DEFAULTS)
    await settingsApi.updateReminders({ emailEnabled: false, defaultTime: '08:30', snoozePresets: ['1h', 'pick'], assignOthers: 'managers' })
    const got = await settingsApi.get()
    expect(got.reminders).toEqual({ emailEnabled: false, defaultTime: '08:30', snoozePresets: ['1h', 'pick'], assignOthers: 'managers' })
    expect(got.purchasing.lockCostToPriceList).toBe(false)
  })

  it('refuses an invalid time or an empty preset list', () => {
    expect(() => settingsApi.updateReminders({ ...REMINDER_SETTINGS_DEFAULTS, defaultTime: '9am' })).toThrow()
    expect(() => settingsApi.updateReminders({ ...REMINDER_SETTINGS_DEFAULTS, snoozePresets: [] })).toThrow()
  })
})

describe('Me reminder fields', () => {
  it('start from the notification channel (In-app + email → both), toasts on, workspace default time', async () => {
    const me = await sessionApi.me()
    expect(me).toMatchObject({ reminderDelivery: 'both', reminderToasts: true, reminderDefaultTime: null })
  })

  it('follow a changed channel until the person picks a delivery', async () => {
    expect((await sessionApi.patchMe({ notifyChannel: 'In-app only' })).reminderDelivery).toBe('in-app')
    expect((await sessionApi.patchMe({ notifyChannel: 'Email only' })).reminderDelivery).toBe('email')
    await sessionApi.patchMe({ reminderDelivery: 'both' })
    expect((await sessionApi.patchMe({ notifyChannel: 'In-app only' })).reminderDelivery).toBe('both')
  })

  it('saves the toast switch and a personal default time', async () => {
    const me = await sessionApi.patchMe({ reminderToasts: false, reminderDefaultTime: '08:15' })
    expect(me).toMatchObject({ reminderToasts: false, reminderDefaultTime: '08:15' })
    await expect(sessionApi.patchMe({ reminderDefaultTime: 'soon' })).rejects.toThrow()
  })
})
