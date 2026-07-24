import { execFile } from 'child_process'
import { existsSync } from 'fs'
import { delimiter, join } from 'path'
import type {
  GitCloneResult,
  GitCommit,
  GitCommitDetail,
  GitDiffFile,
  GitGraphCommit,
  GitRemote,
  GitResetMode,
  GitResult,
  GitStatus,
  GitFile
} from '@shared/models'

const LOCAL_TIMEOUT = 30_000
const NETWORK_TIMEOUT = 120_000

/**
 * Resolve an absolute path to the git binary. Packaged apps launched from Finder/Dock get a
 * minimal PATH that may miss Homebrew/Xcode git, so probe common locations before falling back
 * to bare "git" (which relies on PATH). Memoized.
 */
let _gitPath: string | null = null
function gitPath(): string {
  if (_gitPath) return _gitPath
  const candidates =
    process.platform === 'win32'
      ? [
          `${process.env.ProgramFiles ?? 'C:\\Program Files'}\\Git\\cmd\\git.exe`,
          `${process.env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)'}\\Git\\cmd\\git.exe`
        ]
      : ['/opt/homebrew/bin/git', '/usr/local/bin/git', '/usr/bin/git', '/bin/git']
  _gitPath = candidates.find((c) => existsSync(c)) ?? 'git'
  return _gitPath
}

/**
 * Environment for git: a PATH augmented with common bin dirs (for GUI launches) and settings that
 * make authentication NON-INTERACTIVE — so a missing credential fails fast with a clear error
 * instead of hanging on a prompt that has nowhere to show.
 */
let _gitEnv: NodeJS.ProcessEnv | null = null
function gitEnv(): NodeJS.ProcessEnv {
  if (_gitEnv) return _gitEnv
  const extra =
    process.platform === 'win32' ? [] : ['/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin']
  const path = [process.env.PATH ?? '', ...extra].filter(Boolean).join(delimiter)
  _gitEnv = {
    ...process.env,
    PATH: path,
    // Don't prompt on a (nonexistent) terminal for HTTPS credentials.
    GIT_TERMINAL_PROMPT: '0',
    // Git Credential Manager: never pop interactive UI.
    GCM_INTERACTIVE: 'never',
    // For SSH remotes: no passphrase/password prompts (agent keys still work), bounded connect
    // time, and auto-accept new host keys (still errors on CHANGED keys). Respect a user's own
    // GIT_SSH_COMMAND if they've set one.
    GIT_SSH_COMMAND:
      process.env.GIT_SSH_COMMAND ??
      'ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new'
  }
  return _gitEnv
}

/** Run a git command in `cwd`. Never throws — resolves with exit code and captured output. */
function run(
  cwd: string,
  args: string[],
  timeout = LOCAL_TIMEOUT
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(
      gitPath(),
      args,
      { cwd, maxBuffer: 10 * 1024 * 1024, timeout, env: gitEnv(), windowsHide: true },
      (err, stdout, stderr) => {
        const e = err as (Error & { code?: number; killed?: boolean; signal?: string }) | null
        if (e && (e.killed || e.signal)) {
          resolve({
            code: 124,
            stdout: stdout ?? '',
            stderr:
              (stderr || '') +
              `\ngit timed out after ${Math.round(timeout / 1000)}s — this usually means it was waiting for credentials or the network stalled.`
          })
          return
        }
        const code = e && typeof e.code === 'number' ? e.code : e ? 1 : 0
        resolve({ code, stdout: stdout ?? '', stderr: stderr ?? '' })
      }
    )
  })
}

/** Clone `url` into a new folder under `parentDir` (named from the repo). Uses system git creds. */
export async function clone(url: string, parentDir: string): Promise<GitCloneResult> {
  const name = (url.trim().replace(/\.git$/, '').split(/[/:]/).pop() || 'repo').trim()
  if (!name) return { ok: false, message: 'Could not derive a folder name from the URL', path: null }
  const target = join(parentDir, name)
  if (existsSync(target)) return { ok: false, message: `Destination already exists: ${target}`, path: null }
  const r = await run(parentDir, ['clone', url, target], NETWORK_TIMEOUT)
  return { ok: r.code === 0, message: (r.stderr || r.stdout).trim(), path: r.code === 0 ? target : null }
}

export async function isGitRepo(path: string): Promise<boolean> {
  const { code, stdout } = await run(path, ['rev-parse', '--is-inside-work-tree'])
  return code === 0 && stdout.trim() === 'true'
}

function parseFileLine(line: string): GitFile {
  const x = line[0]
  const y = line[1]
  let path = line.slice(3)
  // Renames/copies: "orig -> new" — keep the new path.
  const arrow = path.indexOf(' -> ')
  if (arrow !== -1) path = path.slice(arrow + 4)
  const untracked = x === '?' && y === '?'
  return {
    path,
    index: x,
    workTree: y,
    staged: !untracked && x !== ' ',
    unstaged: untracked || y !== ' ',
    untracked
  }
}

