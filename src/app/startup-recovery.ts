export const STARTUP_RECOVERY_DELAY_MS = 2_000

/** Keep stalled local reads actionable without exposing defaults or changing saved settings. */
export function startStartupRecovery(reload = () => window.location.reload()): () => void {
  let recovery: HTMLElement | undefined
  let button: HTMLButtonElement | undefined
  const timer = setTimeout(() => {
    recovery = document.createElement('section')
    recovery.className = 'startup-recovery'
    recovery.setAttribute('role', 'status')
    recovery.setAttribute('aria-labelledby', 'startup-recovery-title')

    const heading = document.createElement('h1')
    heading.id = 'startup-recovery-title'
    heading.textContent = '设置读取时间较长'
    const description = document.createElement('p')
    description.textContent = '正在等待本机数据。你可以继续等待，或重新加载此页。'
    button = document.createElement('button')
    button.type = 'button'
    button.className = 'button button-primary'
    button.textContent = '重新加载'
    button.addEventListener('click', reload)
    recovery.append(heading, description, button)
    // The shell stays visible while the authoritative settings or application module load.
    document.body.append(recovery)
  }, STARTUP_RECOVERY_DELAY_MS)

  return () => {
    clearTimeout(timer)
    button?.removeEventListener('click', reload)
    recovery?.remove()
  }
}
