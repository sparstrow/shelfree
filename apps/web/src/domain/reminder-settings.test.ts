import { describe, expect, it } from 'vitest'
import { REMINDER_SETTINGS_DEFAULTS, SNOOZE_PRESETS, type ReminderSettings } from './reminders'
import {
  SNOOZE_MIN_ERROR,
  TIME_ERROR,
  defaultTimeError,
  enabledSnoozeCount,
  fromReminderDraft,
  hasEnabledSnooze,
  isValidTime,
  optionalTimeError,
  snoozeKey,
  snoozePresetsError,
  toReminderDraft,
  validateReminderSettings,
} from './reminder-settings'

describe('isValidTime / time errors', () => {
  it('accepts valid 24-hour HH:MM values from 00:00 to 23:59', () => {
    expect(isValidTime('00:00')).toBe(true)
    expect(isValidTime('09:00')).toBe(true)
    expect(isValidTime('14:30')).toBe(true)
    expect(isValidTime('23:59')).toBe(true)
    expect(isValidTime(' 09:00 ')).toBe(true)
  })

  it('rejects malformed or out-of-range times', () => {
    for (const bad of ['', '9:00', '24:00', '25:10', '12:60', '09:0', '9am', '09:00:00', 'ab:cd']) {
      expect(isValidTime(bad), bad).toBe(false)
      expect(defaultTimeError(bad), bad).toBe(TIME_ERROR)
    }
  })

  it('allows empty text for optional personal time but rejects invalid values', () => {
    expect(optionalTimeError('')).toBeNull()
    expect(optionalTimeError('   ')).toBeNull()
    expect(optionalTimeError('08:30')).toBeNull()
    expect(optionalTimeError('25:00')).toBe(TIME_ERROR)
  })
})

describe('draft round-trip and preset order', () => {
  it('maps stored settings into flat snooze.<preset> keys and back identically', () => {
    const cfg: ReminderSettings = {
      emailEnabled: false,
      defaultTime: '10:30',
      snoozePresets: ['15m', 'tomorrow', 'pick'],
      assignOthers: 'managers',
    }
    const draft = toReminderDraft(cfg)
    expect(draft).toEqual({
      emailEnabled: false,
      defaultTime: '10:30',
      assignOthers: 'managers',
      'snooze.15m': true,
      'snooze.1h': false,
      'snooze.tomorrow': true,
      'snooze.nextMonday': false,
      'snooze.pick': true,
    })
    expect(fromReminderDraft(draft)).toEqual(cfg)
  })

  it('keeps SNOOZE_PRESETS order regardless of stored input order', () => {
    const shuffled: ReminderSettings = {
      ...REMINDER_SETTINGS_DEFAULTS,
      snoozePresets: ['pick', 'nextMonday', '15m'],
    }
    const back = fromReminderDraft(toReminderDraft(shuffled))
    expect(back.snoozePresets).toEqual(['15m', 'nextMonday', 'pick'])
  })

  it('trims defaultTime when converting back from the draft', () => {
    const draft = toReminderDraft(REMINDER_SETTINGS_DEFAULTS)
    draft.defaultTime = ' 08:15 '
    expect(fromReminderDraft(draft).defaultTime).toBe('08:15')
  })
})

describe('at-least-one snooze option', () => {
  it('flags when every snooze option is switched off and passes once any one is on', () => {
    const draft = toReminderDraft(REMINDER_SETTINGS_DEFAULTS)
    expect(enabledSnoozeCount(draft)).toBe(SNOOZE_PRESETS.length)
    expect(hasEnabledSnooze(draft)).toBe(true)
    expect(snoozePresetsError(draft)).toBeNull()
    expect(validateReminderSettings(draft)).toEqual({})

    for (const preset of SNOOZE_PRESETS) draft[snoozeKey(preset)] = false
    expect(enabledSnoozeCount(draft)).toBe(0)
    expect(hasEnabledSnooze(draft)).toBe(false)
    expect(snoozePresetsError(draft)).toBe(SNOOZE_MIN_ERROR)
    expect(validateReminderSettings(draft, '1h')).toEqual({ 'snooze.1h': SNOOZE_MIN_ERROR })
    expect(validateReminderSettings(draft)).toEqual({ 'snooze.pick': SNOOZE_MIN_ERROR })

    draft['snooze.tomorrow'] = true
    expect(hasEnabledSnooze(draft)).toBe(true)
    expect(snoozePresetsError(draft)).toBeNull()
    expect(validateReminderSettings(draft, '1h')).toEqual({})
  })

  it('reports both invalid defaultTime and missing snooze presets together', () => {
    const draft = toReminderDraft(REMINDER_SETTINGS_DEFAULTS)
    draft.defaultTime = '99:99'
    for (const preset of SNOOZE_PRESETS) draft[snoozeKey(preset)] = false
    expect(validateReminderSettings(draft, '15m')).toEqual({
      defaultTime: TIME_ERROR,
      'snooze.15m': SNOOZE_MIN_ERROR,
    })
  })
})