async function remotes(path: string): Promise<GitRemote[]> {
  const { stdout } = await run(path, ['remote', '-v'])
  const seen = new Map<string, string>()
  for (const line of stdout.split('\n')) {
    // "origin\tgit@host:repo.git (fetch)"
    const m = line.match(/^(\S+)\s+(\S+)\s+\((fetch|push)\)/)
    if (m && m[3] === 'fetch') seen.set(m[1], m[2])
  }
  return [...seen.entries()].map(([name, url]) => ({ name, url }))
}

async function localBranches(path: string): Promise<string[]> {
  const { code, stdout } = await run(path, ['for-each-ref', '--format=%(refname:short)', 'refs/heads'])
  if (code !== 0) return []
  return stdout.split('\n').filter((l) => l.length > 0)
}

async function remoteBranchList(path: string): Promise<string[]> {
  const { code, stdout } = await run(path, ['for-each-ref', '--format=%(refname:short)', 'refs/remotes'])
  if (code !== 0) return []
  // Keep only "<remote>/<branch>" entries; drop the symbolic HEAD (short form is the bare remote name).
  return stdout.split('\n').filter((l) => l.includes('/') && !l.endsWith('/HEAD'))
}

export async function status(path: string): Promise<GitStatus> {
  const { stdout } = await run(path, ['status', '--porcelain=v1', '--branch'])
  const lines = stdout.split('\n').filter((l) => l.length > 0)
  let branch = ''
  let upstream: string | null = null
  let ahead = 0
  let behind = 0
  const files: GitFile[] = []

  for (const line of lines) {
    if (line.startsWith('## ')) {
      const info = line.slice(3)
      const bracket = info.indexOf(' [')
      let names = (bracket === -1 ? info : info.slice(0, bracket)).trim()
      // Fresh repo before the first commit: "## No commits yet on master".
      const noCommits = 'No commits yet on '
      if (names.startsWith(noCommits)) names = names.slice(noCommits.length)
      const [b, up] = names.split('...')
      branch = b === 'HEAD (no branch)' ? 'detached' : b
      upstream = up ?? null
      const aheadM = info.match(/ahead (\d+)/)
      const behindM = info.match(/behind (\d+)/)
      if (aheadM) ahead = Number(aheadM[1])
      if (behindM) behind = Number(behindM[1])
    } else {
      files.push(parseFileLine(line))
    }
  }
  const [rem, branches, remoteBranches] = await Promise.all([
    remotes(path),
    localBranches(path),
    remoteBranchList(path)
  ])
  return { branch, upstream, ahead, behind, files, remotes: rem, branches, remoteBranches }
}

export async function log(path: string, limit = 30): Promise<GitCommit[]> {
  const sep = '\x1f'
  const { code, stdout } = await run(path, [
    'log',
    `-n`,
    String(limit),
    `--pretty=format:%H${sep}%h${sep}%an${sep}%ad${sep}%s`,
    '--date=short'
  ])
  if (code !== 0) return []
  return stdout
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => {
      const [hash, shortHash, author, date, subject] = l.split(sep)
      return { hash, shortHash, author, date, subject }
    })
}

/** Topologically-ordered log across all branches, with parents and ref decorations, for the graph. */
export async function graph(path: string, limit = 200): Promise<GitGraphCommit[]> {
  const sep = '\x1f'
  const { code, stdout } = await run(path, [
    'log',
    '--all',
    '--topo-order',
    '-n',
    String(limit),
    `--pretty=format:%H${sep}%h${sep}%P${sep}%an${sep}%ad${sep}%D${sep}%s`,
    '--date=short'
  ])
  if (code !== 0) return []
  return stdout
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l) => {
      const [hash, shortHash, parents, author, date, refs, subject] = l.split(sep)
      return {
        hash,
        shortHash,
        parents: parents ? parents.split(' ').filter(Boolean) : [],
        author,
        date,
        subject,
        refs: refs ? refs.split(', ').filter(Boolean) : []
      }
    })
}

/** Metadata + changed-file stats for a single commit. */
export async function commitDetail(path: string, hash: string): Promise<GitCommitDetail | null> {
  const sep = '\x1f'
  const rec = '\x1e'
  const { code, stdout } = await run(path, [
    'show',
    hash,
    '--numstat',
    `--format=%H${sep}%h${sep}%an${sep}%ae${sep}%ad${sep}%P${sep}%s${sep}%b${rec}`,
    '--date=iso'
  ])
  if (code !== 0) return null
  const recIdx = stdout.indexOf(rec)
  if (recIdx === -1) return null
  const header = stdout.slice(0, recIdx)
  const rest = stdout.slice(recIdx + 1)
  const [h, shortHash, author, email, date, parents, subject, body] = header.split(sep)
  const files: GitDiffFile[] = rest
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((l) => {
      const [add, del, ...pathParts] = l.split('\t')
      return {
        path: pathParts.join('\t'),
        additions: add === '-' ? 0 : Number(add),
        deletions: del === '-' ? 0 : Number(del)
      }
    })
  return {
    hash: h,
    shortHash,
    author,
    email,
    date,
    subject,
    body: (body ?? '').trim(),
    parents: parents ? parents.split(' ').filter(Boolean) : [],
    files
  }
}

