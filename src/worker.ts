import type { OrcaWorkerApi } from 'orca/worker'
import { execFile, spawn } from 'node:child_process'
import { open } from 'node:fs/promises'
import { parseLog, scheduleError, step, workWindow, type Memory, type Schedule, type Status, type VpnState } from './logic'

const TICK_MS = 15_000
const RETRY_MS = 90_000
const MAX_ATTEMPTS = 5
const LOG_TAIL = 64 * 1024

export interface System {
  readLog(): Promise<string>
  /** Runs OpenVPN Connect's CLI and returns its stdout. */
  run(exe: string, args: string[]): Promise<string>
  /** Starts OpenVPN Connect without waiting: when no instance runs, this one stays as the app. */
  launch(exe: string, args: string[]): void
  sleep(ms: number): Promise<void>
  now(): Date
}

const nodeSystem: System = {
  async readLog() {
    const file = await open(`${process.env.APPDATA}\\OpenVPN Connect\\log\\ovpn.log`, 'r')
    try {
      const { size } = await file.stat()
      const length = Math.min(size, LOG_TAIL)
      const buffer = new Uint8Array(length)
      await file.read(buffer, 0, length, size - length)
      return new TextDecoder().decode(buffer)
    } finally {
      await file.close()
    }
  },
  run: (exe, args) =>
    new Promise((resolve, reject) => {
      execFile(exe, args, { timeout: 20_000, windowsHide: true }, (error, stdout) => (error ? reject(error) : resolve(stdout)))
    }),
  launch(exe, args) {
    const child = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: true })
    child.on('error', () => undefined)
    child.unref()
  },
  sleep: (ms) => new Promise((resolve) => void setTimeout(resolve, ms)),
  now: () => new Date()
}

let sys = nodeSystem
let timer: ReturnType<typeof setInterval> | undefined

/** Tests swap OpenVPN Connect and the clock for stubs. */
export function useSystem(s: System): void {
  sys = s
}

interface Settings extends Schedule {
  profile: string
  connectPath: string
}

