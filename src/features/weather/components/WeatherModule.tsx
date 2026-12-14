import { Component, useEffect, useState, type ComponentType, type ReactNode } from 'react'

class WeatherBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}
/** Optional code failures stay inside weather; search and saved sites remain usable. */
export function WeatherModule({ load }: { readonly load: () => Promise<ComponentType> }) {
  const [Content, setContent] = useState<ComponentType | null>(null)
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const fail = () => {
      if (active) {
        active = false
        setFailed(true)
      }
    }
    const timeout = setTimeout(fail, 8000)
    void load().then(
      (component) => {
        clearTimeout(timeout)
        if (active) {
          setContent(() => component)
          setFailed(false)
        }
      },
      () => {
        clearTimeout(timeout)
        fail()
      },
    )
    return () => {
      active = false
      clearTimeout(timeout)
    }
  }, [load, attempt])
  const fallback = (
    <p role="status">
      天气组件暂时无法加载。
      <button
        type="button"
        className="text-button"
        onClick={() => {
          setFailed(false)
          setAttempt((value) => value + 1)
        }}
      >
        重新加载天气组件
      </button>
    </p>
  )
  return failed ? (
    fallback
  ) : Content ? (
    <WeatherBoundary key={attempt} fallback={fallback}>
      <Content />
    </WeatherBoundary>
  ) : (
    <p role="status">正在加载天气组件…</p>
  )
}
