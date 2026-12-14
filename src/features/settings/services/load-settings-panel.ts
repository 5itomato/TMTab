type SettingsModule = typeof import('../components/SettingsPanel')

let loaded: SettingsModule | undefined
let pending: Promise<SettingsModule> | undefined

export const getLoadedSettingsPanel = () => loaded?.SettingsPanel

/** Fetch the local settings chunk only when the drawer is requested, once per page. */
export function loadSettingsPanel(): Promise<SettingsModule> {
  pending ??= import('../components/SettingsPanel').then((module) => {
    loaded = module
    return module
  })
  return pending
}
