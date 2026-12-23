import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { startFakeStrategyView } from './fake-strategyview.ts'
import type { FakeStrategyView } from './fake-strategyview.ts'

type Notice = { content: string; meta: Record<string, string> }

const PLUGIN_ROOT = join(import.meta.dir, '..')
let service: FakeStrategyView
let home: string
let client: Client
let notices: Notice[]
let log: string

const startPlugin = async (environment: Record<string, string> = {}): Promise<void> => {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--preload', './tests/fake-browser.ts', 'server.ts'],
    cwd: PLUGIN_ROOT,
    stderr: 'pipe',
    env: {
      ...process.env,
      HOME: home,
      USERPROFILE: home,
      CLAUDE_CONFIG_DIR: home,
      ...environment,
    } as Record<string, string>,
  })
  transport.stderr?.on('data', (chunk) => {
    log += String(chunk)
  })
  client = new Client({ name: 'test', version: '1' })
  client.fallbackNotificationHandler = async ({ method, params }) => {
    if (method === 'notifications/claude/channel') notices.push(params as unknown as Notice)
  }
  await client.connect(transport)
}

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const { content, isError } = await client.callTool({ name, arguments: args })
  const [first] = content as { text: string }[]
  return { text: first?.text ?? '', isError: isError === true }
}

const waitFor = async <T>(read: () => T | undefined): Promise<T> => {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = read()
    if (value !== undefined) return value
    await Bun.sleep(25)
  }
  throw new Error(`nothing arrived; stderr: ${log}`)
}

const waitForNotice = (event: string): Promise<Notice> =>
  waitFor(() => notices.find(({ meta }) => meta.event === event))

const listToolNames = async () => (await client.listTools()).tools.map(({ name }) => name)

beforeEach(() => {
  service = startFakeStrategyView()
  home = mkdtempSync(join(tmpdir(), 'satoshi-ai-'))
  notices = []
  log = ''
})

afterEach(async () => {
  await client.close()
  service.stop()
  rmSync(home, { recursive: true, force: true })
})

describe('connect', () => {
  test('signs in, offers the data tools and carries questions and answers', async () => {
    await startPlugin()
    expect(await listToolNames()).toEqual(['reply', 'connect'])

    const connected = await call('connect', { url: service.url })
    expect(connected.isError).toBe(false)
    expect(connected.text).toContain('not production')
    expect(connected.text).toContain('allowed to read the chart')
    expect(connected.text).not.toContain('no longer needed')
    expect(await listToolNames()).toContain('ohlc_history')
    expect((await call('ohlc_history')).text).toBe('candles')

    service.ask('question-1', 'Where is the flip?')
    const question = await waitFor(() => notices.find(({ meta }) => meta.message_id === 'question-1'))
    expect(question).toEqual({
      content: 'Where is the flip?',
      meta: { timeframe: '1h', message_id: 'question-1' },
    })
    expect((await call('reply', { message_id: 'question-1', text: 'At 90k' })).text).toBe('sent')
    expect(service.seen.replies).toEqual([{ message_id: 'question-1', text: 'At 90k' }])
  })

  test('ignores a typed code and says so', async () => {
    await startPlugin()
    const { text } = await call('connect', { url: service.url, code: 'WDJB-MJHT' })
    expect(text).toContain('Connected to')
    expect(text).toContain('The code is no longer needed, so it was ignored.')
  })

  test('gives the address when no browser opens, and tells when it was approved', async () => {
    await startPlugin({ FAKE_BROWSER: 'missing' })
    const { text } = await call('connect', { url: service.url })
    const address = text.match(/http:\S+\/authorize\S+/)?.[0] ?? ''
    expect(text).toContain('No browser could be opened')

    await fetch(address)
    expect((await waitForNotice('connected')).content).toContain('Connected to')
    expect(await listToolNames()).toContain('ohlc_history')
  })

  test('refuses an address that would send the tokens in the clear', async () => {
    await startPlugin()
    const { text, isError } = await call('connect', { url: 'http://example.com' })
    expect(isError).toBe(true)
    expect(text).toContain('https://')
  })

  test('no token or code reaches the conversation or the log', async () => {
    await startPlugin()
    const connected = await call('connect', { url: service.url })
    service.revokeSessions()
    const notice = await waitForNotice('disconnected')
    const said = [connected.text, notice.content, log].join('\n')
    const secrets = [
      ...service.seen.channelTokens.map((header) => header.replace('Bearer ', '')),
      ...service.seen.tokenRequests.flatMap(({ form }) =>
        ['code', 'code_verifier', 'refresh_token'].flatMap((name) => form.get(name) ?? [])
      ),
    ]
    expect(secrets.length).toBeGreaterThan(2)
    for (const secret of secrets) expect(said).not.toContain(secret)
  })
})

describe('an open connection', () => {
  test('follows the token when it renews', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.expireAccessTokens()
    expect((await call('ohlc_history')).text).toBe('candles')
    service.ask('question-2', 'And now?')
    await waitFor(() => notices.find(({ meta }) => meta.message_id === 'question-2'))
    expect(new Set(service.seen.dataTokens).size).toBe(2)
    expect(
      service.seen.tokenRequests.filter(({ form }) => form.get('grant_type') === 'refresh_token')
    ).toHaveLength(1)
  })

  test('stops and says so when another session takes the chat', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.connectAnotherSession()
    expect((await waitForNotice('disconnected')).content).toContain('another session')
    expect(await listToolNames()).toEqual(['reply', 'connect'])
    expect((await call('reply', { message_id: 'x', text: 'x' })).text).toContain('Not connected')

    const polls = service.seen.channelTokens.length
    await Bun.sleep(1_500)
    expect(service.seen.channelTokens).toHaveLength(polls)
    expect(notices.filter(({ meta }) => meta.event === 'disconnected')).toHaveLength(1)
  })

  test('stops and says so when the connection is revoked', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.revokeSessions()
    expect((await waitForNotice('disconnected')).content).toContain('revoked or expired')
    expect(await listToolNames()).toEqual(['reply', 'connect'])
  })

  test('a token from the environment is used and never renewed', async () => {
    await startPlugin({ SATOSHI_AI_URL: service.url, SATOSHI_AI_TOKEN: 'not-valid' })
    expect((await waitForNotice('disconnected')).content).toContain('revoked or expired')
    expect(service.seen.tokenRequests).toHaveLength(0)
  })
})
