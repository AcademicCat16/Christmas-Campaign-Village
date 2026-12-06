import { MODE } from '../config.ts'
import type { Backend } from '../lib/types.ts'
import { DemoBackend } from './demoBackend.ts'

let instance: Backend | null = null
let pending: Promise<Backend> | null = null
/** Live mode loads the Supabase client lazily so the demo bundle never contains it. */
export function backend(): Promise<Backend> {
  if (instance) return Promise.resolve(instance)
  pending ??= (MODE === 'live' ? import('./liveBackend.ts').then((m) => new m.LiveBackend()) : Promise.resolve(new DemoBackend())).then((b) => (instance = b))
  return pending
}
export const demoBackend = (): DemoBackend | null => (instance instanceof DemoBackend ? instance : null)
