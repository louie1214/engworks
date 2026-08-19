import { useEffect, useRef, useState } from 'react'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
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
import { TabIndent } from './TabIndent'
import { ResizableImage } from './ResizableImage'
import { NoteToolbar } from './NoteToolbar'

const AUTOSAVE_MS = 800
const MAX_IMAGE_DIM = 1600 // downscale pasted/dropped images to keep note content reasonable

/** Read an image File into a data URL, downscaling to MAX_IMAGE_DIM on the longest side. */
function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => {
      const original = reader.result as string
      const im = new window.Image()
      im.onload = () => {
        const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(im.width, im.height))
        if (scale >= 1) return resolve(original) // already small enough
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(im.width * scale)
        canvas.height = Math.round(im.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) return resolve(original)
        ctx.drawImage(im, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/png'))
      }
      im.onerror = () => resolve(original)
      im.src = original
    }
    reader.readAsDataURL(file)
  })
}

async function insertImageFiles(editor: Editor | null, files: File[]): Promise<void> {
  if (!editor) return
  for (const file of files) {
    const src = await fileToDataUrl(file)
    editor.chain().focus().setImage({ src }).run()
  }
}

function imageFilesFrom(list: FileList | undefined | null): File[] {
  return list ? Array.from(list).filter((f) => f.type.startsWith('image/')) : []
}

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

  const editorRef = useRef<Editor | null>(null)
  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      FontSize,
      TabIndent,
      ResizableImage.configure({ inline: false, allowBase64: true }),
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
      // Paste or drop an image → embed it (downscaled) as a data URL.
      handlePaste: (_view, event) => {
        const files = imageFilesFrom(event.clipboardData?.files)
        if (files.length === 0) return false
        event.preventDefault()
        void insertImageFiles(editorRef.current, files)
        return true
      },
      handleDrop: (_view, event) => {
        const files = imageFilesFrom((event as DragEvent).dataTransfer?.files)
        if (files.length === 0) return false
        event.preventDefault()
        void insertImageFiles(editorRef.current, files)
        return true
      },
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
  editorRef.current = editor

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
        <EditorContent
          editor={editor}
          className="h-full text-sm leading-relaxed [&_.ProseMirror]:[tab-size:4] [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded"
        />
      </div>
    </div>
  )
}
