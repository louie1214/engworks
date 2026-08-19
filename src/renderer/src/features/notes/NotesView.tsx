import { useCallback, useEffect, useRef, useState, type DragEvent } from 'react'
import type { Note, Project } from '@shared/models'
import { NoteEditor } from './NoteEditor'

/** Which part of a row the cursor is over: wide edge bands make reordering easier to hit. */
function posFromEvent(e: DragEvent<HTMLDivElement>): DropPos {
  const rect = e.currentTarget.getBoundingClientRect()
  const y = e.clientY - rect.top
  if (y < rect.height * 0.35) return 'before'
  if (y > rect.height * 0.65) return 'after'
  return 'inside'
}

interface NoteNode extends Note {
  children: NoteNode[]
}

type DropPos = 'before' | 'inside' | 'after'
interface DropTarget {
  id: string
  pos: DropPos
}

/** Build a parentId → children tree from the flat note list, preserving list order. */
function buildTree(notes: Note[]): NoteNode[] {
  const byId = new Map<string, NoteNode>()
  notes.forEach((n) => byId.set(n.id, { ...n, children: [] }))
  const roots: NoteNode[] = []
  for (const node of byId.values()) {
    const parent = node.parentId ? byId.get(node.parentId) : null
    if (parent) parent.children.push(node)
    else roots.push(node)
  }
  return roots
}

function subtreeCount(node: NoteNode): number {
  return 1 + node.children.reduce((sum, c) => sum + subtreeCount(c), 0)
}

