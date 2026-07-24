import { shell } from 'electron'
import { execFile, spawn } from 'child_process'
import { existsSync } from 'fs'
import type { GitResult } from '@shared/models'

/** Resolve the VS Code CLI (`code`) across common install locations. Memoized. */
let _codePath: string | null | undefined
function codePath(): string | null {
  if (_codePath !== undefined) return _codePath
  const candidates =
    process.platform === 'win32'
      ? [
          `${process.env.LOCALAPPDATA ?? ''}\\Programs\\Microsoft VS Code\\bin\\code.cmd`,
          `${process.env.ProgramFiles ?? 'C:\\Program Files'}\\Microsoft VS Code\\bin\\code.cmd`
        ]
      : [
          '/opt/homebrew/bin/code',
          '/usr/local/bin/code',
          '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code'
        ]
  _codePath = candidates.find((c) => existsSync(c)) ?? null
  return _codePath
}

/** Open a folder in VS Code. Falls back to the vscode:// URI handler if the CLI isn't found. */
export async function openInEditor(path: string): Promise<GitResult> {
  const bin = codePath()
  if (bin) {
    return new Promise((resolve) => {
      execFile(bin, [path], (err) => resolve({ ok: !err, message: err ? err.message : '' }))
    })
  }
  const err = await shell.openExternal(`vscode://file/${path}`).then(
    () => '',
    (e) => (e instanceof Error ? e.message : String(e))
  )
  return err
    ? { ok: false, message: `VS Code not found (install the 'code' command) — ${err}` }
    : { ok: true, message: '' }
}

/** Reveal the folder in the OS file manager. */
export async function revealFolder(path: string): Promise<GitResult> {
  const err = await shell.openPath(path)
  return { ok: !err, message: err }
}

/** Open a terminal at the folder. */
export async function openTerminal(path: string): Promise<GitResult> {
  try {
    if (process.platform === 'darwin') {
      spawn('open', ['-a', 'Terminal', path], { detached: true }).unref()
    } else if (process.platform === 'win32') {
      spawn('cmd', ['/c', 'start', 'cmd'], { cwd: path, detached: true }).unref()
    } else {
      spawn('x-terminal-emulator', [], { cwd: path, detached: true }).unref()
    }
    return { ok: true, message: '' }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
}
