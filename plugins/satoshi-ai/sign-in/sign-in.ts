import { randomBytes } from 'crypto'
import { findAuthorizationServer } from './authorization-server.ts'
import type { AuthorizationServer } from './authorization-server.ts'
import { listenForCallback } from './callback-listener.ts'
import { createAuthorizedFetch } from './session.ts'
import type { AuthorizedFetch } from './session.ts'

export const SIGN_IN_TIMEOUT_MS = 300_000

const CHART_SCOPE = 'mcp:chart'
const CONNECTED_PATH = '/authorize/connected'

export type SignedIn = {
  readonly fetch: AuthorizedFetch
  readonly isChartEditable: boolean
}

export type SignIn = {
  readonly address: string
  readonly finished: Promise<SignedIn>
}

const createCodeReader =
  ({ issuer }: AuthorizationServer, state: string) =>
  (params: URLSearchParams): string => {
    if (params.get('state') !== state || params.get('iss') !== issuer) {
      throw new Error('The answer did not belong to this sign-in, so it was refused.')
    }
    const code = params.get('code')
    if (params.has('error') || code === null || code.length === 0) {
      throw new Error('The sign-in was not approved.')
    }
    return code
  }

export const startSignIn = async (
  origin: string,
  cancellation: AbortSignal,
  timeoutMs = SIGN_IN_TIMEOUT_MS
): Promise<SignIn> => {
  const server = await findAuthorizationServer(origin)
  const state = randomBytes(32).toString('base64url')
  const listening = new AbortController()
  const timer = setTimeout(
    () => listening.abort(new Error('Nobody approved the sign-in in time.')),
    timeoutMs
  )
  const { redirectUrl, code } = listenForCallback(
    createCodeReader(server, state),
    new URL(CONNECTED_PATH, origin).href,
    AbortSignal.any([cancellation, listening.signal])
  )

  const finish = async (codeVerifier: string): Promise<SignedIn> => {
    const tokens = await server.exchangeCode(await code, codeVerifier, redirectUrl)
    return {
      fetch: createAuthorizedFetch(tokens, server.renewTokens),
      isChartEditable: tokens.scope.split(' ').includes(CHART_SCOPE),
    }
  }

  code.catch(() => undefined).finally(() => clearTimeout(timer))

  try {
    const { authorizationUrl, codeVerifier } = await server.startAuthorization(redirectUrl, state)
    return { address: authorizationUrl.href, finished: finish(codeVerifier) }
  } catch (error) {
    listening.abort(error)
    throw error
  }
}
