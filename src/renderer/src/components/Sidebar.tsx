import { useState, type DragEvent } from 'react'
import { useStore } from '../store'
import { useNow, formatElapsed } from '../hooks/useNow'
import { useTheme } from '../hooks/useTheme'
import { NewProjectDialog } from '../features/projects/NewProjectDialog'
import { ProjectSettingsDialog } from '../features/projects/ProjectSettingsDialog'
import { GroupDialog, type GroupDraft } from '../features/projects/GroupDialog'
import { IntegrationsDialog } from '../features/integrations/IntegrationsDialog'
import type { Project } from '@shared/models'

type GroupDialogState =
  | { mode: 'new' }
  | { mode: 'edit'; id: string; initial: GroupDraft }

type DragItem = { type: 'project' | 'group'; id: string }
type Drop =
  | { kind: 'projectToGroup'; groupId: string | null }
  | { kind: 'projectBeforeAfter'; targetId: string; pos: 'before' | 'after' }
  | { kind: 'groupBeforeAfter'; targetId: string; pos: 'before' | 'after' }
  | null

const COLLAPSED_KEY = 'pt.collapsedGroups'
function loadCollapsed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

function beforeAfter(e: DragEvent<HTMLElement>): 'before' | 'after' {
  const rect = e.currentTarget.getBoundingClientRect()
  return e.clientY - rect.top < rect.height / 2 ? 'before' : 'after'
}

