import { useSettings } from '@/data/queries/settings'
import { isModuleOn } from '@/domain/modules-capabilities'

/**
 * Whether the Reminders module is on (Settings ▸ Modules & capabilities). The templates read this, so a page that
 * passes `reminders` loses the panel, the menu item, `Shift+R` and the delete question when the module is off.
 */
export function useRemindersOn(): boolean {
  return isModuleOn(useSettings().data?.modules, 'reminders')
}
