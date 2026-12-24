import { createHash } from 'crypto'
import { chmodSync, rmSync } from 'fs'
import { createServer } from 'net'
import type { Socket } from 'net'
import { tmpdir } from 'os'
import { join } from 'path'

const LISTEN_RETRY_MS = 1_000
const MONITOR_WAIT_MS = 3_000
const MONITOR_CHECK_MS = 100
const isWindows = process.platform === 'win32'

export type PanelNotice = 'question' | 'connected' | 'sign_in_failed' | 'disconnected'

export const findNoticeAddress = (): string | undefined => {
  const sessionId = process.env.CLAUDE_CODE_SESSION_ID
  if (sessionId === undefined || sessionId.length === 0) return undefined

  const name = `satoshi-ai-${createHash('sha256').update(sessionId).digest('hex').slice(0, 16)}`
  return isWindows ? `\\\\.\\pipe\\${name}` : join(tmpdir(), `${name}.sock`)
}

export const openPanelNotices = () => {
  const monitors = new Set<Socket>()
  const unheard: string[] = []
  const address = findNoticeAddress()

  const removeSocketFile = (): void => {
    if (address !== undefined && !isWindows) rmSync(address, { force: true })
  }

  const server = createServer((monitor) => {
    monitors.add(monitor)
    monitor.on('error', () => monitor.destroy())
    monitor.on('close', () => monitors.delete(monitor))
    monitor.write(unheard.splice(0).join(''))
  })

  const listen = (): void => {
    removeSocketFile()
    server.listen(address, () => {
      if (address !== undefined && !isWindows) chmodSync(address, 0o600)
    })
  }

  if (address !== undefined) {
    server.on('error', () => setTimeout(listen, LISTEN_RETRY_MS).unref())
    listen()
  }

  return {
    isHeard: async (): Promise<boolean> => {
      const deadline = Date.now() + MONITOR_WAIT_MS
      while (monitors.size === 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, MONITOR_CHECK_MS))
      }
      return monitors.size > 0
    },
    tell: (notice: PanelNotice, content: string): void => {
      const line = `${notice}: ${content.replace(/\s+/g, ' ')}\n`
      if (monitors.size === 0) unheard.push(line)
      for (const monitor of monitors) monitor.write(line)
    },
    close: removeSocketFile,
  }
}
