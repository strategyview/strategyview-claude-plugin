const isBrowserMissing = process.env.FAKE_BROWSER === 'missing'

Object.defineProperty(Bun, 'spawn', {
  value: (command: string[]) => {
    if (isBrowserMissing) throw new Error('not found')
    void fetch(command.at(-1) ?? '')
    return { exited: Promise.resolve(0) }
  },
})
