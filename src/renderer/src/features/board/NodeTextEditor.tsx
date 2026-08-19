import { useRef } from 'react'
import { useEditor, EditorContent, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import type { CSSProperties, ReactNode } from 'react'
import type { CanvasAlign, CanvasNode } from '@shared/models'
import { FontSize } from '../notes/FontSize'

const TEXT_COLORS = ['#0f172a', '#dc2626', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#ffffff']

/**
 * Inline rich-text editor for a single canvas node. Mounted only while editing; formatting
 * (bold/italic/size/color/highlight) applies to the current selection. Saves on blur via onDone.
 * When `enterSaves` is set (mindmap boards), plain Enter commits and modifier+Enter inserts a line
 * break — this keeps mindmap branching a keyboard-only flow.
 */
export function NodeTextEditor({
  node,
  baseStyle,
  align,
  onAlign,
  onDone,
  enterSaves = false
}: {
  node: CanvasNode
  baseStyle: CSSProperties
  align: CanvasAlign
  onAlign: (align: CanvasAlign) => void
  onDone: (content: string, text: string) => void
  enterSaves?: boolean
}): JSX.Element {
  const doneRef = useRef(false)
  const editorRef = useRef<Editor | null>(null)
  const enterSavesRef = useRef(enterSaves)
  enterSavesRef.current = enterSaves

  // Fire once — a stray blur during unmount shouldn't trigger a second save/history entry.
  const finish = (): void => {
    const ed = editorRef.current
    if (!ed || doneRef.current) return
    doneRef.current = true
    onDone(ed.getHTML(), ed.getText())
  }

  const editor = useEditor({
    extensions: [
      StarterKit,
      TextStyle,
      Color,
      FontSize,
      Highlight.configure({ multicolor: true })
    ],
    content: node.content || (node.text ? `<p>${escapeHtml(node.text)}</p>` : ''),
    autofocus: 'end',
    editorProps: {
      attributes: { class: 'outline-none' },
      handleKeyDown: (_view, event) => {
        if (!enterSavesRef.current || event.key !== 'Enter') return false
        event.preventDefault()
        // Stop the keystroke from also reaching BoardView's window listener, which would
        // otherwise create a sibling node off the same Enter.
        event.stopPropagation()
        if (event.ctrlKey || event.metaKey || event.shiftKey) {
          editorRef.current?.chain().focus().setHardBreak().run() // modifier+Enter = new line
        } else {
          finish() // plain Enter = save
        }
        return true
      }
    },
    onBlur: () => finish()
  })
  editorRef.current = editor

  function bumpSize(delta: number): void {
    if (!editor) return
    const cur = parseInt(String(editor.getAttributes('textStyle').fontSize || node.fontSize), 10)
    const next = Math.min(48, Math.max(8, (Number.isFinite(cur) ? cur : 14) + delta))
    editor.chain().focus().setFontSize(`${next}px`).run()
  }

  const isActive = (name: string, attrs?: Record<string, unknown>): boolean =>
    !!editor?.isActive(name, attrs)

  return (
    <>
      {editor && (
        <div
          className="absolute -top-9 left-0 z-20 flex items-center gap-0.5 rounded bg-white px-1 py-0.5 text-neutral-600 shadow dark:bg-neutral-800 dark:text-neutral-300"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <TBtn active={isActive('bold')} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold">
            <span className="font-bold">B</span>
          </TBtn>
          <TBtn active={isActive('italic')} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic">
            <span className="italic">I</span>
          </TBtn>
          <TBtn active={isActive('highlight')} onClick={() => editor.chain().focus().toggleHighlight().run()} title="Highlight">
            <span className="rounded bg-yellow-200 px-0.5 dark:text-neutral-900">H</span>
          </TBtn>
          <TBtn onClick={() => bumpSize(-2)} title="Smaller">A−</TBtn>
          <TBtn onClick={() => bumpSize(2)} title="Larger">A+</TBtn>
          <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-600" />
          {TEXT_COLORS.map((c) => (
            <button
              key={c}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => editor.chain().focus().setColor(c).run()}
              className="h-4 w-4 rounded-full border border-neutral-300 dark:border-neutral-600"
              style={{ backgroundColor: c }}
              title="Text color"
            />
          ))}
          <span className="mx-0.5 h-4 w-px bg-neutral-200 dark:bg-neutral-600" />
          <TBtn active={align === 'left'} onClick={() => onAlign('left')} title="Align left">
            ⬅
          </TBtn>
          <TBtn active={align === 'center'} onClick={() => onAlign('center')} title="Align center">
            ↔
          </TBtn>
          <TBtn active={align === 'right'} onClick={() => onAlign('right')} title="Align right">
            ➡
          </TBtn>
        </div>
      )}
      <EditorContent editor={editor} style={baseStyle} className="h-full w-full overflow-hidden p-2" />
    </>
  )
}

function TBtn({
  active,
  onClick,
  title,
  children
}: {
  active?: boolean
  onClick: () => void
  title: string
  children: ReactNode
}): JSX.Element {
  return (
    <button
      // preventDefault on mousedown keeps the editor's selection/focus when clicking the toolbar.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      title={title}
      className={`flex h-5 min-w-5 items-center justify-center rounded px-1 text-xs ${
        active
          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-200'
          : 'hover:bg-neutral-100 dark:hover:bg-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'))
}
