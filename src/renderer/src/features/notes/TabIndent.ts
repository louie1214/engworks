import { Extension } from '@tiptap/core'

/**
 * Makes Tab / Shift-Tab work inside the editor instead of moving focus out of it:
 * - In a bullet/ordered/task list, Tab nests the item and Shift-Tab lifts it.
 * - Elsewhere, Tab inserts a tab character (rendered with tab-size in the editor CSS).
 * Every branch returns true so the browser's default focus traversal is suppressed.
 */
export const TabIndent = Extension.create({
  name: 'tabIndent',

  addKeyboardShortcuts() {
    const editor = this.editor
    return {
      Tab: () => {
        if (editor.can().sinkListItem('listItem')) return editor.chain().focus().sinkListItem('listItem').run()
        if (editor.can().sinkListItem('taskItem')) return editor.chain().focus().sinkListItem('taskItem').run()
        return editor.chain().focus().insertContent('\t').run()
      },
      'Shift-Tab': () => {
        if (editor.can().liftListItem('listItem')) return editor.chain().focus().liftListItem('listItem').run()
        if (editor.can().liftListItem('taskItem')) return editor.chain().focus().liftListItem('taskItem').run()
        return true
      }
    }
  }
})