export function Sidebar(): JSX.Element {
  const {
    projects,
    groups,
    selectedProjectId,
    selectProject,
    view,
    setView,
    createGroup,
    updateGroup,
    reorderGroups,
    moveProject
  } = useStore()
  const [showNew, setShowNew] = useState(false)
  const [editing, setEditing] = useState<Project | null>(null)
  const [groupDialog, setGroupDialog] = useState<GroupDialogState | null>(null)
  const [showSettings, setShowSettings] = useState(false)
  const [collapsed, setCollapsed] = useState<Set<string>>(loadCollapsed)
  const [dragItem, setDragItem] = useState<DragItem | null>(null)
  const [drop, setDrop] = useState<Drop>(null)
  const [theme, toggleTheme] = useTheme()

  const active = projects.filter((p) => !p.archived)
  const archived = projects.filter((p) => p.archived)
  const groupIds = new Set(groups.map((g) => g.id))

  const inGroup = (p: Project, gid: string | null): boolean =>
    gid === null ? !p.groupId || !groupIds.has(p.groupId) : p.groupId === gid
  const childIds = (gid: string | null): string[] => active.filter((p) => inGroup(p, gid)).map((p) => p.id)
  const ungrouped = active.filter((p) => inGroup(p, null))

  function toggleCollapsed(id: string): void {
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]))
      return next
    })
  }

  function clearDrag(): void {
    setDragItem(null)
    setDrop(null)
  }

  async function applyDrop(d: Drop, draggedId: string): Promise<void> {
    clearDrag()
    if (!d) return
    if (d.kind === 'projectToGroup') {
      const base = childIds(d.groupId).filter((id) => id !== draggedId)
      await moveProject(draggedId, d.groupId, [...base, draggedId])
    } else if (d.kind === 'projectBeforeAfter') {
      const target = projects.find((p) => p.id === d.targetId)
      if (!target) return
      const gid = target.groupId && groupIds.has(target.groupId) ? target.groupId : null
      const base = childIds(gid).filter((id) => id !== draggedId)
      const idx = base.indexOf(d.targetId)
      const at = d.pos === 'before' ? idx : idx + 1
      await moveProject(draggedId, gid, [...base.slice(0, at), draggedId, ...base.slice(at)])
    } else if (d.kind === 'groupBeforeAfter') {
      const base = groups.map((g) => g.id).filter((id) => id !== draggedId)
      const idx = base.indexOf(d.targetId)
      const at = d.pos === 'before' ? idx : idx + 1
      await reorderGroups([...base.slice(0, at), draggedId, ...base.slice(at)])
    }
  }

  const renderRow = (p: Project, dimmed?: boolean, draggable?: boolean): JSX.Element => (
    <ProjectRow
      key={p.id}
      project={p}
      selected={view === 'project' && p.id === selectedProjectId}
      onSelect={() => selectProject(p.id)}
      onEdit={() => setEditing(p)}
      dimmed={dimmed}
      dragging={dragItem?.type === 'project' && dragItem.id === p.id}
      dropIndicator={
        drop?.kind === 'projectBeforeAfter' && drop.targetId === p.id ? drop.pos : null
      }
      onDragStart={draggable ? () => setDragItem({ type: 'project', id: p.id }) : undefined}
      onDragEnd={draggable ? clearDrag : undefined}
      onDragOver={
        draggable
          ? (e) => {
              if (dragItem?.type !== 'project') return
              e.preventDefault()
              if (dragItem.id === p.id) return setDrop(null)
              setDrop({ kind: 'projectBeforeAfter', targetId: p.id, pos: beforeAfter(e) })
            }
          : undefined
      }
      onDrop={
        draggable
          ? (e) => {
              e.preventDefault()
              e.stopPropagation()
              if (dragItem) applyDrop(drop, dragItem.id)
            }
          : undefined
      }
    />
  )

  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-neutral-200 bg-neutral-50 dark:border-neutral-800 dark:bg-neutral-950">
      {/* Draggable strip covering the macOS traffic-light area. */}
      <div className="app-drag h-9 w-full shrink-0" />

      <div className="px-2 pb-1">
        <button
          onClick={() => setView('dashboard')}
          className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm font-medium ${
            view === 'dashboard'
              ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100'
              : 'hover:bg-neutral-200 dark:hover:bg-neutral-800'
          }`}
        >
          <span>🏠</span>
          <span>Home</span>
        </button>
      </div>

      <div
        onDragOver={(e) => {
          if (dragItem?.type !== 'project') return
          e.preventDefault()
          setDrop({ kind: 'projectToGroup', groupId: null })
        }}
        onDrop={(e) => {
          if (dragItem?.type !== 'project') return
          e.preventDefault()
          applyDrop(drop, dragItem.id)
        }}
        className={`flex items-center justify-between rounded px-4 pb-2 pt-2 ${
          drop?.kind === 'projectToGroup' && drop.groupId === null
            ? 'ring-2 ring-inset ring-indigo-400'
            : ''
        }`}
      >
        <h2 className="text-xs font-semibold uppercase tracking-wide text-neutral-400">
          {dragItem?.type === 'project' ? 'Projects — drop to ungroup' : 'Projects'}
        </h2>
        <div className="flex items-center gap-1">
          <button
            onClick={() => setGroupDialog({ mode: 'new' })}
            title="New group"
            className="flex h-6 w-6 items-center justify-center rounded text-sm leading-none text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            🗂
          </button>
          <button
            onClick={() => setShowNew(true)}
            title="New project"
            className="flex h-6 w-6 items-center justify-center rounded text-lg leading-none text-neutral-500 hover:bg-neutral-200 hover:text-neutral-900 dark:hover:bg-neutral-800 dark:hover:text-white"
          >
            +
          </button>
        </div>
      </div>

      <nav className="flex-1 overflow-y-auto px-2">
        {active.length === 0 && <p className="px-2 py-4 text-sm text-neutral-400">No projects yet.</p>}

        {/* Ungrouped projects list flat at the top (no header). Drop a project on the
            "Projects" heading above to pull it out of a group. */}
        {ungrouped.map((p) => renderRow(p, false, true))}

        {/* Group sections. */}
        {groups.map((g) => {
          const groupProjects = active.filter((p) => p.groupId === g.id)
          const isCollapsed = collapsed.has(g.id)
          return (
            <GroupHeader
              key={g.id}
              id={g.id}
              name={g.name}
              color={g.color}
              icon={g.icon}
              count={groupProjects.length}
              collapsed={isCollapsed}
              dragging={dragItem?.type === 'group' && dragItem.id === g.id}
              projectTarget={dragItem?.type === 'project' && drop?.kind === 'projectToGroup' && drop.groupId === g.id}
              reorderIndicator={
                drop?.kind === 'groupBeforeAfter' && drop.targetId === g.id ? drop.pos : null
              }
              onToggle={() => toggleCollapsed(g.id)}
              onRename={() =>
                setGroupDialog({
                  mode: 'edit',
                  id: g.id,
                  initial: { name: g.name, color: g.color, icon: g.icon }
                })
              }
              onDragStart={() => setDragItem({ type: 'group', id: g.id })}
              onDragEnd={clearDrag}
              onDragOver={(e) => {
                if (dragItem?.type === 'project') {
                  e.preventDefault()
                  setDrop({ kind: 'projectToGroup', groupId: g.id })
                } else if (dragItem?.type === 'group' && dragItem.id !== g.id) {
                  e.preventDefault()
                  setDrop({ kind: 'groupBeforeAfter', targetId: g.id, pos: beforeAfter(e) })
                }
              }}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                if (dragItem) applyDrop(drop, dragItem.id)
              }}
            >
              {!isCollapsed && groupProjects.map((p) => renderRow(p, false, true))}
            </GroupHeader>
          )
        })}

        {archived.length > 0 && (
          <>
            <h3 className="px-2 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-neutral-400">
              Archived
            </h3>
            {archived.map((p) => renderRow(p, true, false))}
          </>
        )}
      </nav>

      <TimerIndicator />

      {/* Bottom navigation: app-level views + theme toggle. */}
      <div className="border-t border-neutral-200 px-2 py-2 dark:border-neutral-800">
        <button
          onClick={() => setView('timesheet')}
          className={`flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm font-medium ${
            view === 'timesheet'
              ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100'
              : 'hover:bg-neutral-200 dark:hover:bg-neutral-800'
          }`}
        >
          <span>🕑</span>
          <span>Timesheet</span>
        </button>
        <button
          onClick={() => setShowSettings(true)}
          className="mt-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-800"
        >
          <span>⚙️</span>
          <span>Integrations</span>
        </button>
        <button
          onClick={toggleTheme}
          title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          className="mt-1 flex w-full items-center gap-2 rounded px-2 py-1.5 text-sm font-medium hover:bg-neutral-200 dark:hover:bg-neutral-800"
        >
          <span>{theme === 'dark' ? '☀️' : '🌙'}</span>
          <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
        </button>
      </div>

      {showNew && <NewProjectDialog onClose={() => setShowNew(false)} />}
      {editing && <ProjectSettingsDialog project={editing} onClose={() => setEditing(null)} />}
      {groupDialog && (
        <GroupDialog
          mode={groupDialog.mode}
          initial={groupDialog.mode === 'edit' ? groupDialog.initial : undefined}
          onSubmit={(draft) =>
            groupDialog.mode === 'new' ? createGroup(draft) : updateGroup(groupDialog.id, draft)
          }
          onClose={() => setGroupDialog(null)}
        />
      )}
      {showSettings && <IntegrationsDialog onClose={() => setShowSettings(false)} />}
    </aside>
  )
}

function GroupHeader({
  id,
  name,
  color,
  icon,
  count,
  collapsed,
  dragging,
  projectTarget,
  reorderIndicator,
  onToggle,
  onRename,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop,
  children
}: {
  id: string
  name: string
  color: string
  icon: string
  count: number
  collapsed: boolean
  dragging: boolean
  projectTarget: boolean
  reorderIndicator: 'before' | 'after' | null
  onToggle: () => void
  onRename: () => void
  onDragStart: () => void
  onDragEnd: () => void
  onDragOver: (e: DragEvent<HTMLElement>) => void
  onDrop: (e: DragEvent<HTMLElement>) => void
  children: React.ReactNode
}): JSX.Element {
  const { deleteGroup } = useStore()

  async function remove(): Promise<void> {
    const msg =
      count > 0
        ? `Delete group "${name}"? Its ${count} project${count === 1 ? '' : 's'} will move to Ungrouped.`
        : `Delete group "${name}"?`
    if (window.confirm(msg)) await deleteGroup(id)
  }

  return (
    <div className="mt-2">
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation()
          onDragStart()
        }}
        onDragEnd={onDragEnd}
        onDragOver={onDragOver}
        onDrop={onDrop}
        className={`group flex items-center gap-1 rounded px-1 py-1 ${dragging ? 'opacity-40' : ''} ${
          projectTarget ? 'ring-2 ring-inset ring-indigo-400' : ''
        } ${
          reorderIndicator === 'before'
            ? 'border-t-2 border-indigo-500'
            : reorderIndicator === 'after'
              ? 'border-b-2 border-indigo-500'
              : ''
        }`}
      >
        <button
          onClick={onToggle}
          className="flex h-4 w-4 shrink-0 items-center justify-center text-neutral-400"
          title={collapsed ? 'Expand' : 'Collapse'}
        >
          <span className={`transition-transform ${collapsed ? '' : 'rotate-90'}`}>›</span>
        </button>
        {icon ? (
          <span className="shrink-0 text-sm leading-none">{icon}</span>
        ) : (
          <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color }} />
        )}
        <span
          onClick={onToggle}
          className="flex-1 cursor-pointer truncate text-xs font-semibold uppercase tracking-wide"
          style={{ color }}
        >
          {name} <span className="text-neutral-300 dark:text-neutral-600">{count}</span>
        </span>
        <button
          onClick={onRename}
          title="Edit group"
          className="hidden text-neutral-400 hover:text-neutral-700 group-hover:block dark:hover:text-neutral-200"
        >
          ✎
        </button>
        <button
          onClick={remove}
          title="Delete group"
          className="hidden text-neutral-400 hover:text-red-500 group-hover:block"
        >
          ✕
        </button>
      </div>
      {children}
    </div>
  )
}

function ProjectRow({
  project,
  selected,
  onSelect,
  onEdit,
  dimmed,
  dragging,
  dropIndicator,
  onDragStart,
  onDragEnd,
  onDragOver,
  onDrop
}: {
  project: Project
  selected: boolean
  onSelect: () => void
  onEdit: () => void
  dimmed?: boolean
  dragging?: boolean
  dropIndicator?: 'before' | 'after' | null
  onDragStart?: () => void
  onDragEnd?: () => void
  onDragOver?: (e: DragEvent<HTMLElement>) => void
  onDrop?: (e: DragEvent<HTMLElement>) => void
}): JSX.Element {
  return (
    <div
      draggable={!!onDragStart}
      onDragStart={
        onDragStart
          ? (e) => {
              e.stopPropagation()
              onDragStart()
            }
          : undefined
      }
      onDragEnd={onDragEnd}
      onDragOver={onDragOver}
      onDrop={onDrop}
      onClick={onSelect}
      className={`group flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm ${
        dragging ? 'opacity-40' : ''
      } ${
        dropIndicator === 'before'
          ? 'border-t-2 border-indigo-500'
          : dropIndicator === 'after'
            ? 'border-b-2 border-indigo-500'
            : ''
      } ${
        selected
          ? 'bg-indigo-100 text-indigo-900 dark:bg-indigo-900/40 dark:text-indigo-100'
          : 'hover:bg-neutral-200 dark:hover:bg-neutral-800'
      } ${dimmed ? 'opacity-60' : ''}`}
    >
      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: project.color }} />
      <span className="min-w-0 flex-1 truncate">{project.name}</span>
      <button
        onClick={(e) => {
          e.stopPropagation()
          onEdit()
        }}
        title="Project settings"
        className="hidden h-5 w-5 items-center justify-center rounded text-neutral-500 hover:bg-neutral-300 group-hover:flex dark:hover:bg-neutral-700"
      >
        ⋯
      </button>
    </div>
  )
}

function TimerIndicator(): JSX.Element | null {
  const { timer, projects, stopTimer, selectProject, setTab } = useStore()
  const now = useNow(1000)
  if (!timer) return null
  const project = projects.find((p) => p.id === timer.projectId)

  return (
    <div className="flex items-center gap-2 border-t border-neutral-200 bg-emerald-50 px-3 py-2 dark:border-neutral-800 dark:bg-emerald-950/40">
      <span className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-emerald-500" />
      <button
        onClick={() => {
          selectProject(timer.projectId)
          setTab('time')
        }}
        className="min-w-0 flex-1 text-left"
        title="Go to timer"
      >
        <div className="truncate text-xs text-neutral-500">{project?.name ?? 'Timer'}</div>
        <div className="font-mono text-sm tabular-nums text-emerald-700 dark:text-emerald-300">
          {formatElapsed(now - timer.startedAt)}
        </div>
      </button>
      <button
        onClick={() => stopTimer()}
        className="rounded bg-red-600 px-2 py-1 text-xs font-medium text-white hover:bg-red-500"
      >
        Stop
      </button>
    </div>
  )
}
