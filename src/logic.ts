// Pure rules: work hours, OpenVPN Connect log parsing, and when to keep the tunnel up.
export {}

export interface Schedule {
  startTime: string
  endTime: string
  workDays: string
}

export type VpnState = 'connected' | 'connecting' | 'disconnected'

export interface Status {
  state: VpnState
  /** The last disconnect came from the Disconnect button or app quit, not from a drop. */
  manual: boolean
}

/** keep: reconnect on drops. window: the work window we were last inside, null outside. */
export interface Memory {
  keep: boolean
  window: string | null
}

export function parseHm(text: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec(text.trim())
  if (!m || +m[1] > 23 || +m[2] > 59) return null
  return +m[1] * 60 + +m[2]
}

export function scheduleError(s: Schedule): string | null {
  const start = parseHm(s.startTime)
  const end = parseHm(s.endTime)
  if (start === null || end === null) return 'Work hours must be HH:MM'
  // shortcut: no windows across midnight; split the setting into two windows if night shifts appear.
  if (end <= start) return 'Work end must be later than work start'
  if (!/^[1-7]*$/.test(s.workDays)) return 'Working days must be digits 1 (Monday) to 7 (Sunday)'
  return null
}

/** The local date of the work window `now` falls in, or null outside work hours. */
export function workWindow(now: Date, s: Schedule): string | null {
  if (scheduleError(s)) return null
  const weekday = String(now.getDay() || 7)
  const minutes = now.getHours() * 60 + now.getMinutes()
  if (!s.workDays.includes(weekday)) return null
  if (minutes < parseHm(s.startTime)! || minutes >= parseHm(s.endTime)!) return null
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const DROP = /NEED_CREDS|AUTH_FAILED|RECONNECTING|Session invalidated|NETWORK_UNREACHABLE|KEEPALIVE/

/** Reads the tail of %APPDATA%\OpenVPN Connect\log\ovpn.log. */
export function parseLog(text: string): Status {
  const connected = text.lastIndexOf('EVENT: CONNECTED')
  const disconnected = text.lastIndexOf('EVENT: DISCONNECTED')
  const started = Math.max(text.lastIndexOf('OpenVPN core '), text.lastIndexOf('EVENT: RECONNECTING'))
  const latest = Math.max(connected, disconnected, started)
  if (latest === -1 || latest === disconnected) {
    // A button press tears the tun down right after CONNECTED; a drop logs its cause first.
    const between = connected === -1 ? '' : text.slice(connected, disconnected)
    return { state: 'disconnected', manual: between.includes('signaling tun destroy event') && !DROP.test(between) }
  }
  return { state: latest === connected ? 'connected' : 'connecting', manual: false }
}

/** Applies what happened since the last tick; `prev` is undefined on the first tick after start. */
export function step(mem: Memory, window: string | null, status: Status, prev: VpnState | undefined): { mem: Memory; why: string | null } {
  if (window !== mem.window) {
    return window
      ? { mem: { keep: true, window }, why: 'Work hours started: keeping the VPN up' }
      : { mem: { keep: false, window }, why: 'Work hours ended: no longer reconnecting' }
  }
  if (prev !== undefined && prev !== status.state) {
    if (status.state === 'connected' && !mem.keep) return { mem: { ...mem, keep: true }, why: 'Connected by hand: keeping it up' }
    if (prev === 'connected' && status.state === 'disconnected' && status.manual && mem.keep) {
      return { mem: { ...mem, keep: false }, why: 'Disconnected by hand: not reconnecting until you connect or work hours start' }
    }
  }
  return { mem, why: null }
}
