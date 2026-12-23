const LAUNCH_CHECK_MS = 3_000

const launchCommand = (address: string): string[] => {
  switch (process.platform) {
    case 'darwin':
      return ['open', address]
    case 'win32':
      return ['rundll32', 'url.dll,FileProtocolHandler', address]
    default:
      return ['xdg-open', address]
  }
}

export const openBrowser = async (address: string): Promise<boolean> => {
  try {
    const launcher = Bun.spawn(launchCommand(address), {
      stdin: 'ignore',
      stdout: 'ignore',
      stderr: 'ignore',
    })
    const exitCode = await Promise.race([launcher.exited, Bun.sleep(LAUNCH_CHECK_MS)])
    return exitCode === undefined || exitCode === 0
  } catch {
    return false
  }
}
