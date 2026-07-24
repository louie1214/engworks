import type { GitRemote } from '@shared/models'

/**
 * Parse a git remote URL into { namespace, slug } using the last two path segments.
 * Handles Cloud/Server SSH (incl. scp-style and ports) and HTTPS (incl. Server's /scm/ prefix).
 * Returns null if it can't find two segments.
 */
export function parseGitRemote(url: string): { namespace: string; slug: string } | null {
  const s = url.trim().replace(/\.git$/, '')
  const scp = s.match(/^[^/@]+@[^/:]+:(.+)$/)
  let path: string
  if (scp && !s.includes('://')) {
    path = scp[1]
  } else {
    path = s.replace(/^[a-z]+:\/\//i, '').replace(/^[^/]+/, '') // strip scheme + host[:port]
  }
  const segs = path.split('/').filter(Boolean)
  if (segs.length < 2) return null
  return { namespace: segs[segs.length - 2], slug: segs[segs.length - 1] }
}

/** Choose the best remote to detect from: prefer "origin", else the first. */
export function pickRemote(remotes: GitRemote[]): GitRemote | null {
  return remotes.find((r) => r.name === 'origin') ?? remotes[0] ?? null
}
