import { useSettings } from '@/shared/contexts/SettingsContext'
import { Disclosure } from '@/shared/components/Disclosure'
import { SEARCH_ENGINES, getEngine } from '@/features/search/constants'
import { CustomSearchEngines } from './CustomSearchEngines'

export function SearchSettings() {
  const { settings, updateSettings } = useSettings()
  const engines = [...SEARCH_ENGINES, ...settings.customSearchEngines]
  return (
    <div className="control-stack">
      <label className="select-control">
        <span>默认搜索引擎</span>
        <select
          aria-label="默认搜索引擎"
          value={settings.searchEngine}
          onChange={(event) => {
            const engine = engines.find((item) => item.id === event.target.value)
            if (engine)
              void updateSettings((current) => ({
                searchEngine: getEngine(engine.id, current.customSearchEngines).id,
              })).catch(() => undefined)
          }}
        >
          {engines.map((engine) => (
            <option key={engine.id} value={engine.id}>
              {engine.name}
            </option>
          ))}
        </select>
      </label>
      <Disclosure title="搜索指令">
        <p className="setting-hint">
          输入指令、空格和关键词，例如 !gh react。本次搜索不改变默认引擎。
        </p>
        <p className="setting-hint">
          {engines
            .filter((engine) => engine.shortcut)
            .map((engine) => `!${engine.shortcut} ${engine.name}`)
            .join('；')}
          。
        </p>
      </Disclosure>
      <CustomSearchEngines />
    </div>
  )
}
