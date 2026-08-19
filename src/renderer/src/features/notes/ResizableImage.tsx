import Image from '@tiptap/extension-image'
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react'

/**
 * @tiptap/extension-image plus a stored `width` and an in-editor drag handle to resize.
 * The width is rendered as the img's `width` attribute, so it round-trips through getHTML() and
 * shows at the chosen size in the static (.rich-content) display too.
 */
export const ResizableImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: null,
        parseHTML: (el) => el.getAttribute('width') || (el as HTMLElement).style.width || null,
        renderHTML: (attrs) => (attrs.width ? { width: attrs.width } : {})
      }
    }
  },
  addNodeView() {
    return ReactNodeViewRenderer(ResizableImageView)
  }
})

function ResizableImageView({ node, updateAttributes, selected }: NodeViewProps): JSX.Element {
  function startResize(e: React.PointerEvent<HTMLElement>): void {
    e.preventDefault()
    e.stopPropagation()
    const img = (e.currentTarget.parentElement?.querySelector('img') as HTMLImageElement | null) ?? null
    const startX = e.clientX
    const startWidth = img?.offsetWidth ?? 0
    const onMove = (ev: PointerEvent): void => {
      const w = Math.max(40, startWidth + (ev.clientX - startX))
      updateAttributes({ width: String(Math.round(w)) })
    }
    const onUp = (): void => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  return (
    <NodeViewWrapper
      className="resizable-image"
      style={{ display: 'inline-block', position: 'relative', lineHeight: 0 }}
    >
      <img
        src={node.attrs.src}
        alt={node.attrs.alt ?? ''}
        width={node.attrs.width ?? undefined}
        draggable={false}
        className={`max-w-full rounded ${selected ? 'outline outline-2 outline-indigo-400' : ''}`}
      />
      {selected && (
        <span
          onPointerDown={startResize}
          title="Drag to resize"
          className="absolute -bottom-1 -right-1 h-3.5 w-3.5 cursor-nwse-resize rounded-sm border border-white bg-indigo-500 shadow"
        />
      )}
    </NodeViewWrapper>
  )
}
