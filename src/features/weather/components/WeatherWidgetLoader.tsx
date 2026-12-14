import { WeatherModule } from './WeatherModule'
const load = () => import('./WeatherWidget').then((module) => module.WeatherWidget)
export function WeatherWidgetLoader() {
  return <WeatherModule load={load} />
}
