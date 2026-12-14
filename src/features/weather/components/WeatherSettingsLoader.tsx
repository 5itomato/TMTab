import { WeatherModule } from './WeatherModule'
const load = () => import('./WeatherSettings').then((module) => module.WeatherSettings)
export function WeatherSettingsLoader() {
  return <WeatherModule load={load} />
}
