import { app, safeStorage } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import type { IntegrationConfig, IntegrationService } from '@shared/models'

interface StoredSettings {
  jira?: IntegrationConfig
  bitbucket?: IntegrationConfig
  github?: IntegrationConfig
}

function filePath(): string {
  return join(app.getPath('userData'), 'integrations.dat')
}

/**
 * Persisted integration settings (including tokens). The blob is encrypted with the OS keychain
 * via Electron safeStorage when available; otherwise it falls back to plaintext JSON (e.g. a Linux
 * box with no keyring) — callers should treat tokens as sensitive regardless.
 */
function read(): StoredSettings {
  const path = filePath()
  if (!existsSync(path)) return {}
  try {
    const buf = readFileSync(path)
    const json = safeStorage.isEncryptionAvailable()
      ? safeStorage.decryptString(buf)
      : buf.toString('utf-8')
    return JSON.parse(json) as StoredSettings
  } catch {
    return {}
  }
}

function write(settings: StoredSettings): void {
  const json = JSON.stringify(settings)
  const data = safeStorage.isEncryptionAvailable()
    ? safeStorage.encryptString(json)
    : Buffer.from(json, 'utf-8')
  writeFileSync(filePath(), data, { mode: 0o600 })
}

export function getConfig(service: IntegrationService): IntegrationConfig | undefined {
  return read()[service]
}

/**
 * Save a service config. If `token` is empty but a token already exists, the existing token is
 * kept — so users can edit the URL/username without re-entering the secret.
 */
export function setConfig(service: IntegrationService, config: IntegrationConfig): void {
  const settings = read()
  const existing = settings[service]
  const token = config.token || existing?.token || ''
  settings[service] = { ...config, token }
  write(settings)
}

export function clearConfig(service: IntegrationService): void {
  const settings = read()
  delete settings[service]
  write(settings)
}

export function encryptionAvailable(): boolean {
  return safeStorage.isEncryptionAvailable()
}
