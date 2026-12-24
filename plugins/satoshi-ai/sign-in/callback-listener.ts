const LOOPBACK_HOST = '127.0.0.1'
const CALLBACK_PATH = '/callback'

const ANSWER_HEADERS = {
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  connection: 'close',
}

const page = (message: string, status: number): Response =>
  new Response(message, {
    status,
    headers: { ...ANSWER_HEADERS, 'content-type': 'text/plain; charset=utf-8' },
  })

const redirect = (address: string): Response =>
  new Response(null, { status: 302, headers: { ...ANSWER_HEADERS, location: address } })

export type CallbackListener = {
  readonly redirectUrl: string
  readonly code: Promise<string>
}

export const listenForCallback = (
  readCode: (params: URLSearchParams) => string,
  approvedAddress: string,
  signal: AbortSignal
): CallbackListener => {
  const { promise: code, resolve, reject } = Promise.withResolvers<string>()
  let isAnswered = false

  const server = Bun.serve({
    hostname: LOOPBACK_HOST,
    port: 0,
    development: false,
    fetch: (request) => {
      const { pathname, searchParams } = new URL(request.url)
      if (isAnswered || request.method !== 'GET' || pathname !== CALLBACK_PATH) {
        return page('Not found.', 404)
      }

      isAnswered = true
      signal.removeEventListener('abort', cancel)
      void server.stop()

      try {
        resolve(readCode(searchParams))
        return redirect(approvedAddress)
      } catch (error) {
        reject(error)
        return page('This sign-in was not accepted. Go back to Claude Code.', 400)
      }
    },
  })

  const cancel = (): void => {
    void server.stop(true)
    reject(signal.reason)
  }

  if (signal.aborted) {
    cancel()
  } else {
    signal.addEventListener('abort', cancel, { once: true })
  }

  return { redirectUrl: `http://${LOOPBACK_HOST}:${server.port}${CALLBACK_PATH}`, code }
}
