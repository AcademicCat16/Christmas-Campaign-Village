/** Event-time helpers. All event scheduling is America/New_York; storage is UTC. */
export const TZ = 'America/New_York'
export const DEFAULT_REVEAL_UTC = '2026-12-11T23:00:00Z' // Friday, December 11, 2026, 6:00 PM Eastern

const fmt = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...opts })
export const formatET = (iso: string | Date) => fmt({ weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso))
export const formatDateET = (isoDate: string) => fmt({ weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${isoDate}T12:00:00Z`))
export const formatTimeET = (iso: string | Date) => fmt({ hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(new Date(iso))

/** "YYYY-MM-DD" of an instant in Eastern Time. */
export function dateInET(d: Date): string {
  const p = fmt({ year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d)
  const g = (t: string) => p.find((x) => x.type === t)!.value
  return `${g('year')}-${g('month')}-${g('day')}`
}

/** Convert an Eastern wall-clock time ("2026-12-11", "18:00") to a UTC ISO string (handles EST/EDT). */
export function easternToUtc(date: string, time: string): string {
  const [y, mo, d] = date.split('-').map(Number), [h, mi] = time.split(':').map(Number)
  let guess = Date.UTC(y, mo - 1, d, h, mi)
  for (let i = 0; i < 3; i++) {
    const p = fmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess))
    const g = (t: string) => Number(p.find((x) => x.type === t)!.value)
    const shown = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'))
    guess += Date.UTC(y, mo - 1, d, h, mi) - shown
  }
  return new Date(guess).toISOString()
}

/** Wall-clock pieces of a UTC instant in Eastern Time, for <input type=date/time>. */
export function utcToEasternParts(iso: string): { date: string; time: string } {
  const p = fmt({ year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(iso))
  const g = (t: string) => p.find((x) => x.type === t)!.value
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}` }
}

export function countdownParts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return { days: Math.floor(s / 86400), hours: Math.floor((s % 86400) / 3600), minutes: Math.floor((s % 3600) / 60), seconds: s % 60 }
}
