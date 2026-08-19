import { useState } from 'react'
import type { Editor } from '@tiptap/react'
import type { ReactNode } from 'react'
import { PromptDialog } from '../../components/PromptDialog'
import { noteHtmlToMarkdown } from './markdown'

const HIGHLIGHT_COLORS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa']

const FONT_SIZES = [
  { label: 'Small', value: '12px' },
  { label: 'Normal', value: '' },
  { label: 'Large', value: '20px' },
  { label: 'Huge', value: '28px' }
]

/** Formatting toolbar for the note editor. */
export function NoteToolbar({ editor }: { editor: Editor | null }): JSX.Element | null {
  const [showLink, setShowLink] = useState(false)
  const [copiedMd, setCopiedMd] = useState(false)
  if (!editor) return null

  async function copyMarkdown(): Promise<void> {
    await navigator.clipboard.writeText(noteHtmlToMarkdown(editor!.getHTML()))
    setCopiedMd(true)
    setTimeout(() => setCopiedMd(false), 1500)
  }

  const linkActive = editor.isActive('link')
  const currentHref = (editor.getAttributes('link').href as string) || 'https://'
  const currentSize = (editor.getAttributes('textStyle').fontSize as string) || ''

  function applyLink(url: string): void {
    editor!.chain().focus().extendMarkRange('link').setLink({ href: url }).run()
  }

  function removeLink(): void {
    editor!.chain().focus().extendMarkRange('link').unsetLink().run()
  }

  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-neutral-200 px-6 py-2 dark:border-neutral-800">
      <Btn onClick={() => editor.chain().focus().toggleBold().run()} active={editor.isActive('bold')} label="Bold">
        <span className="font-bold">B</span>
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleItalic().run()} active={editor.isActive('italic')} label="Italic">
        <span className="italic">I</span>
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleStrike().run()} active={editor.isActive('strike')} label="Strikethrough">
        <span className="line-through">S</span>
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleCode().run()} active={editor.isActive('code')} label="Inline code">
        <span className="font-mono">{'<>'}</span>
      </Btn>

      <Divider />

      {/* Text color */}
      <label
        title="Text color"
        className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-neutral-200 dark:hover:bg-neutral-700"
      >
        <span className="text-sm font-semibold underline decoration-2" style={{ textDecorationColor: editor.getAttributes('textStyle').color || 'currentColor' }}>
          A
        </span>
        <input
          type="color"
          className="absolute h-0 w-0 opacity-0"
          value={(editor.getAttributes('textStyle').color as string) || '#000000'}
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
        />
      </label>
      <Btn onClick={() => editor.chain().focus().unsetColor().run()} label="Clear text color">
        <span className="text-xs">A⃠</span>
      </Btn>

      {/* Highlight swatches */}
      {HIGHLIGHT_COLORS.map((c) => (
        <button
          key={c}
          type="button"
          title="Highlight"
          onClick={() => editor.chain().focus().toggleHighlight({ color: c }).run()}
          className={`h-6 w-6 rounded border border-neutral-300 dark:border-neutral-600 ${
            editor.isActive('highlight', { color: c }) ? 'ring-2 ring-indigo-500' : ''
          }`}
          style={{ backgroundColor: c }}
        />
      ))}
      <Btn onClick={() => editor.chain().focus().unsetHighlight().run()} label="Clear highlight">
        <span className="text-xs">✕</span>
      </Btn>

      <Divider />

      {/* Font size */}
      <select
        title="Font size"
        value={currentSize}
        onChange={(e) =>
          e.target.value
            ? editor.chain().focus().setFontSize(e.target.value).run()
            : editor.chain().focus().unsetFontSize().run()
        }
        className="h-7 rounded border border-neutral-300 bg-transparent px-1 text-xs dark:border-neutral-600"
      >
        {FONT_SIZES.map((s) => (
          <option key={s.label} value={s.value}>
            {s.label}
          </option>
        ))}
      </select>

      <Divider />

      <Btn onClick={() => editor.chain().focus().toggleHeading({ level: 1 }).run()} active={editor.isActive('heading', { level: 1 })} label="Heading 1">
        H1
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} active={editor.isActive('heading', { level: 2 })} label="Heading 2">
        H2
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} active={editor.isActive('heading', { level: 3 })} label="Heading 3">
        H3
      </Btn>

      <Divider />

      <Btn onClick={() => editor.chain().focus().toggleBulletList().run()} active={editor.isActive('bulletList')} label="Bullet list">
        •
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleOrderedList().run()} active={editor.isActive('orderedList')} label="Numbered list">
        1.
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleTaskList().run()} active={editor.isActive('taskList')} label="Checklist">
        ☑
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleBlockquote().run()} active={editor.isActive('blockquote')} label="Quote">
        ❝
      </Btn>
      <Btn onClick={() => editor.chain().focus().toggleCodeBlock().run()} active={editor.isActive('codeBlock')} label="Code block">
        {'{ }'}
      </Btn>

      <Divider />

      {/* Alignment */}
      <Btn onClick={() => editor.chain().focus().setTextAlign('left').run()} active={editor.isActive({ textAlign: 'left' })} label="Align left">
        ⯇
      </Btn>
      <Btn onClick={() => editor.chain().focus().setTextAlign('center').run()} active={editor.isActive({ textAlign: 'center' })} label="Align center">
        ≡
      </Btn>
      <Btn onClick={() => editor.chain().focus().setTextAlign('right').run()} active={editor.isActive({ textAlign: 'right' })} label="Align right">
        ⯈
      </Btn>

      <Divider />

      <Btn onClick={() => setShowLink(true)} active={linkActive} label="Add / edit link">
        🔗
      </Btn>
      {linkActive && (
        <Btn onClick={removeLink} label="Remove link">
          <span className="text-xs">🔗✕</span>
        </Btn>
      )}

      <Divider />

      <Btn onClick={() => editor.chain().focus().undo().run()} disabled={!editor.can().undo()} label="Undo">
        ↶
      </Btn>
      <Btn onClick={() => editor.chain().focus().redo().run()} disabled={!editor.can().redo()} label="Redo">
        ↷
      </Btn>

      <Divider />

      <Btn onClick={copyMarkdown} active={copiedMd} label="Copy note as Markdown">
        <span className="text-xs font-semibold">{copiedMd ? '✓ MD' : 'MD'}</span>
      </Btn>

      {showLink && (
        <PromptDialog
          title={linkActive ? 'Edit link' : 'Add link'}
          placeholder="https://example.com"
          initialValue={currentHref}
          submitLabel="Apply"
          onSubmit={applyLink}
          onClose={() => setShowLink(false)}
        />
      )}
    </div>
  )
}

function Btn({
  onClick,
  active,
  disabled,
  label,
  children
}: {
  onClick: () => void
  active?: boolean
  disabled?: boolean
  label: string
  children: ReactNode
}): JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`flex h-7 min-w-7 items-center justify-center rounded px-1.5 text-sm transition-colors disabled:opacity-30 ${
        active
          ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-200'
          : 'text-neutral-600 hover:bg-neutral-200 dark:text-neutral-300 dark:hover:bg-neutral-700'
      }`}
    >
      {children}
    </button>
  )
}

function Divider(): JSX.Element {
  return <span className="mx-1 h-5 w-px bg-neutral-200 dark:bg-neutral-700" />
}