export function NotesView({ project }: { project: Project }): JSX.Element {
  const [notes, setNotes] = useState<Note[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [dropRoot, setDropRoot] = useState(false)

  const didRestore = useRef(false)
  const reload = useCallback(async () => {
    const list = await window.api.notes.list(project.id)
    setNotes(list)
    const has = (id: string | null): string | null => (id && list.some((n) => n.id === id) ? id : null)
    const saved = localStorage.getItem(`engworks:lastNote:${project.id}`)
    setSelectedId((cur) => has(cur) ?? has(saved) ?? (list[0]?.id ?? null))
    // On first load, restore the last-viewed note and expand its ancestors so it's visible.
    if (!didRestore.current) {
      didRestore.current = true
      const target = has(saved)
      if (target) {
        const byId = new Map(list.map((n) => [n.id, n]))
        const toOpen = new Set<string>()
        let p = byId.get(target)?.parentId ?? null
        while (p) {
          toOpen.add(p)
          p = byId.get(p)?.parentId ?? null
        }
        if (toOpen.size) setExpanded((prev) => new Set([...prev, ...toOpen]))
      }
    }
  }, [project.id])

  useEffect(() => {
    reload()
  }, [reload])

  // Remember the last note the user viewed in this project, restored on return.
  useEffect(() => {
    if (selectedId) localStorage.setItem(`engworks:lastNote:${project.id}`, selectedId)
  }, [selectedId, project.id])

  async function addNote(parentId: string | null): Promise<void> {
    const note = await window.api.notes.create({ projectId: project.id, parentId })
    if (parentId) setExpanded((prev) => new Set(prev).add(parentId))
    await reload()
    setSelectedId(note.id)
  }

  async function removeNote(node: NoteNode): Promise<void> {
    const count = subtreeCount(node)
    const msg =
      count > 1
        ? `Delete "${node.title || 'Untitled note'}" and its ${count - 1} sub-note${count - 1 === 1 ? '' : 's'}?`
        : `Delete "${node.title || 'Untitled note'}"?`
    if (!window.confirm(msg)) return
    await window.api.notes.delete(node.id)
    await reload()
  }

  function toggleExpanded(id: string): void {
    setExpanded((prev) => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  function onNoteSaved(updated: Note): void {
    setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)))
  }

  // ---- Drag & drop: reorder among siblings and reparent ----

  const childIdsOf = useCallback(
    (parentId: string | null): string[] =>
      notes.filter((n) => (n.parentId ?? null) === parentId).map((n) => n.id),
    [notes]
  )

  const isDescendantOf = useCallback(
    (nodeId: string, ancestorId: string): boolean => {
      let cur = notes.find((n) => n.id === nodeId)?.parentId ?? null
      while (cur) {
        if (cur === ancestorId) return true
        cur = notes.find((n) => n.id === cur)?.parentId ?? null
      }
      return false
    },
    [notes]
  )

  async function handleDrop(target: NoteNode, pos: DropPos): Promise<void> {
    const dragged = draggingId
    setDropTarget(null)
    setDraggingId(null)
    if (!dragged || dragged === target.id) return
    // Can't drop a note into itself or into its own subtree.
    if (isDescendantOf(target.id, dragged)) return

    const newParent = pos === 'inside' ? target.id : (target.parentId ?? null)
    const siblings = childIdsOf(newParent).filter((id) => id !== dragged)

    let ordered: string[]
    if (pos === 'inside') {
      ordered = [...siblings, dragged] // append as last child
    } else {
      const idx = siblings.indexOf(target.id)
      const at = pos === 'before' ? idx : idx + 1
      ordered = [...siblings.slice(0, at), dragged, ...siblings.slice(at)]
    }

    await persistMove(dragged, newParent, ordered)
  }

  /** Move the dragged note to the end of the top level. */
  async function handleDropToRoot(): Promise<void> {
    const dragged = draggingId
    setDropRoot(false)
    setDropTarget(null)
    setDraggingId(null)
    if (!dragged) return
    const siblings = childIdsOf(null).filter((id) => id !== dragged)
    await persistMove(dragged, null, [...siblings, dragged])
  }

  async function persistMove(id: string, newParent: string | null, ordered: string[]): Promise<void> {
    const note = notes.find((n) => n.id === id)
    if (note && (note.parentId ?? null) !== newParent) {
      await window.api.notes.update(id, { parentId: newParent })
    }
    await window.api.notes.reorder(ordered)
    if (newParent) setExpanded((prev) => new Set(prev).add(newParent))
    await reload()
  }

  const tree = buildTree(notes)
  const selected = notes.find((n) => n.id === selectedId) ?? null

  return (
    <div className="flex h-full">
      <div className="flex w-64 shrink-0 flex-col border-r border-neutral-200 dark:border-neutral-800">
        <div className="flex items-center justify-between px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-neutral-400">Notes</span>
          <button
            onClick={() => addNote(null)}
            title="New note"
            className="flex h-6 w-6 items-center justify-center rounded text-lg leading-none text-neutral-500 hover:bg-neutral-200 dark:hover:bg-neutral-800"
          >
            +
          </button>
        </div>
        <div className="flex flex-1 flex-col overflow-y-auto px-2 pb-2">
          {tree.length === 0 && <p className="px-2 py-4 text-sm text-neutral-400">No notes yet.</p>}
          {tree.map((node) => (
            <NoteRow
              key={node.id}
              node={node}
              depth={0}
              selectedId={selectedId}
              expanded={expanded}
              draggingId={draggingId}
              dropTarget={dropTarget}
              onSelect={setSelectedId}
              onToggle={toggleExpanded}
              onAddChild={(id) => addNote(id)}
              onDelete={removeNote}
              onDragStart={setDraggingId}
              onDragEnd={() => {
                setDraggingId(null)
                setDropTarget(null)
                setDropRoot(false)
              }}
              onDragOverRow={(t) => {
                setDropTarget(t)
                setDropRoot(false)
              }}
              onDropRow={handleDrop}
            />
          ))}

          {/* Fills the empty space below the list; drop here to move a note to the top level. */}
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDropRoot(true)
              setDropTarget(null)
            }}
            onDragLeave={() => setDropRoot(false)}
            onDrop={(e) => {
              e.preventDefault()
              handleDropToRoot()
            }}
            className={`mt-1 min-h-[48px] flex-1 ${
              draggingId && dropRoot ? 'border-t-2 border-indigo-500' : ''
            }`}
          />
        </div>
      </div>

      <div className="min-w-0 flex-1">
        {selected ? (
          <NoteEditor key={selected.id} note={selected} onSaved={onNoteSaved} />
        ) : (
          <div className="flex h-full items-center justify-center text-neutral-400">
            Select or create a note
          </div>
        )}
      </div>
    </div>
  )
}

