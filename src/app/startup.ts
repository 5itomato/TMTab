import { DEFAULT_ACTIVE_SETTINGS as DEFAULT_SETTINGS } from '../shared/constants/defaults'
import { applyStartupAppearance, readStartupSettings } from '../shared/services/startup-appearance'

// Built as a classic, parser-blocking local script: MV3 does not allow inline JavaScript.
const settings = readStartupSettings() ?? DEFAULT_SETTINGS
window.__tmtStartupSettings = settings
applyStartupAppearance(settings)
