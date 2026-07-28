import { request as httpsRequest } from 'https'
import { request as httpRequest } from 'http'
import { URL } from 'url'
import type {
  BitbucketCreatePrInput,
  BitbucketPr,
  BitbucketPrDetail,
  ConnectionResult,
  IntegrationConfig,
  IntegrationsPublic,
  IntegrationService,
  JiraComment,
  JiraCreateResult,
  JiraIssue,
  JiraIssueDetail,
  JiraIssueType,
  JiraTransition
} from '@shared/models'
import { getConfig, setConfig, clearConfig } from './secureSettings'

const BITBUCKET_CLOUD_API = 'https://api.bitbucket.org/2.0'
const BITBUCKET_CLOUD_WEB = 'https://bitbucket.org'

function authHeader(cfg: IntegrationConfig): string {
  if (cfg.type === 'cloud') {
    return 'Basic ' + Buffer.from(`${cfg.username}:${cfg.token}`).toString('base64')
  }
  return `Bearer ${cfg.token}`
}

interface HttpResult {
  status: number
  body: string
}

/** Minimal JSON request. Uses node http/https so we can allow self-signed TLS for self-hosted servers. */
function httpSend(
  method: string,
  url: string,
  headers: Record<string, string>,
  insecure: boolean,
  jsonBody?: unknown
): Promise<HttpResult> {
  return new Promise((resolve, reject) => {
    let parsed: URL
    try {
      parsed = new URL(url)
    } catch (e) {
      reject(e)
      return
    }
    const isHttps = parsed.protocol === 'https:'
    const payload = jsonBody === undefined ? undefined : JSON.stringify(jsonBody)
    const req = (isHttps ? httpsRequest : httpRequest)(
      url,
      {
        method,
        headers: {
          Accept: 'application/json',
          ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}),
          ...headers
        },
        ...(isHttps && insecure ? { rejectUnauthorized: false } : {}),
        timeout: 20_000
      },
      (res) => {
        let body = ''
        res.on('data', (c) => (body += c))
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }))
      }
    )
    req.on('timeout', () => req.destroy(new Error('Request timed out')))
    req.on('error', reject)
    if (payload !== undefined) req.write(payload)
    req.end()
  })
}

function httpGet(url: string, headers: Record<string, string>, insecure: boolean): Promise<HttpResult> {
  return httpSend('GET', url, headers, insecure)
}

function ok2xx(status: number): boolean {
  return status >= 200 && status < 300
}

function requireConfig(service: IntegrationService): IntegrationConfig {
  const cfg = getConfig(service)
  if (!cfg || !cfg.token) throw new Error(`${service} is not configured`)
  return cfg
}

// ---- Public config (no tokens) ----

export function publicConfig(): IntegrationsPublic {
  const toPublic = (service: IntegrationService): IntegrationsPublic['jira'] => {
    const c = getConfig(service)
    if (!c) return null
    return {
      configured: !!c.token,
      type: c.type,
      baseUrl: c.baseUrl,
      username: c.username,
      insecureTLS: c.insecureTLS
    }
  }
  return { jira: toPublic('jira'), bitbucket: toPublic('bitbucket'), github: toPublic('github') }
}

export function saveConfig(service: IntegrationService, config: IntegrationConfig): void {
  setConfig(service, config)
}

export function removeConfig(service: IntegrationService): void {
  clearConfig(service)
}

// ---- Connection test ----

export async function testConnection(service: IntegrationService): Promise<ConnectionResult> {
  try {
    const cfg = requireConfig(service)
    let url: string
    let headers: Record<string, string>
    if (service === 'github') {
      url = `${githubApiBase(cfg)}/user`
      headers = githubHeaders(cfg)
    } else if (service === 'jira') {
      url = `${cfg.baseUrl.replace(/\/$/, '')}/rest/api/2/myself`
      headers = { Authorization: authHeader(cfg) }
    } else if (cfg.type === 'cloud') {
      url = `${BITBUCKET_CLOUD_API}/user`
      headers = { Authorization: authHeader(cfg) }
    } else {
      url = `${cfg.baseUrl.replace(/\/$/, '')}/rest/api/1.0/users?limit=1`
      headers = { Authorization: authHeader(cfg) }
    }
    const res = await httpGet(url, headers, cfg.insecureTLS)
    if (res.status >= 200 && res.status < 300) return { ok: true, message: 'Connection OK' }
    return { ok: false, message: `HTTP ${res.status}: ${res.body.slice(0, 200)}` }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) }
  }
}

