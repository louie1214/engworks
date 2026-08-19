import { Extension } from '@tiptap/core'

/**
 * Tab / Shift-Tab that stays inside the editor and indents whole lines:
 * - In a list, Tab nests items and Shift-Tab lifts them (works across a multi-item selection).
 * - Otherwise Tab prepends a tab to EVERY selected block (or inserts one at the cursor when there's
 *   no selection); Shift-Tab removes one leading tab from each. This fixes a multi-line selection
 *   being replaced by a single tab.
 * Every branch returns true so the browser's default focus traversal is suppressed.
 */
export const TabIndent = Extension.create({
  name: 'tabIndent',

  addKeyboardShortcuts() {
    const editor = this.editor

    const indent = (outdent: boolean): boolean =>
      editor
        .chain()
        .focus()
        .command(({ state, tr, dispatch }) => {
          const { from, to, empty } = state.selection
          // Plain cursor + Tab: just insert a tab where the caret is.
          if (empty && !outdent) {
            if (dispatch) tr.insertText('\t', from)
            return true
          }
          // Start-of-content position of each textblock touched by the selection.
          const positions: number[] = []
          state.doc.nodesBetween(from, to, (node, pos) => {
            if (node.isTextblock) positions.push(pos + 1)
          })
          if (positions.length === 0) positions.push(state.selection.$from.start())
          if (!dispatch) return true
          // Apply high→low so earlier positions stay valid as the doc changes.
          for (const pos of positions.sort((a, b) => b - a)) {
            if (outdent) {
              const after = tr.doc.resolve(pos).nodeAfter
              if (after?.isText && after.text?.[0] === '\t') tr.delete(pos, pos + 1)
            } else {
              tr.insertText('\t', pos)
            }
          }
          return true
        })
        .run()

    return {
      Tab: () => {
        if (editor.can().sinkListItem('listItem')) return editor.chain().focus().sinkListItem('listItem').run()
        if (editor.can().sinkListItem('taskItem')) return editor.chain().focus().sinkListItem('taskItem').run()
        return indent(false)
      },
      'Shift-Tab': () => {
        if (editor.can().liftListItem('listItem')) return editor.chain().focus().liftListItem('listItem').run()
        if (editor.can().liftListItem('taskItem')) return editor.chain().focus().liftListItem('taskItem').run()
        return indent(true)
      }
    }
  }
})
