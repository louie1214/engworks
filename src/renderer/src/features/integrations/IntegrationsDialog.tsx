import { useState } from 'react'
import type {
  ConnectionResult,
  IntegrationPublicConfig,
  IntegrationService,
  IntegrationType
} from '@shared/models'
import { Modal } from '../../components/Modal'
import { useStore } from '../../store'

export function IntegrationsDialog({ onClose }: { onClose: () => void }): JSX.Element {
  const { integrations, loadIntegrations } = useStore()

  return (
    <Modal title="Integrations" onClose={onClose}>
      <p className="mb-4 text-xs text-neutral-400">
        Tokens are stored encrypted with your OS keychain and never leave this machine.
      </p>
      <ServiceForm
        service="jira"
        label="Jira"
        current={integrations.jira}
        onSaved={loadIntegrations}
      />
      <div className="my-4 border-t border-neutral-200 dark:border-neutral-700" />
      <ServiceForm
        service="bitbucket"
        label="Bitbucket"
        current={integrations.bitbucket}
        onSaved={loadIntegrations}
      />
      <div className="my-4 border-t border-neutral-200 dark:border-neutral-700" />
      <ServiceForm
        service="github"
        label="GitHub"
        current={integrations.github}
        onSaved={loadIntegrations}
      />
      <div className="mt-5 flex justify-end">
        <button onClick={onClose} className="rounded bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">
          Done
        </button>
      </div>
    </Modal>
  )
}

function ServiceForm({
  service,
  label,
  current,
  onSaved
}: {
  service: IntegrationService
  label: string
  current: IntegrationPublicConfig | null
  onSaved: () => void
}): JSX.Element {
  const [type, setType] = useState<IntegrationType>(current?.type ?? (service === 'github' ? 'cloud' : 'server'))
  const [baseUrl, setBaseUrl] = useState(current?.baseUrl ?? '')
  const [username, setUsername] = useState(current?.username ?? '')
  const [token, setToken] = useState('')
  const [insecureTLS, setInsecureTLS] = useState(current?.insecureTLS ?? false)
  const [result, setResult] = useState<ConnectionResult | null>(null)
  const [busy, setBusy] = useState(false)

  const isGithub = service === 'github'
  // Cloud has a fixed API host (bitbucket.org / api.github.com); Jira always needs a base URL.
  const needsBaseUrl = type === 'server' || service === 'jira'
  // Only Bitbucket/Jira Cloud use Basic auth (email + token); GitHub always uses a PAT (Bearer).
  const needsUsername = type === 'cloud' && !isGithub

  async function save(): Promise<void> {
    setBusy(true)
    await window.api.integrations.saveConfig(service, { type, baseUrl, username, token, insecureTLS })
    setToken('')
    await onSaved()
    setResult({ ok: true, message: 'Saved' })
    setBusy(false)
  }

  async function test(): Promise<void> {
    setBusy(true)
    // Save first so the test uses the latest values.
    await window.api.integrations.saveConfig(service, { type, baseUrl, username, token, insecureTLS })
    setToken('')
    await onSaved()
    setResult(await window.api.integrations.test(service))
    setBusy(false)
  }

  async function clear(): Promise<void> {
    setBusy(true)
    await window.api.integrations.clearConfig(service)
    setBaseUrl('')
    setUsername('')
    setToken('')
    setResult(null)
    await onSaved()
    setBusy(false)
  }

  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <h3 className="text-sm font-semibold">{label}</h3>
        {current?.configured && (
          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-xs text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-200">
            configured
          </span>
        )}
      </div>

      <div className="space-y-2">
        <div className="flex gap-2">
          <select
            value={type}
            onChange={(e) => setType(e.target.value as IntegrationType)}
            className="rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm dark:border-neutral-600"
          >
            {isGithub ? (
              <>
                <option value="cloud">github.com / Enterprise Cloud (PAT)</option>
                <option value="server">Enterprise Server (PAT)</option>
              </>
            ) : (
              <>
                <option value="server">Server / Data Center (PAT)</option>
                <option value="cloud">Cloud (email + API token)</option>
              </>
            )}
          </select>
          {needsBaseUrl && (
            <input
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              placeholder={
                service === 'jira'
                  ? 'https://jira.company.com'
                  : isGithub
                    ? 'https://github.company.com'
                    : 'https://bitbucket.company.com'
              }
              className="flex-1 rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
            />
          )}
        </div>

        {needsUsername && (
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="email (for Cloud Basic auth)"
            className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
          />
        )}

        <input
          type="password"
          value={token}
          onChange={(e) => setToken(e.target.value)}
          placeholder={current?.configured ? 'token (leave blank to keep existing)' : !isGithub && type === 'cloud' ? 'API token' : 'personal access token'}
          className="w-full rounded border border-neutral-300 bg-transparent px-2 py-1 text-sm outline-none focus:border-indigo-500 dark:border-neutral-600"
        />

        {/* Shown for all services/types: corporate TLS-inspecting proxies inject an internal CA
            into the chain even for cloud hosts (github.com, bitbucket.org, *.atlassian.net). */}
        <label className="flex items-center gap-2 text-xs text-neutral-500">
          <input type="checkbox" checked={insecureTLS} onChange={(e) => setInsecureTLS(e.target.checked)} />
          Allow self-signed / internal-CA TLS (corporate proxy)
        </label>

        <div className="flex items-center gap-2">
          <button onClick={test} disabled={busy} className="rounded border border-neutral-300 px-3 py-1 text-sm hover:bg-neutral-100 disabled:opacity-40 dark:border-neutral-600 dark:hover:bg-neutral-800">
            Test
          </button>
          <button onClick={save} disabled={busy} className="rounded bg-indigo-600 px-3 py-1 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-40">
            Save
          </button>
          {current?.configured && (
            <button onClick={clear} disabled={busy} className="rounded px-3 py-1 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950">
              Clear
            </button>
          )}
          {result && (
            <span className={`truncate text-xs ${result.ok ? 'text-emerald-600' : 'text-red-500'}`} title={result.message}>
              {result.ok ? '✓ ' : '✕ '}
              {result.message}
            </span>
          )}
        </div>
      </div>
    </div>
  )
}
