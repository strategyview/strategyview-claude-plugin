import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { createHash, randomUUID } from 'crypto'

const PRODUCTION = 'https://app.strategyview.trade'
const CLIENT_ID = `${PRODUCTION}/oauth/satoshi-ai.json`
const LOOPBACK_CALLBACK = /^http:\/\/127\.0\.0\.1:\d+\/callback$/
const NOT_VALID = { error: 'invalid_grant', error_description: 'The connection is not valid any more' }

type Session = {
  codeChallenge: string
  redirectUri: string
  isActive: boolean
  isRevoked: boolean
  refreshToken: string | undefined
  accessTokens: Set<string>
}

type Options = {
  readonly lifetimeSeconds?: number
  readonly issuer?: string
  readonly scope?: string
  readonly renewalDelayMs?: number
}

export const startFakeStrategyView = ({
  lifetimeSeconds = 3_600,
  issuer = PRODUCTION,
  scope = 'mcp:read',
  renewalDelayMs = 0,
}: Options = {}) => {
  const sessions = new Map<string, Session>()
  const questions: { id: string; text: string; meta: Record<string, string> }[] = []
  const seen = {
    authorizations: [] as URLSearchParams[],
    tokenRequests: [] as { contentType: string | null; form: URLSearchParams }[],
    replies: [] as unknown[],
    dataTokens: [] as string[],
    channelTokens: [] as string[],
  }
  const state = { activeSession: undefined as string | undefined, isIamDown: false }

  const findSession = (request: Request): [string, Session] | undefined => {
    const token = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? ''
    return [...sessions].find(([, session]) => !session.isRevoked && session.accessTokens.has(token))
  }

  const authorize = (params: URLSearchParams): Response => {
    seen.authorizations.push(params)
    const isValid =
      params.get('response_type') === 'code' &&
      params.get('client_id') === CLIENT_ID &&
      params.get('resource') === `${PRODUCTION}/mcp` &&
      params.get('code_challenge_method') === 'S256' &&
      /^[A-Za-z0-9_-]{43}$/.test(params.get('code_challenge') ?? '') &&
      LOOPBACK_CALLBACK.test(params.get('redirect_uri') ?? '')
    if (!isValid) return new Response('refused', { status: 400 })

    const jti = randomUUID()
    const redirectUri = params.get('redirect_uri') ?? ''
    sessions.set(jti, {
      codeChallenge: params.get('code_challenge') ?? '',
      redirectUri,
      isActive: false,
      isRevoked: false,
      refreshToken: undefined,
      accessTokens: new Set(),
    })
    const answer = new URL(redirectUri)
    answer.searchParams.set('code', `${jti}.code`)
    answer.searchParams.set('state', params.get('state') ?? '')
    answer.searchParams.set('iss', issuer)
    return Response.redirect(answer.href, 302)
  }

  const isKeyValid = (session: Session, form: URLSearchParams): boolean => {
    if (form.get('client_id') !== CLIENT_ID) return false
    if (form.get('grant_type') === 'refresh_token') {
      return form.get('refresh_token') === session.refreshToken
    }
    const verifier = form.get('code_verifier') ?? ''
    return (
      !session.isActive &&
      form.get('redirect_uri') === session.redirectUri &&
      createHash('sha256').update(verifier).digest('base64url') === session.codeChallenge
    )
  }

  const answerToken = async (request: Request): Promise<Response> => {
    const form = new URLSearchParams(await request.text())
    seen.tokenRequests.push({ contentType: request.headers.get('content-type'), form })
    if (state.isIamDown) return new Response('<html>bad gateway</html>', { status: 502 })
    if (form.get('grant_type') === 'refresh_token') await Bun.sleep(renewalDelayMs)

    const jti = (form.get('code') ?? form.get('refresh_token') ?? '').split('.', 1)[0] ?? ''
    const session = sessions.get(jti)
    if (session === undefined || session.isRevoked) return Response.json(NOT_VALID, { status: 400 })
    if (!isKeyValid(session, form)) {
      session.isRevoked = true
      return Response.json(NOT_VALID, { status: 400 })
    }

    const accessToken = `access-${randomUUID()}`
    session.isActive = true
    session.refreshToken = `${jti}.${randomUUID()}`
    session.accessTokens.add(accessToken)
    state.activeSession = jti
    return Response.json({
      access_token: accessToken,
      token_type: 'Bearer',
      expires_in: lifetimeSeconds,
      refresh_token: session.refreshToken,
      scope,
    })
  }

  const answerData = async (request: Request): Promise<Response> => {
    if (findSession(request) === undefined) return new Response(null, { status: 401 })
    seen.dataTokens.push(request.headers.get('authorization') ?? '')
    if (request.method === 'GET') return new Response(null, { status: 405 })
    const mcp = new McpServer({ name: 'fake', version: '1' })
    mcp.registerTool('ohlc_history', { description: 'Candles' }, () => ({
      content: [{ type: 'text', text: 'candles' }],
    }))
    const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined })
    await mcp.connect(transport)
    return transport.handleRequest(request)
  }

  const answerChannel = async (request: Request, pathname: string): Promise<Response> => {
    const found = findSession(request)
    if (found === undefined) return new Response(null, { status: 401 })
    if (found[0] !== state.activeSession) return new Response(null, { status: 409 })
    seen.channelTokens.push(request.headers.get('authorization') ?? '')
    if (pathname === '/channel/reply') {
      seen.replies.push(await request.json())
      return new Response(null, { status: 204 })
    }
    if (questions.length === 0) await Bun.sleep(50)
    return Response.json({ data: { messages: questions.splice(0) } })
  }

  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    fetch: (request) => {
      const { pathname, searchParams } = new URL(request.url)
      switch (pathname) {
        case '/.well-known/oauth-authorization-server':
          return Response.json({
            issuer: PRODUCTION,
            authorization_endpoint: `${PRODUCTION}/authorize`,
            token_endpoint: `${PRODUCTION}/auth/session/assistants/token`,
            response_types_supported: ['code'],
            code_challenge_methods_supported: ['S256'],
            token_endpoint_auth_methods_supported: ['none'],
          })
        case '/authorize':
          return authorize(searchParams)
        case '/auth/session/assistants/token':
          return answerToken(request)
        case '/mcp':
          return answerData(request)
        case '/channel/outbox':
        case '/channel/reply':
          return answerChannel(request, pathname)
        default:
          return new Response(null, { status: 404 })
      }
    },
  })

  return {
    url: `http://127.0.0.1:${server.port}`,
    seen,
    ask: (id: string, text: string, meta: Record<string, string> = { timeframe: '1h' }) =>
      questions.push({ id, text, meta }),
    expireAccessTokens: () => sessions.forEach(({ accessTokens }) => accessTokens.clear()),
    revokeSessions: () =>
      sessions.forEach((session) => {
        session.isRevoked = true
      }),
    connectAnotherSession: () => {
      state.activeSession = 'another'
    },
    setIamDown: (isDown: boolean) => {
      state.isIamDown = isDown
    },
    stop: () => server.stop(true),
  }
}

export type FakeStrategyView = ReturnType<typeof startFakeStrategyView>