/** Patch text for one file within a commit (no commit header). */
export async function fileDiff(path: string, hash: string, file: string): Promise<string> {
  const { stdout } = await run(path, ['show', hash, '--format=', '--', file])
  return stdout
}

/** Working-tree diff for one file: staged (--cached), unstaged, or an untracked file's contents. */
export async function workingDiff(
  path: string,
  file: string,
  staged: boolean,
  untracked: boolean
): Promise<string> {
  if (untracked) {
    // --no-index against /dev/null shows the whole new file as additions (exits 1 by design).
    const { stdout } = await run(path, ['diff', '--no-index', '--', '/dev/null', file])
    return stdout
  }
  const args = staged ? ['diff', '--cached', '--', file] : ['diff', '--', file]
  const { stdout } = await run(path, args)
  return stdout
}

export async function resetTo(path: string, hash: string, mode: GitResetMode): Promise<GitResult> {
  return toResult(await run(path, ['reset', `--${mode}`, hash]))
}

/** Discard a working-tree file: restore tracked files; delete untracked ones. */
export async function discardFile(path: string, file: string, untracked: boolean): Promise<GitResult> {
  const args = untracked ? ['clean', '-f', '--', file] : ['restore', '--', file]
  return toResult(await run(path, args))
}

export async function stashPush(path: string, message: string): Promise<GitResult> {
  const args = ['stash', 'push', '--include-untracked']
  if (message.trim()) args.push('-m', message.trim())
  return toResult(await run(path, args))
}

export async function stashList(path: string): Promise<{ index: number; message: string }[]> {
  const { code, stdout } = await run(path, ['stash', 'list', '--pretty=format:%gd%x1f%s'])
  if (code !== 0) return []
  return stdout
    .split('\n')
    .filter((l) => l.length > 0)
    .map((l, i) => {
      const [ref, message] = l.split('\x1f')
      // ref looks like "stash@{2}" — parse the index, fall back to line position.
      const m = ref.match(/stash@\{(\d+)\}/)
      return { index: m ? Number(m[1]) : i, message: message ?? ref }
    })
}

export async function stashApply(path: string, index: number, pop: boolean): Promise<GitResult> {
  return toResult(await run(path, ['stash', pop ? 'pop' : 'apply', `stash@{${index}}`]))
}

export async function stashDrop(path: string, index: number): Promise<GitResult> {
  return toResult(await run(path, ['stash', 'drop', `stash@{${index}}`]))
}

function toResult(r: { code: number; stdout: string; stderr: string }): GitResult {
  const message = (r.stderr || r.stdout).trim()
  return { ok: r.code === 0, message }
}

export async function stage(path: string, files: string[]): Promise<GitResult> {
  const args = files.length ? ['add', '--', ...files] : ['add', '-A']
  return toResult(await run(path, args))
}

export async function unstage(path: string, files: string[]): Promise<GitResult> {
  const args = files.length ? ['restore', '--staged', '--', ...files] : ['reset', '-q', 'HEAD']
  return toResult(await run(path, args))
}

export async function commit(path: string, message: string): Promise<GitResult> {
  return toResult(await run(path, ['commit', '-m', message]))
}

export async function checkout(path: string, branch: string): Promise<GitResult> {
  return toResult(await run(path, ['checkout', branch]))
}

export async function createBranch(path: string, name: string): Promise<GitResult> {
  return toResult(await run(path, ['checkout', '-b', name]))
}

/** Check out a remote-tracking branch (e.g. "origin/feature"), creating a local tracking branch. */
export async function checkoutRemote(path: string, remoteRef: string): Promise<GitResult> {
  return toResult(await run(path, ['checkout', '--track', remoteRef], NETWORK_TIMEOUT))
}

export async function deleteBranch(path: string, name: string): Promise<GitResult> {
  return toResult(await run(path, ['branch', '-d', name]))
}

export async function fetch(path: string): Promise<GitResult> {
  return toResult(await run(path, ['fetch', '--all', '--prune'], NETWORK_TIMEOUT))
}

export async function pull(path: string): Promise<GitResult> {
  return toResult(await run(path, ['pull', '--ff-only'], NETWORK_TIMEOUT))
}

export async function push(path: string): Promise<GitResult> {
  return toResult(await run(path, ['push'], NETWORK_TIMEOUT))
}

/** Push a branch that has no upstream yet and set it to track the remote (-u). */
export async function publishBranch(path: string, remote: string, branch: string): Promise<GitResult> {
  return toResult(await run(path, ['push', '-u', remote, branch], NETWORK_TIMEOUT))
}
