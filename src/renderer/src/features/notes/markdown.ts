import TurndownService from 'turndown'

/** Convert the note editor's HTML to Markdown (headings, lists, checklists, code, links, etc.). */
export function noteHtmlToMarkdown(html: string): string {
  const td = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    emDelimiter: '*'
  })

  // TipTap checklists → GitHub-style task list items.
  td.addRule('taskItem', {
    filter: (node) => node.nodeName === 'LI' && node.getAttribute('data-type') === 'taskItem',
    replacement: (content, node) => {
      const checked = (node as HTMLElement).getAttribute('data-checked') === 'true'
      return `- [${checked ? 'x' : ' '}] ${content.trim().replace(/\n+/g, ' ')}\n`
    }
  })

  // Embedded (base64) images would dump a huge data URL into the Markdown — use a short placeholder.
  td.addRule('embeddedImage', {
    filter: (node) => node.nodeName === 'IMG' && (node.getAttribute('src') || '').startsWith('data:'),
    replacement: (_content, node) => `![${(node as HTMLElement).getAttribute('alt') || 'image'}](embedded-image)`
  })

  return td.turndown(html).trim()
}