// ---- Jira ----

export async function jiraMyIssues(projectKey?: string | null): Promise<JiraIssue[]> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  let jql = 'assignee = currentUser() AND resolution = Unresolved'
  if (projectKey) jql += ` AND project = ${JSON.stringify(projectKey)}`
  jql += ' ORDER BY updated DESC'
  const url =
    `${base}/rest/api/2/search?maxResults=50&fields=summary,status,issuetype,priority&jql=` +
    encodeURIComponent(jql)
  const res = await httpGet(url, { Authorization: authHeader(cfg) }, cfg.insecureTLS)
  if (res.status < 200 || res.status >= 300) throw new Error(`Jira HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const data = JSON.parse(res.body) as {
    issues?: {
      key: string
      fields: {
        summary: string
        status?: { name: string }
        issuetype?: { name: string }
        priority?: { name: string }
      }
    }[]
  }
  return (data.issues ?? []).map((i) => ({
    key: i.key,
    summary: i.fields.summary,
    status: i.fields.status?.name ?? '',
    type: i.fields.issuetype?.name ?? '',
    priority: i.fields.priority?.name ?? '',
    url: `${base}/browse/${i.key}`
  }))
}

export async function jiraIssueDetail(key: string): Promise<JiraIssueDetail> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/2/issue/${encodeURIComponent(key)}?fields=summary,status,issuetype,priority,assignee,reporter,description`
  const res = await httpGet(url, { Authorization: authHeader(cfg) }, cfg.insecureTLS)
  if (res.status < 200 || res.status >= 300) throw new Error(`Jira HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const d = JSON.parse(res.body) as {
    key: string
    fields: {
      summary: string
      status?: { name: string }
      issuetype?: { name: string }
      priority?: { name: string }
      assignee?: { displayName: string }
      reporter?: { displayName: string }
      description?: string | null
    }
  }
  return {
    key: d.key,
    summary: d.fields.summary,
    status: d.fields.status?.name ?? '',
    type: d.fields.issuetype?.name ?? '',
    priority: d.fields.priority?.name ?? '',
    assignee: d.fields.assignee?.displayName ?? 'Unassigned',
    reporter: d.fields.reporter?.displayName ?? '',
    description: typeof d.fields.description === 'string' ? d.fields.description : '',
    url: `${base}/browse/${d.key}`
  }
}

export async function jiraTransitions(key: string): Promise<JiraTransition[]> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/2/issue/${encodeURIComponent(key)}/transitions`
  const res = await httpGet(url, { Authorization: authHeader(cfg) }, cfg.insecureTLS)
  if (!ok2xx(res.status)) throw new Error(`Jira HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const d = JSON.parse(res.body) as { transitions?: { id: string; name: string }[] }
  return (d.transitions ?? []).map((t) => ({ id: t.id, name: t.name }))
}

export async function jiraTransition(key: string, transitionId: string): Promise<ConnectionResult> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/2/issue/${encodeURIComponent(key)}/transitions`
  const res = await httpSend('POST', url, { Authorization: authHeader(cfg) }, cfg.insecureTLS, {
    transition: { id: transitionId }
  })
  return ok2xx(res.status)
    ? { ok: true, message: 'Status updated' }
    : { ok: false, message: `Jira HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

/** Standalone (non-subtask) issue types available in a Jira project. */
export async function jiraProjectIssueTypes(projectKey: string): Promise<JiraIssueType[]> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/2/project/${encodeURIComponent(projectKey)}`
  const res = await httpGet(url, { Authorization: authHeader(cfg) }, cfg.insecureTLS)
  if (!ok2xx(res.status)) throw new Error(`Jira HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const d = JSON.parse(res.body) as { issueTypes?: { id: string; name: string; subtask?: boolean }[] }
  return (d.issueTypes ?? []).filter((t) => !t.subtask).map((t) => ({ id: t.id, name: t.name }))
}

export async function jiraCreateIssue(
  projectKey: string,
  input: { summary: string; description: string; issueTypeId: string; assignToMe?: boolean }
): Promise<JiraCreateResult> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const fields: Record<string, unknown> = {
    project: { key: projectKey },
    summary: input.summary,
    description: input.description,
    issuetype: { id: input.issueTypeId }
  }
  if (input.assignToMe) {
    const meRes = await httpGet(`${base}/rest/api/2/myself`, { Authorization: authHeader(cfg) }, cfg.insecureTLS)
    if (ok2xx(meRes.status)) {
      const me = JSON.parse(meRes.body) as { name?: string; accountId?: string }
      // Server/DC identifies users by name; Cloud by accountId.
      fields.assignee = cfg.type === 'cloud' ? { accountId: me.accountId } : { name: me.name }
    }
  }
  const res = await httpSend('POST', `${base}/rest/api/2/issue`, { Authorization: authHeader(cfg) }, cfg.insecureTLS, {
    fields
  })
  if (!ok2xx(res.status)) return { ok: false, message: `Jira HTTP ${res.status}: ${res.body.slice(0, 300)}`, key: null }
  const d = JSON.parse(res.body) as { key?: string }
  return { ok: true, message: `Created ${d.key ?? ''}`, key: d.key ?? null }
}

export async function jiraComments(key: string): Promise<JiraComment[]> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/2/issue/${encodeURIComponent(key)}/comment`
  const res = await httpGet(url, { Authorization: authHeader(cfg) }, cfg.insecureTLS)
  if (!ok2xx(res.status)) throw new Error(`Jira HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const d = JSON.parse(res.body) as {
    comments?: { id: string; author?: { displayName?: string }; body?: unknown; created?: string }[]
  }
  return (d.comments ?? []).map((c) => ({
    id: c.id,
    author: c.author?.displayName ?? '',
    body: typeof c.body === 'string' ? c.body : '',
    created: c.created ?? ''
  }))
}

export async function jiraAddComment(key: string, body: string): Promise<ConnectionResult> {
  const cfg = requireConfig('jira')
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/2/issue/${encodeURIComponent(key)}/comment`
  const res = await httpSend('POST', url, { Authorization: authHeader(cfg) }, cfg.insecureTLS, { body })
  return ok2xx(res.status)
    ? { ok: true, message: 'Comment added' }
    : { ok: false, message: `Jira HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

// ---- Bitbucket ----

export async function bitbucketOpenPrs(namespace: string, slug: string): Promise<BitbucketPr[]> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg) }

  if (cfg.type === 'cloud') {
    const url = `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/pullrequests?state=OPEN&pagelen=50`
    const res = await httpGet(url, headers, cfg.insecureTLS)
    if (res.status < 200 || res.status >= 300)
      throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
    const data = JSON.parse(res.body) as {
      values?: {
        id: number
        title: string
        author?: { display_name?: string }
        source?: { branch?: { name?: string } }
        destination?: { branch?: { name?: string } }
        links?: { html?: { href?: string } }
      }[]
    }
    return (data.values ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      author: p.author?.display_name ?? '',
      source: p.source?.branch?.name ?? '',
      target: p.destination?.branch?.name ?? '',
      url: p.links?.html?.href ?? `${BITBUCKET_CLOUD_WEB}/${namespace}/${slug}/pull-requests/${p.id}`
    }))
  }

  // Server / Data Center
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/1.0/projects/${namespace}/repos/${slug}/pull-requests?state=OPEN&limit=50`
  const res = await httpGet(url, headers, cfg.insecureTLS)
  if (res.status < 200 || res.status >= 300)
    throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const data = JSON.parse(res.body) as {
    values?: {
      id: number
      title: string
      author?: { user?: { displayName?: string } }
      fromRef?: { displayId?: string }
      toRef?: { displayId?: string }
      links?: { self?: { href?: string }[] }
    }[]
  }
  return (data.values ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    author: p.author?.user?.displayName ?? '',
    source: p.fromRef?.displayId ?? '',
    target: p.toRef?.displayId ?? '',
    url: p.links?.self?.[0]?.href ?? `${base}/projects/${namespace}/repos/${slug}/pull-requests/${p.id}`
  }))
}

export async function bitbucketPrDetail(
  namespace: string,
  slug: string,
  id: number
): Promise<BitbucketPrDetail> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg) }

  if (cfg.type === 'cloud') {
    const url = `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/pullrequests/${id}`
    const res = await httpGet(url, headers, cfg.insecureTLS)
    if (res.status < 200 || res.status >= 300) throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
    const p = JSON.parse(res.body) as {
      id: number
      title: string
      description?: string
      state?: string
      author?: { display_name?: string }
      source?: { branch?: { name?: string } }
      destination?: { branch?: { name?: string } }
      participants?: { user?: { display_name?: string }; approved?: boolean; role?: string }[]
      links?: { html?: { href?: string } }
    }
    return {
      id: p.id,
      title: p.title,
      description: p.description ?? '',
      author: p.author?.display_name ?? '',
      source: p.source?.branch?.name ?? '',
      target: p.destination?.branch?.name ?? '',
      state: p.state ?? '',
      reviewers: (p.participants ?? [])
        .filter((x) => x.role === 'REVIEWER')
        .map((x) => ({ name: x.user?.display_name ?? '', approved: !!x.approved })),
      url: p.links?.html?.href ?? `${BITBUCKET_CLOUD_WEB}/${namespace}/${slug}/pull-requests/${id}`,
      version: null
    }
  }

  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/1.0/projects/${namespace}/repos/${slug}/pull-requests/${id}`
  const res = await httpGet(url, headers, cfg.insecureTLS)
  if (res.status < 200 || res.status >= 300) throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const p = JSON.parse(res.body) as {
    id: number
    title: string
    description?: string
    state?: string
    version?: number
    author?: { user?: { displayName?: string } }
    fromRef?: { displayId?: string }
    toRef?: { displayId?: string }
    reviewers?: { user?: { displayName?: string }; approved?: boolean }[]
    links?: { self?: { href?: string }[] }
  }
  return {
    id: p.id,
    title: p.title,
    description: p.description ?? '',
    author: p.author?.user?.displayName ?? '',
    source: p.fromRef?.displayId ?? '',
    target: p.toRef?.displayId ?? '',
    state: p.state ?? '',
    reviewers: (p.reviewers ?? []).map((r) => ({ name: r.user?.displayName ?? '', approved: !!r.approved })),
    url: p.links?.self?.[0]?.href ?? `${base}/projects/${namespace}/repos/${slug}/pull-requests/${id}`,
    version: typeof p.version === 'number' ? p.version : null
  }
}

/** Raw unified diff for a pull request (all files). */
export async function bitbucketPrDiff(namespace: string, slug: string, id: number): Promise<string> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg), Accept: 'text/plain' }
  const url =
    cfg.type === 'cloud'
      ? `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/pullrequests/${id}/diff`
      : `${cfg.baseUrl.replace(/\/$/, '')}/rest/api/1.0/projects/${namespace}/repos/${slug}/pull-requests/${id}.diff`
  const res = await httpGet(url, headers, cfg.insecureTLS)
  if (!ok2xx(res.status)) throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  return res.body
}

/** List branch names for a repo (for PR source/target pickers). */
export async function bitbucketBranches(namespace: string, slug: string): Promise<string[]> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg) }
  if (cfg.type === 'cloud') {
    const url = `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/refs/branches?pagelen=100&fields=values.name`
    const res = await httpGet(url, headers, cfg.insecureTLS)
    if (!ok2xx(res.status)) throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
    const d = JSON.parse(res.body) as { values?: { name?: string }[] }
    return (d.values ?? []).map((b) => b.name ?? '').filter(Boolean)
  }
  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/1.0/projects/${namespace}/repos/${slug}/branches?limit=100`
  const res = await httpGet(url, headers, cfg.insecureTLS)
  if (!ok2xx(res.status)) throw new Error(`Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}`)
  const d = JSON.parse(res.body) as { values?: { displayId?: string }[] }
  return (d.values ?? []).map((b) => b.displayId ?? '').filter(Boolean)
}

export async function bitbucketCreatePr(
  namespace: string,
  slug: string,
  input: BitbucketCreatePrInput
): Promise<ConnectionResult> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg) }

  if (cfg.type === 'cloud') {
    const url = `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/pullrequests`
    const res = await httpSend('POST', url, headers, cfg.insecureTLS, {
      title: input.title,
      description: input.description,
      source: { branch: { name: input.source } },
      destination: { branch: { name: input.target } }
    })
    return ok2xx(res.status)
      ? { ok: true, message: 'Pull request created' }
      : { ok: false, message: `Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}` }
  }

  const base = cfg.baseUrl.replace(/\/$/, '')
  const url = `${base}/rest/api/1.0/projects/${namespace}/repos/${slug}/pull-requests`
  const repository = { slug, project: { key: namespace } }
  const res = await httpSend('POST', url, headers, cfg.insecureTLS, {
    title: input.title,
    description: input.description,
    fromRef: { id: `refs/heads/${input.source}`, repository },
    toRef: { id: `refs/heads/${input.target}`, repository }
  })
  return ok2xx(res.status)
    ? { ok: true, message: 'Pull request created' }
    : { ok: false, message: `Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

export async function bitbucketApprovePr(
  namespace: string,
  slug: string,
  id: number
): Promise<ConnectionResult> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg) }
  const url =
    cfg.type === 'cloud'
      ? `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/pullrequests/${id}/approve`
      : `${cfg.baseUrl.replace(/\/$/, '')}/rest/api/1.0/projects/${namespace}/repos/${slug}/pull-requests/${id}/approve`
  const res = await httpSend('POST', url, headers, cfg.insecureTLS, {})
  return ok2xx(res.status)
    ? { ok: true, message: 'Approved' }
    : { ok: false, message: `Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

export async function bitbucketMergePr(
  namespace: string,
  slug: string,
  id: number,
  version: number | null
): Promise<ConnectionResult> {
  const cfg = requireConfig('bitbucket')
  const headers = { Authorization: authHeader(cfg) }
  let url: string
  if (cfg.type === 'cloud') {
    url = `${BITBUCKET_CLOUD_API}/repositories/${namespace}/${slug}/pullrequests/${id}/merge`
  } else {
    // Server/DC requires the PR version to guard against concurrent updates.
    const v = version ?? 0
    url = `${cfg.baseUrl.replace(/\/$/, '')}/rest/api/1.0/projects/${namespace}/repos/${slug}/pull-requests/${id}/merge?version=${v}`
  }
  const res = await httpSend('POST', url, headers, cfg.insecureTLS, {})
  return ok2xx(res.status)
    ? { ok: true, message: 'Merged' }
    : { ok: false, message: `Bitbucket HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

// ---- GitHub ----

const GITHUB_CLOUD_API = 'https://api.github.com'

/** REST API base: github.com/Enterprise Cloud vs self-hosted Enterprise Server (<host>/api/v3). */
function githubApiBase(cfg: IntegrationConfig): string {
  return cfg.type === 'cloud' ? GITHUB_CLOUD_API : `${cfg.baseUrl.replace(/\/$/, '')}/api/v3`
}

/** GitHub requires a User-Agent; token auth via Bearer + the GitHub Accept header. */
function githubHeaders(cfg: IntegrationConfig, accept = 'application/vnd.github+json'): Record<string, string> {
  return {
    Authorization: `Bearer ${cfg.token}`,
    Accept: accept,
    'User-Agent': 'EngWorks'
  }
}

function githubFail(res: HttpResult): never {
  throw new Error(`GitHub HTTP ${res.status}: ${res.body.slice(0, 300)}`)
}

export async function githubOpenPrs(owner: string, repo: string): Promise<BitbucketPr[]> {
  const cfg = requireConfig('github')
  const url = `${githubApiBase(cfg)}/repos/${owner}/${repo}/pulls?state=open&per_page=50`
  const res = await httpGet(url, githubHeaders(cfg), cfg.insecureTLS)
  if (!ok2xx(res.status)) githubFail(res)
  const data = JSON.parse(res.body) as {
    number: number
    title: string
    user?: { login?: string }
    head?: { ref?: string }
    base?: { ref?: string }
    html_url?: string
  }[]
  return (data ?? []).map((p) => ({
    id: p.number,
    title: p.title,
    author: p.user?.login ?? '',
    source: p.head?.ref ?? '',
    target: p.base?.ref ?? '',
    url: p.html_url ?? ''
  }))
}

export async function githubPrDetail(owner: string, repo: string, id: number): Promise<BitbucketPrDetail> {
  const cfg = requireConfig('github')
  const base = githubApiBase(cfg)
  const res = await httpGet(`${base}/repos/${owner}/${repo}/pulls/${id}`, githubHeaders(cfg), cfg.insecureTLS)
  if (!ok2xx(res.status)) githubFail(res)
  const p = JSON.parse(res.body) as {
    number: number
    title: string
    body?: string
    state?: string
    merged?: boolean
    user?: { login?: string }
    head?: { ref?: string }
    base?: { ref?: string }
    html_url?: string
  }

  // Reviewers/approvals come from the reviews endpoint (latest state per reviewer).
  const reviewers: { name: string; approved: boolean }[] = []
  const rr = await httpGet(`${base}/repos/${owner}/${repo}/pulls/${id}/reviews?per_page=100`, githubHeaders(cfg), cfg.insecureTLS)
  if (ok2xx(rr.status)) {
    const reviews = JSON.parse(rr.body) as { user?: { login?: string }; state?: string }[]
    const latest = new Map<string, string>()
    for (const rv of reviews) {
      const login = rv.user?.login
      if (login && rv.state) latest.set(login, rv.state)
    }
    for (const [name, state] of latest) reviewers.push({ name, approved: state === 'APPROVED' })
  }

  return {
    id: p.number,
    title: p.title,
    description: p.body ?? '',
    author: p.user?.login ?? '',
    source: p.head?.ref ?? '',
    target: p.base?.ref ?? '',
    state: p.merged ? 'MERGED' : (p.state ?? '').toUpperCase(),
    reviewers,
    url: p.html_url ?? '',
    version: null
  }
}

export async function githubPrDiff(owner: string, repo: string, id: number): Promise<string> {
  const cfg = requireConfig('github')
  const url = `${githubApiBase(cfg)}/repos/${owner}/${repo}/pulls/${id}`
  const res = await httpGet(url, githubHeaders(cfg, 'application/vnd.github.v3.diff'), cfg.insecureTLS)
  if (!ok2xx(res.status)) githubFail(res)
  return res.body
}

export async function githubBranches(owner: string, repo: string): Promise<string[]> {
  const cfg = requireConfig('github')
  const url = `${githubApiBase(cfg)}/repos/${owner}/${repo}/branches?per_page=100`
  const res = await httpGet(url, githubHeaders(cfg), cfg.insecureTLS)
  if (!ok2xx(res.status)) githubFail(res)
  const d = JSON.parse(res.body) as { name?: string }[]
  return (d ?? []).map((b) => b.name ?? '').filter(Boolean)
}

export async function githubCreatePr(
  owner: string,
  repo: string,
  input: BitbucketCreatePrInput
): Promise<ConnectionResult> {
  const cfg = requireConfig('github')
  const url = `${githubApiBase(cfg)}/repos/${owner}/${repo}/pulls`
  const res = await httpSend('POST', url, githubHeaders(cfg), cfg.insecureTLS, {
    title: input.title,
    body: input.description,
    head: input.source,
    base: input.target
  })
  return ok2xx(res.status)
    ? { ok: true, message: 'Pull request created' }
    : { ok: false, message: `GitHub HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

export async function githubApprovePr(owner: string, repo: string, id: number): Promise<ConnectionResult> {
  const cfg = requireConfig('github')
  const url = `${githubApiBase(cfg)}/repos/${owner}/${repo}/pulls/${id}/reviews`
  const res = await httpSend('POST', url, githubHeaders(cfg), cfg.insecureTLS, { event: 'APPROVE' })
  return ok2xx(res.status)
    ? { ok: true, message: 'Approved' }
    : { ok: false, message: `GitHub HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}

export async function githubMergePr(owner: string, repo: string, id: number): Promise<ConnectionResult> {
  const cfg = requireConfig('github')
  const url = `${githubApiBase(cfg)}/repos/${owner}/${repo}/pulls/${id}/merge`
  const res = await httpSend('PUT', url, githubHeaders(cfg), cfg.insecureTLS, {})
  return ok2xx(res.status)
    ? { ok: true, message: 'Merged' }
    : { ok: false, message: `GitHub HTTP ${res.status}: ${res.body.slice(0, 300)}` }
}
