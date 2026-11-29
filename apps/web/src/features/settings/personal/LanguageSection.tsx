import { useMemo } from 'react'
import { SettingsSection } from '@/components/settings/SettingsSection'
import type { SettingsGroup } from '@/components/settings/rows'
import type { Me } from '@/data/api/session'
import { useSettings } from '@/data/queries/settings'
import {
  LANGUAGE_OPTIONS,
  LOCALE_OPTIONS,
  USE_DEVICE,
  USE_WORKSPACE,
} from '@/domain/personal-preferences'
import {
  DATE_FORMAT_OPTIONS,
  NUMBER_FORMAT_OPTIONS,
  REGIONAL_DEFAULTS,
  formatDateAs,
  formatNumberAs,
} from '@/domain/regional'
import { deviceFormats } from '@/lib/format'
import { LANGUAGE_HELP } from './help'
import { useMeBlock } from './use-me-block'

const KEYS = ['language', 'locale', 'dateFmt', 'numFmt'] as const
type Block = Pick<Me, (typeof KEYS)[number]>

const options = (list: readonly string[]) => list.map((value) => ({ value, label: value }))

/** 5 December 2026 and 1234567.89 — the samples every option is previewed with. */
const SAMPLE_DATE = '2026-12-05'
const SAMPLE_NUMBER = 1234567.89
const dateSample = (fmt: string) => formatDateAs(SAMPLE_DATE, fmt)
const numberSample = (fmt: string) => formatNumberAs(SAMPLE_NUMBER, fmt)

/**
 * Settings ▸ Personal ▸ Language & region (`/settings/me-language`). Language and locale are the prototype's two
 * rows. Date and number format are an addition, each one of three choices (`resolveRegional`): Workspace default,
 * Match my device (the device's locale, mapped to the nearest offered format), or a format of the person's own.
 * Every option shows what it prints (5 Dec 2026 / 1234567.89), so nobody picks "device" without seeing the result.
 */
export function LanguageSection() {
  const block = useMeBlock(KEYS)
  const settings = useSettings()
  const workspace = settings.data?.regional ?? REGIONAL_DEFAULTS

  const groups = useMemo<readonly SettingsGroup<Block>[]>(() => {
    // What "Workspace default" and "Match my device" give right now, shown in the options themselves.
    const device = deviceFormats()
    const choices = (list: readonly string[], workspaceFmt: string, deviceFmt: string | undefined, sample: (f: string) => string) => [
      { value: USE_WORKSPACE, label: `Workspace default — ${sample(workspaceFmt)}` },
      { value: USE_DEVICE, label: `Match my device — ${sample(deviceFmt ?? workspaceFmt)}` },
      // A number format's name is already its sample; a date format's name gets one.
      ...list.map((value) => ({ value, label: sample(value) === value ? value : `${value} — ${sample(value)}` })),
    ]
    return [
      {
        id: 'language',
        title: 'Language',
        rows: [
          { key: 'language', label: 'Language', control: { type: 'select', options: options(LANGUAGE_OPTIONS) }, default: 'English (India)' },
          { key: 'locale', label: 'Locale', control: { type: 'select', options: options(LOCALE_OPTIONS) }, default: 'en-IN' },
        ],
      },
      {
        id: 'formats',
        title: 'Formats',
        rows: [
          {
            key: 'dateFmt',
            label: 'Date format',
            control: { type: 'select', options: choices(DATE_FORMAT_OPTIONS, workspace.dateFmt, device.dateFmt, dateSample) },
            default: USE_WORKSPACE,
            defaultText: `Workspace default — ${dateSample(workspace.dateFmt)}`,
          },
          {
            key: 'numFmt',
            label: 'Number format',
            control: { type: 'select', options: choices(NUMBER_FORMAT_OPTIONS, workspace.numFmt, device.numFmt, numberSample) },
            default: USE_WORKSPACE,
            defaultText: `Workspace default — ${numberSample(workspace.numFmt)}`,
          },
        ],
      },
    ]
  }, [workspace])

  return (
    <SettingsSection<Block>
      id="me-language"
      title="Language & region"
      help={LANGUAGE_HELP}
      saved={block.saved}
      isLoading={block.isLoading || settings.isLoading}
      error={block.error ?? settings.error}
      onRetry={block.onRetry}
      onSave={(next) => block.onSave(next)}
      groups={groups}
    />
  )
}
