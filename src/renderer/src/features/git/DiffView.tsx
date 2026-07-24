/** Renders a unified-diff patch with basic line coloring. */
export function DiffView({ text }: { text: string }): JSX.Element {
  if (!text.trim()) {
    return <div className="flex h-full items-center justify-center text-sm text-neutral-400">No changes to show.</div>
  }
  const lines = text.split('\n')
  return (
    <div className="min-h-0 flex-1 overflow-auto bg-neutral-50 dark:bg-neutral-900">
      <pre className="w-max min-w-full text-xs leading-relaxed">
        {lines.map((line, i) => {
          let cls = 'text-neutral-600 dark:text-neutral-300'
          if (line.startsWith('+') && !line.startsWith('+++'))
            cls = 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300'
          else if (line.startsWith('-') && !line.startsWith('---'))
            cls = 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-300'
          else if (line.startsWith('@@')) cls = 'text-sky-600 dark:text-sky-400'
          else if (
            line.startsWith('diff ') ||
            line.startsWith('index ') ||
            line.startsWith('+++') ||
            line.startsWith('---')
          )
            cls = 'text-neutral-400'
          return (
            <div key={i} className={`px-3 ${cls}`}>
              {line || ' '}
            </div>
          )
        })}
      </pre>
    </div>
  )
}
