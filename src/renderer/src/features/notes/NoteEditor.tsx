import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import Link from '@tiptap/extension-link'
import TaskList from '@tiptap/extension-task-list'
import TaskItem from '@tiptap/extension-task-item'
import TextAlign from '@tiptap/extension-text-align'
import type { Note } from '@shared/models'
import { FontSize } from './FontSize'
import { NoteToolbar } from './NoteToolbar'

const AUTOSAVE_MS = 800

function parseContent(json: string): object | undefined {
  try {
    const parsed = JSON.parse(json)
    // TipTap expects a doc node; an empty '{}' should start a blank editor.
    return parsed && parsed.type ? parsed : undefined
  } catch {
    return undefined
  }
}

export function NoteEditor({
  note,
  onSaved
}: {
  note: Note
  onSaved: (note: Note) => void
}): JSX.Element {
  const [title, setTitle] = useState(note.title)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef<{ title: string; contentJson: string }>({
    title: note.title,
    contentJson: note.contentJson
  })

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      FontSize,
      Highlight.configure({ multicolor: true }),
      Link.configure({
        openOnClick: false,
        autolink: true,
        HTMLAttributes: { rel: 'noopener noreferrer', title: 'Ctrl/⌘-click to open' }
      }),
      TaskList,
      TaskItem.configure({ nested: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] })
    ],
    content: parseContent(note.contentJson),
    editorProps: {
      handleDOMEvents: {
        // Ctrl/⌘-click a link to open it in the OS browser (routed through the main
        // process's window-open handler → shell.openExternal). Plain clicks stay in edit mode.
        click: (_view, event) => {
          const anchor = (event.target as HTMLElement)?.closest('a')
          if (anchor && (event.metaKey || event.ctrlKey)) {
            const href = anchor.getAttribute('href')
            if (href && /^(https?:|mailto:)/i.test(href)) {
              event.preventDefault()
              window.open(href, '_blank')
              return true
            }
          }
          return false
        }
      }
    },
    onUpdate: ({ editor }) => {
      latest.current.contentJson = JSON.stringify(editor.getJSON())
      scheduleSave()
    }
  })

  function scheduleSave(): void {
    setStatus('saving')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(save, AUTOSAVE_MS)
  }

  async function save(): Promise<void> {
    const updated = await window.api.notes.update(note.id, {
      title: latest.current.title.trim() || 'Untitled note',
      contentJson: latest.current.contentJson
    })
    setStatus('saved')
    if (updated) onSaved(updated)
  }

  // Flush any pending save when unmounting (e.g. switching notes/tabs).
  useEffect(() => {
    return () => {
      if (timer.current) {
        clearTimeout(timer.current)
        save()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 border-b border-neutral-200 px-6 py-3 dark:border-neutral-800">
        <input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            latest.current.title = e.target.value
            scheduleSave()
          }}
          placeholder="Untitled note"
          className="flex-1 bg-transparent text-lg font-semibold outline-none"
        />
        <span className="text-xs text-neutral-400">
          {status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : ''}
        </span>
      </div>
      <NoteToolbar editor={editor} />
      <div className="flex-1 overflow-y-auto px-6 py-4">
        <EditorContent editor={editor} className="h-full text-sm leading-relaxed" />
      </div>
    </div>
  )
}
