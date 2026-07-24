import { useEffect, useState } from 'react'
import type { UpdateStatus } from '@shared/models'

const btn = 'rounded bg-indigo-600 px-3 py-1 text-xs font-medium text-white hover:bg-indigo-500'

/**
 * Bottom-right toast for in-app updates. Prompts to download when a version is available,
 * shows progress, then offers restart-to-install. Dismissable; errors are ignored (logged in main).
 */
export function UpdateBanner(): JSX.Element | null {
  const [status, setStatus] = useState<UpdateStatus>({ state: 'none' })
  const [dismissed, setDismissed] = useState(false)

  useEffect(
    () =>
      window.api.updates.onStatus((s) => {
        setDismissed(false)
        setStatus(s)
      }),
    []
  )

  if (dismissed) return null
  if (status.state === 'none' || status.state === 'error') return null

  return (
    <div className="fixed bottom-4 right-4 z-50 flex items-center gap-3 rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm shadow-lg dark:border-neutral-700 dark:bg-neutral-800">
      {status.state === 'available' && (
        <>
          <span className="text-neutral-700 dark:text-neutral-200">Version {status.version} is available</span>
          <button onClick={() => window.api.updates.download()} className={btn}>
            Download
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
          >
            Later
          </button>
        </>
      )}
      {status.state === 'downloading' && (
        <span className="text-neutral-600 dark:text-neutral-300">Downloading update… {status.percent}%</span>
      )}
      {status.state === 'ready' && (
        <>
          <span className="text-neutral-700 dark:text-neutral-200">Update {status.version} ready</span>
          <button onClick={() => window.api.updates.install()} className={btn}>
            Restart &amp; install
          </button>
          <button
            onClick={() => setDismissed(true)}
            className="text-xs text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-200"
          >
            Later
          </button>
        </>
      )}
    </div>
  )
}
