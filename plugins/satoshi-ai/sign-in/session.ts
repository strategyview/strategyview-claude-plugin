export type SessionTokens = {
  readonly accessToken: string
  readonly refreshToken: string | undefined
  readonly renewAt: number
  readonly scope: string
}

export type AuthorizedFetch = (input: string | URL, init?: RequestInit) => Promise<Response>

export class ConnectionEndedError extends Error {
  constructor() {
    super('the connection to StrategyView ended')
  }
}

export const createAuthorizedFetch = (
  firstTokens: SessionTokens,
  renewTokens: (refreshToken: string) => Promise<SessionTokens>
): AuthorizedFetch => {
  let tokens = firstTokens
  let renewal: Promise<void> | undefined

  const renew = async (): Promise<void> => {
    if (tokens.refreshToken === undefined) throw new ConnectionEndedError()
    tokens = await renewTokens(tokens.refreshToken)
  }

  const renewOnce = (): Promise<void> => {
    renewal ??= renew().finally(() => {
      renewal = undefined
    })
    return renewal
  }

  const send = (input: string | URL, init: RequestInit | undefined): Promise<Response> => {
    const headers = new Headers(init?.headers)
    headers.set('authorization', `Bearer ${tokens.accessToken}`)
    return fetch(input, { ...init, headers, redirect: 'error' })
  }

  return async (input, init) => {
    if (Date.now() >= tokens.renewAt) await renewOnce()

    const refusedToken = tokens.accessToken
    const response = await send(input, init)
    if (response.status !== 401) return response

    await response.body?.cancel()
    if (tokens.accessToken === refusedToken) await renewOnce()

    const secondResponse = await send(input, init)
    if (secondResponse.status !== 401) return secondResponse

    await secondResponse.body?.cancel()
    throw new ConnectionEndedError()
  }
}
