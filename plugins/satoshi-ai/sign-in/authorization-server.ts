import {
  discoverAuthorizationServerMetadata,
  exchangeAuthorization,
  refreshAuthorization,
  startAuthorization,
} from '@modelcontextprotocol/sdk/client/auth.js'
import { OAuthError, ServerError } from '@modelcontextprotocol/sdk/server/auth/errors.js'
import type { AuthorizationServerMetadata, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js'
import { ConnectionEndedError } from './session.ts'
import type { SessionTokens } from './session.ts'

export const PRODUCTION_URL = 'https://app.strategyview.trade'

const RESOURCE = new URL(`${PRODUCTION_URL}/mcp`)
const CLIENT = {
  client_id: `${PRODUCTION_URL}/oauth/satoshi-ai.json`,
  token_endpoint_auth_method: 'none',
}
const REQUEST_TIMEOUT_MS = 20_000
const RENEWAL_MARGIN_MS = 120_000

const requestWithoutRedirects = (input: string | URL, init?: RequestInit): Promise<Response> =>
  fetch(input, { ...init, redirect: 'error', signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })

const moveToOrigin = (endpoint: string, origin: string): string => {
  const { pathname, search } = new URL(endpoint)
  return new URL(`${pathname}${search}`, origin).href
}

const calculateRenewAt = (lifetimeSeconds: number | undefined): number => {
  if (lifetimeSeconds === undefined) return Number.POSITIVE_INFINITY
  const lifetimeMs = lifetimeSeconds * 1_000
  return Date.now() + Math.max(lifetimeMs - RENEWAL_MARGIN_MS, lifetimeMs / 2)
}

const toSessionTokens = (tokens: OAuthTokens): SessionTokens => ({
  accessToken: tokens.access_token,
  refreshToken: tokens.refresh_token,
  renewAt: calculateRenewAt(tokens.expires_in),
  scope: tokens.scope ?? '',
})

const isFinalRefusal = (error: unknown): boolean =>
  error instanceof OAuthError && !(error instanceof ServerError)

export type AuthorizationServer = {
  readonly issuer: string
  readonly startAuthorization: (
    redirectUrl: string,
    state: string
  ) => Promise<{ authorizationUrl: URL; codeVerifier: string }>
  readonly exchangeCode: (
    code: string,
    codeVerifier: string,
    redirectUrl: string
  ) => Promise<SessionTokens>
  readonly renewTokens: (refreshToken: string) => Promise<SessionTokens>
}

const readMetadata = async (origin: string): Promise<AuthorizationServerMetadata> => {
  const metadata = await discoverAuthorizationServerMetadata(origin, {
    fetchFn: requestWithoutRedirects,
  }).catch(() => undefined)

  if (metadata === undefined) {
    throw new Error(`${new URL(origin).host} did not say how to sign in. Try again in a moment.`)
  }

  return {
    ...metadata,
    authorization_endpoint: moveToOrigin(metadata.authorization_endpoint, origin),
    token_endpoint: moveToOrigin(metadata.token_endpoint, origin),
  }
}

export const findAuthorizationServer = async (origin: string): Promise<AuthorizationServer> => {
  const metadata = await readMetadata(origin)
  const tokenRequest = {
    metadata,
    clientInformation: CLIENT,
    resource: RESOURCE,
    fetchFn: requestWithoutRedirects,
  }

  return {
    issuer: metadata.issuer,

    startAuthorization: (redirectUrl, state) =>
      startAuthorization(origin, {
        metadata,
        clientInformation: CLIENT,
        redirectUrl,
        state,
        resource: RESOURCE,
      }),

    exchangeCode: async (authorizationCode, codeVerifier, redirectUri) => {
      try {
        return toSessionTokens(
          await exchangeAuthorization(origin, {
            ...tokenRequest,
            authorizationCode,
            codeVerifier,
            redirectUri,
          })
        )
      } catch (error) {
        throw new Error(
          isFinalRefusal(error)
            ? 'StrategyView did not accept this sign-in. Run /satoshi-ai:connect again.'
            : 'StrategyView could not finish the sign-in. Run /satoshi-ai:connect again in a moment.'
        )
      }
    },

    renewTokens: async (refreshToken) => {
      try {
        return toSessionTokens(await refreshAuthorization(origin, { ...tokenRequest, refreshToken }))
      } catch (error) {
        throw isFinalRefusal(error)
          ? new ConnectionEndedError()
          : new Error('the connection could not be renewed')
      }
    },
  }
}
