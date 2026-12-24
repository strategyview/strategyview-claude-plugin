import { afterEach, describe, expect, test } from 'bun:test'
import { connect } from 'net'
import { ConnectionEndedError } from '../sign-in/session.ts'
import { startSignIn } from '../sign-in/sign-in.ts'
import { startFakeStrategyView } from './fake-strategyview.ts'
import type { FakeStrategyView } from './fake-strategyview.ts'

const neverCancelled = new AbortController().signal
let service: FakeStrategyView

const start = (options?: Parameters<typeof startFakeStrategyView>[0]): FakeStrategyView => {
  service = startFakeStrategyView(options)
  return service
}

const signIn = async () => {
  const { address, finished } = await startSignIn(service.url, neverCancelled)
  await fetch(address)
  return finished
}

const readRedirect = (address: string): URL =>
  new URL(new URL(address).searchParams.get('redirect_uri') ?? '')

const isListening = (address: string): Promise<boolean> => {
  const { hostname, port } = readRedirect(address)
  return new Promise((resolve) => {
    const socket = connect(Number(port), hostname)
    socket.once('connect', () => {
      socket.destroy()
      resolve(true)
    })
    socket.once('error', () => resolve(false))
  })
}

const pollOutbox = (request: Awaited<ReturnType<typeof signIn>>['fetch']) =>
  request(`${service.url}/channel/outbox`)

const countRenewals = (): number =>
  service.seen.tokenRequests.filter(({ form }) => form.get('grant_type') === 'refresh_token').length

afterEach(() => service.stop())

describe('signing in', () => {
  test('sends what the page and IAM validate, and exchanges the code as a form', async () => {
    start({ scope: 'mcp:read mcp:chart' })
    const { isChartEditable } = await signIn()

    const [authorization] = service.seen.authorizations
    const [exchange] = service.seen.tokenRequests
    expect(authorization?.get('state')?.length).toBeGreaterThanOrEqual(43)
    expect(exchange?.contentType).toStartWith('application/x-www-form-urlencoded')
    expect(exchange?.form.get('grant_type')).toBe('authorization_code')
    expect(isChartEditable).toBe(true)
  })

  test('keeps every endpoint on the address the user named', async () => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled)
    expect(new URL(address).origin).toBe(service.url)
    await fetch(address)
    await finished
  })

  test('sends the browser to the page that opens the chart, without the code', async () => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled)
    const approval = await fetch(address, { redirect: 'manual' })
    const answer = await fetch(approval.headers.get('location') ?? '', { redirect: 'manual' })
    expect(answer.status).toBe(302)
    expect(answer.headers.get('location')).toBe(`${service.url}/authorize/connected`)
    expect(answer.headers.get('referrer-policy')).toBe('no-referrer')
    await finished
  })

  test('answers the callback once and stops listening', async () => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled)
    expect(readRedirect(address).hostname).toBe('127.0.0.1')
    expect(await isListening(address)).toBe(true)
    await fetch(address)
    await finished
    expect(await isListening(address)).toBe(false)
  })

  test.each([
    ['another state', (query: URLSearchParams) => query.set('state', 'other')],
    ['another issuer', (query: URLSearchParams) => query.set('iss', 'https://example.com')],
    ['no issuer', (query: URLSearchParams) => query.delete('iss')],
  ])('refuses an answer with %s without exchanging its code', async (_, change) => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled)
    const refused = finished.catch((error: Error) => error.message)
    const callback = readRedirect(address)
    callback.search = new URLSearchParams({
      code: 'jti.code',
      state: new URL(address).searchParams.get('state') ?? '',
      iss: 'https://app.strategyview.trade',
    }).toString()
    change(callback.searchParams)

    expect((await fetch(callback)).status).toBe(400)
    expect(await refused).toContain('did not belong to this sign-in')
    expect(service.seen.tokenRequests).toHaveLength(0)
    expect(await isListening(address)).toBe(false)
  })

  test('a request for another path does not end the sign-in', async () => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled)
    expect((await fetch(new URL('/favicon.ico', readRedirect(address)))).status).toBe(404)
    await fetch(address)
    await finished
  })

  test('closes when nobody approves in time', async () => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled, 50)
    expect(await finished.catch((error: Error) => error.message)).toContain('in time')
    expect(await isListening(address)).toBe(false)
  })

  test('closes when it is cancelled', async () => {
    start()
    const cancellation = new AbortController()
    const { address, finished } = await startSignIn(service.url, cancellation.signal)
    cancellation.abort(new Error('cancelled'))
    expect(await finished.catch((error: Error) => error.message)).toBe('cancelled')
    expect(await isListening(address)).toBe(false)
  })

  test('a refused code says nothing about the code', async () => {
    start()
    const { address, finished } = await startSignIn(service.url, neverCancelled)
    const refused = finished.catch((error: Error) => error.message)
    const callback = readRedirect(address)
    callback.search = new URLSearchParams({
      code: 'secret.code',
      state: new URL(address).searchParams.get('state') ?? '',
      iss: 'https://app.strategyview.trade',
    }).toString()
    await fetch(callback)
    expect(await refused).toContain('did not accept')
    expect(await refused).not.toContain('secret')
  })
})

describe('renewing', () => {
  test('renews before the token expires', async () => {
    start({ lifetimeSeconds: 0.2 })
    const { fetch: request } = await signIn()
    await pollOutbox(request)
    expect(countRenewals()).toBe(0)
    await Bun.sleep(120)
    expect((await pollOutbox(request)).status).toBe(200)
    expect(countRenewals()).toBe(1)
  })

  test('simultaneous requests share one renewal', async () => {
    start({ renewalDelayMs: 100 })
    const { fetch: request } = await signIn()
    service.expireAccessTokens()
    const responses = await Promise.all(Array.from({ length: 8 }, () => pollOutbox(request)))
    expect(responses.map(({ status }) => status)).toEqual(Array(8).fill(200))
    expect(countRenewals()).toBe(1)
  })

  test('a second 401 after renewing ends the connection', async () => {
    start({ renewalDelayMs: 50 })
    const { fetch: request } = await signIn()
    service.expireAccessTokens()
    const refused = pollOutbox(request).catch((error: unknown) => error)
    await Bun.sleep(20)
    service.revokeSessions()
    expect(await refused).toBeInstanceOf(ConnectionEndedError)
    expect(countRenewals()).toBe(1)
  })

  test('a revoked session ends the connection', async () => {
    start()
    const { fetch: request } = await signIn()
    service.revokeSessions()
    expect(await pollOutbox(request).catch((error: unknown) => error)).toBeInstanceOf(
      ConnectionEndedError
    )
  })

  test('IAM being down does not end the connection', async () => {
    start()
    const { fetch: request } = await signIn()
    service.expireAccessTokens()
    service.setIamDown(true)
    const failed = await pollOutbox(request).catch((error: unknown) => error)
    expect(failed).toBeInstanceOf(Error)
    expect(failed).not.toBeInstanceOf(ConnectionEndedError)
    service.setIamDown(false)
    expect((await pollOutbox(request)).status).toBe(200)
  })
})
