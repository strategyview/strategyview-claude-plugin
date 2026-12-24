import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { randomUUID } from 'crypto'
import { mkdtempSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { startFakeStrategyView } from './fake-strategyview.ts'
import type { FakeStrategyView } from './fake-strategyview.ts'


const PLUGIN_ROOT = join(import.meta.dir, '..')
let service: FakeStrategyView
let home: string
let client: Client
let monitor: Bun.Subprocess<'ignore', 'pipe', 'inherit'> | undefined
let sessionId: string
let notices: string
let log: string

const startMonitor = (): void => {
  const started = Bun.spawn([process.execPath, 'monitors/question-monitor.ts'], {
    cwd: PLUGIN_ROOT,
    stdin: 'ignore',
    stdout: 'pipe',
    stderr: 'inherit',
    env: { ...process.env, CLAUDE_CODE_SESSION_ID: sessionId },
  })
  monitor = started
  void started.stdout.pipeTo(
    new WritableStream({
      write: (chunk: Uint8Array) => {
        notices += new TextDecoder().decode(chunk)
      },
    })
  )
}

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
      CLAUDE_CODE_SESSION_ID: sessionId,
      ...environment,
    } as Record<string, string>,
  })
  transport.stderr?.on('data', (chunk) => {
    log += String(chunk)
  })
  client = new Client({ name: 'test', version: '1' })
  await client.connect(transport)
}

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const { content, isError } = await client.callTool({ name, arguments: args })
  const texts = (content as { text: string }[]).map((part) => part.text)
  return { text: texts.join('\n\n'), isError: isError === true }
}

const waitFor = async <T>(read: () => T | undefined): Promise<T> => {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const value = read()
    if (value !== undefined) return value
    await Bun.sleep(25)
  }
  throw new Error(`nothing arrived; stderr: ${log}`)
}

const findNotices = (name: string): string[] =>
  notices.split('\n').filter((line) => line.startsWith(`${name}: `))

const waitForNotice = (name: string): Promise<string> => waitFor(() => findNotices(name).at(-1))

const listToolNames = async () => (await client.listTools()).tools.map(({ name }) => name)

beforeEach(() => {
  service = startFakeStrategyView()
  home = mkdtempSync(join(tmpdir(), 'satoshi-ai-'))
  sessionId = randomUUID()
  notices = ''
  log = ''
  startMonitor()
})

afterEach(async () => {
  await client.close()
  monitor?.kill()
  await monitor?.exited
  service.stop()
  rmSync(home, { recursive: true, force: true })
})

describe('connect', () => {
  test('signs in, offers the data tools and carries questions and answers', async () => {
    await startPlugin()
    expect(await listToolNames()).toEqual(['next_question', 'reply', 'connect'])

    const connected = await call('connect', { url: service.url })
    expect(connected.isError).toBe(false)
    expect(connected.text).toContain('not production')
    expect(connected.text).toContain('allowed to read the chart')
    expect(connected.text).not.toContain('no longer needed')
    expect(connected.text).not.toContain('update Claude Code')
    expect(await listToolNames()).toContain('ohlc_history')
    expect((await call('ohlc_history')).text).toBe('candles')

    service.ask('question-1', 'Where is the flip?')
    expect(await waitForNotice('question')).toBe('question: 1 waiting. Call next_question.')
    expect((await call('next_question')).text).toBe(
      'timeframe: 1h\nmessage_id: question-1\nquestion:\nWhere is the flip?'
    )
    expect((await call('next_question')).text).toBe('No question is waiting.')
    expect((await call('reply', { message_id: 'question-1', text: 'At 90k' })).text).toBe('sent')
    expect(service.seen.replies).toEqual([{ message_id: 'question-1', text: 'At 90k' }])
  })

  test('turns on auto-update later without touching the connection', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    expect((await call('connect', { auto_update: true })).text).toStartWith('Auto-update is now on')
    expect(service.seen.authorizations).toHaveLength(1)
    expect((await call('ohlc_history')).text).toBe('candles')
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
    expect(await waitForNotice('connected')).toContain('Connected to')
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
    const said = [connected.text, notice, log].join('\n')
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

describe('waiting questions', () => {
  test('are handed over one by one, and never announced with their text', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.ask('question-1', 'First')
    service.ask('question-2', 'Second')
    await waitFor(() => findNotices('question').find((line) => line.includes('2 waiting')))

    const first = await call('next_question')
    expect(first.text).toContain('question:\nFirst')
    expect(first.text).toContain('1 more waiting.')
    expect((await call('next_question')).text).toEndWith('question:\nSecond')
    expect(notices).not.toContain('First')
  })

  test('are announced once the monitor starts, when it starts late', async () => {
    monitor?.kill()
    await monitor?.exited
    await startPlugin()
    expect((await call('connect', { url: service.url })).text).toContain('update Claude Code')
    service.ask('question-1', 'Is anyone there?')
    await Bun.sleep(300)

    startMonitor()
    await waitForNotice('question')
    expect((await call('next_question')).text).toContain('Is anyone there?')
  })

  test('are dropped when another session takes the chat', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.ask('question-1', 'Too late')
    await waitForNotice('question')
    service.connectAnotherSession()
    await waitForNotice('disconnected')
    expect((await call('next_question')).text).toContain('Not connected')
  })
})

describe('an open connection', () => {
  test('follows the token when it renews', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.expireAccessTokens()
    expect((await call('ohlc_history')).text).toBe('candles')
    service.ask('question-2', 'And now?')
    await waitForNotice('question')
    expect((await call('next_question')).text).toContain('And now?')
    expect(new Set(service.seen.dataTokens).size).toBe(2)
    expect(
      service.seen.tokenRequests.filter(({ form }) => form.get('grant_type') === 'refresh_token')
    ).toHaveLength(1)
  })

  test('stops and says so when another session takes the chat', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.connectAnotherSession()
    expect(await waitForNotice('disconnected')).toContain('another session')
    expect(await listToolNames()).toEqual(['next_question', 'reply', 'connect'])
    expect((await call('reply', { message_id: 'x', text: 'x' })).text).toContain('Not connected')

    const polls = service.seen.channelTokens.length
    await Bun.sleep(1_500)
    expect(service.seen.channelTokens).toHaveLength(polls)
    expect(findNotices('disconnected')).toHaveLength(1)
  })

  test('stops and says so when the connection is revoked', async () => {
    await startPlugin()
    await call('connect', { url: service.url })
    service.revokeSessions()
    expect(await waitForNotice('disconnected')).toContain('revoked or expired')
    expect(await listToolNames()).toEqual(['next_question', 'reply', 'connect'])
  })

  test('a token from the environment is used and never renewed', async () => {
    await startPlugin({ SATOSHI_AI_URL: service.url, SATOSHI_AI_TOKEN: 'not-valid' })
    expect(await waitForNotice('disconnected')).toContain('revoked or expired')
    expect(service.seen.tokenRequests).toHaveLength(0)
  })
})
