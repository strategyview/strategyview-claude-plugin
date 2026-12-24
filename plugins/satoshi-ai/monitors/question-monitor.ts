#!/usr/bin/env bun

import { connect } from 'net'
import { findNoticeAddress } from '../panel-notices.ts'

const RETRY_MS = 500
const GIVE_UP_MS = 120_000

const listen = (address: string, silentSince: number): void => {
  const server = connect(address)
  let isConnected = false

  server.on('connect', () => {
    isConnected = true
  })
  server.on('data', (notices) => process.stdout.write(notices))
  server.on('error', () => server.destroy())
  server.on('close', () => {
    const lastConnectedAt = isConnected ? Date.now() : silentSince
    if (Date.now() - lastConnectedAt > GIVE_UP_MS) process.exit(1)
    setTimeout(listen, RETRY_MS, address, lastConnectedAt)
  })
}

const address = findNoticeAddress()
if (address !== undefined) listen(address, Date.now())