function message(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export default function activate(orca: OrcaWorkerApi): void {
  let running: Promise<void> | null = null
  let prev: VpnState | undefined
  let last: Status = { state: 'disconnected', manual: false }
  let attempts = 0
  let lastAttemptAt = 0
  let error: string | null = null

  const settings = async (): Promise<Settings> => {
    const s = await orca.settings.get()
    return {
      profile: String(s.profile ?? '').trim(),
      connectPath: String(s.connectPath || 'C:\\Program Files\\OpenVPN Connect\\OpenVPNConnect.exe'),
      startTime: String(s.startTime ?? '09:00'),
      endTime: String(s.endTime ?? '18:00'),
      workDays: String(s.workDays ?? '12345')
    }
  }

  const memory = async (): Promise<Memory> => ((await orca.storage.get('memory')) as Memory | null) ?? { keep: false, window: null }

  const setKeep = async (keep: boolean): Promise<void> => {
    await orca.storage.set('memory', { ...(await memory()), keep } as never)
    attempts = 0
    error = null
  }

  const notify = (body: string) => orca.host.call('notifications.show', { title: 'OpenVPN', body }).catch(() => undefined)

  const profileId = async (s: Settings): Promise<string> => {
    const list = JSON.parse(await sys.run(s.connectPath, ['--list-profiles'])) as { id: string; name: string }[]
    const found = s.profile ? list.find((p) => p.id === s.profile || p.name === s.profile) : list[0]
    if (!found) throw new Error(s.profile ? `No OpenVPN Connect profile has the id or name "${s.profile}"` : 'OpenVPN Connect has no profiles')
    return found.id
  }

  const connect = async (s: Settings): Promise<void> => {
    const id = await profileId(s)
    const log = await sys.readLog().catch(() => '')
    // A "Connection failed" popup blocks new attempts, so restart the app; only when the log proves the tunnel is down.
    if (log.includes('EVENT: DISCONNECTED') && parseLog(log).state === 'disconnected') {
      await sys.run(s.connectPath, ['--quit']).catch(() => undefined)
      await sys.sleep(3_000)
    }
    sys.launch(s.connectPath, [`--connect-shortcut=${id}`])
  }

  const describe = async (): Promise<{ text: string; tooltip: string }> => {
    const s = await settings()
    const mem = await memory()
    const state = { connected: 'connected', connecting: 'connecting', disconnected: 'off' }[last.state]
    const mode = mem.keep
      ? mem.window
        ? 'Keeping it up: work hours'
        : 'Keeping it up: connected by hand'
      : 'Not reconnecting until you connect or work hours start'
    const hours = `Work hours ${s.startTime}-${s.endTime}, days ${s.workDays}`
    const lines = [mode, scheduleError(s) ?? hours, error ? `Error: ${error}` : null, 'Click to connect or disconnect']
    return { text: `VPN: ${state}`, tooltip: lines.filter(Boolean).join('\n') }
  }

  const refreshStatusBar = async (): Promise<void> => {
    const { text, tooltip } = await describe()
    const keep = (await memory()).keep
    const tone = last.state === 'connected' ? 'success' : last.state === 'connecting' ? 'warning' : keep ? 'danger' : 'neutral'
    await orca.host.call('statusBar.update', { id: 'vpn', text, tooltip, tone }).catch(() => undefined)
  }

  const runTick = async (): Promise<void> => {
    try {
      const s = await settings()
      const status = parseLog(await sys.readLog().catch(() => ''))
      const { mem, why } = step(await memory(), workWindow(sys.now(), s), status, prev)
      if (why) {
        await orca.storage.set('memory', mem as never)
        orca.log(why)
        attempts = 0
      }
      prev = status.state
      last = status
      if (status.state === 'connected') {
        attempts = 0
        error = null
      }
      // shortcut: a "connecting" state is left to OpenVPN Connect; add a stuck timeout if it ever hangs there.
      const due = sys.now().getTime() - lastAttemptAt >= RETRY_MS
      if (!mem.keep || status.state !== 'disconnected' || !due) return
      if (attempts === MAX_ATTEMPTS) {
        attempts++
        await notify(`Could not bring the VPN back after ${MAX_ATTEMPTS} attempts. Connect by hand to try again.`)
        return
      }
      if (attempts > MAX_ATTEMPTS) return
      attempts++
      lastAttemptAt = sys.now().getTime()
      try {
        await connect(s)
        orca.log(`VPN is down: connecting (attempt ${attempts}/${MAX_ATTEMPTS})`)
      } catch (e) {
        error = message(e)
        orca.log(`Connect failed: ${error}`)
      }
    } finally {
      await refreshStatusBar()
    }
  }

  const tick = (): Promise<void> => (running ??= runTick().finally(() => (running = null)))

  const connectNow = async (): Promise<string> => {
    await setKeep(true)
    try {
      lastAttemptAt = sys.now().getTime()
      if (last.state === 'disconnected') await connect(await settings())
      return 'VPN: connecting, will keep it up'
    } catch (e) {
      error = message(e)
      return `VPN: connect failed: ${error}`
    } finally {
      await refreshStatusBar()
    }
  }

  const disconnectNow = async (): Promise<string> => {
    await setKeep(false)
    sys.launch((await settings()).connectPath, ['--disconnect-shortcut'])
    await refreshStatusBar()
    return 'VPN: disconnected, not reconnecting until you connect or work hours start'
  }

  orca.commands.register('openvpn.connect', connectNow)
  orca.commands.register('openvpn.disconnect', disconnectNow)
  orca.commands.register('openvpn.toggle', () => (last.state === 'disconnected' ? connectNow() : disconnectNow()))
  orca.commands.register('openvpn.status', async () => {
    await tick()
    const { text, tooltip } = await describe()
    return `${text}. ${tooltip.split('\n').slice(0, -1).join('. ')}`
  })

  orca.settings.onDidChange(() => void tick())

  timer = setInterval(() => void tick(), TICK_MS)
  void tick()
}

export function deactivate(): void {
  clearInterval(timer)
  timer = undefined
}