function NoteRow({
  node,
  depth,
  selectedId,
  expanded,
  draggingId,
  dropTarget,
  onSelect,
  onToggle,
  onAddChild,
  onDelete,
  onDragStart,
  onDragEnd,
  onDragOverRow,
  onDropRow
}: {
  node: NoteNode
  depth: number
  selectedId: string | null
  expanded: Set<string>
  draggingId: string | null
  dropTarget: DropTarget | null
  onSelect: (id: string) => void
  onToggle: (id: string) => void
  onAddChild: (id: string) => void
  onDelete: (node: NoteNode) => void
  onDragStart: (id: string) => void
  onDragEnd: () => void
  onDragOverRow: (t: DropTarget) => void
  onDropRow: (node: NoteNode, pos: DropPos) => void
}): JSX.Element {
  const hasChildren = node.children.length > 0
  const isOpen = expanded.has(node.id)
  const isDragging = draggingId === node.id
  const indicator = dropTarget?.id === node.id ? dropTarget.pos : null

  return (
    <>
      <div
        draggable
        onDragStart={(e) => {
          e.stopPropagation()
          onDragStart(node.id)
        }}
        onDragEnd={onDragEnd}
        onDragOver={(e) => {
          e.preventDefault()
          onDragOverRow({ id: node.id, pos: posFromEvent(e) })
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          onDropRow(node, posFromEvent(e))
        }}
        onClick={() => onSelect(node.id)}
        style={{ paddingLeft: `${depth * 14 + 4}px` }}
        className={`group flex cursor-pointer items-center gap-1 rounded px-1 py-1.5 text-sm ${
          isDragging ? 'opacity-40' : ''
        } ${
          indicator === 'inside'
            ? 'ring-2 ring-inset ring-indigo-400'
            : indicator === 'before'
              ? 'border-t-2 border-indigo-500'
              : indicator === 'after'
                ? 'border-b-2 border-indigo-500'
                : ''
        } ${
          node.id === selectedId
            ? 'bg-indigo-100 dark:bg-indigo-900/40'
            : 'hover:bg-neutral-100 dark:hover:bg-neutral-800'
        }`}
      >
        <button
          onClick={(e) => {
            e.stopPropagation()
            if (hasChildren) onToggle(node.id)
          }}
          className={`flex h-4 w-4 shrink-0 items-center justify-center text-neutral-400 ${
            hasChildren ? '' : 'invisible'
          }`}
          title={isOpen ? 'Collapse' : 'Expand'}
        >
          <span className={`transition-transform ${isOpen ? 'rotate-90' : ''}`}>›</span>
        </button>
        <span className="min-w-0 flex-1 truncate">{node.title || 'Untitled note'}</span>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onAddChild(node.id)
          }}
          title="Add sub-note"
          className="hidden h-5 w-5 items-center justify-center rounded text-neutral-400 hover:bg-neutral-200 hover:text-neutral-900 group-hover:flex dark:hover:bg-neutral-700"
        >
          +
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation()
            onDelete(node)
          }}
          title="Delete note"
          className="hidden text-neutral-400 hover:text-red-500 group-hover:block"
        >
          ✕
        </button>
      </div>

      {isOpen &&
        node.children.map((child) => (
          <NoteRow
            key={child.id}
            node={child}
            depth={depth + 1}
            selectedId={selectedId}
            expanded={expanded}
            draggingId={draggingId}
            dropTarget={dropTarget}
            onSelect={onSelect}
            onToggle={onToggle}
            onAddChild={onAddChild}
            onDelete={onDelete}
            onDragStart={onDragStart}
            onDragEnd={onDragEnd}
            onDragOverRow={onDragOverRow}
            onDropRow={onDropRow}
          />
        ))}
    </>
  )
}
