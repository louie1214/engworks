import { app, screen, type BrowserWindow, type Rectangle } from 'electron'
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

interface WindowState {
  width: number
  height: number
  x?: number
  y?: number
  isMaximized?: boolean
}

const DEFAULTS: WindowState = { width: 1280, height: 800 }

function filePath(): string {
  return join(app.getPath('userData'), 'window-state.json')
}

/** True if the saved rect overlaps a connected display — guards against restoring off-screen. */
function isOnScreen(x: number, y: number, width: number, height: number): boolean {
  return screen.getAllDisplays().some((d) => {
    const wa: Rectangle = d.workArea
    return x < wa.x + wa.width && x + width > wa.x && y < wa.y + wa.height && y + height > wa.y
  })
}

/** Load the persisted window size/position (falling back to defaults / dropping off-screen coords). */
export function loadWindowState(): WindowState {
  try {
    const s = JSON.parse(readFileSync(filePath(), 'utf-8')) as WindowState
    const width = Number.isFinite(s.width) ? s.width : DEFAULTS.width
    const height = Number.isFinite(s.height) ? s.height : DEFAULTS.height
    const hasPos = Number.isFinite(s.x) && Number.isFinite(s.y)
    const onScreen = hasPos && isOnScreen(s.x!, s.y!, width, height)
    return {
      width,
      height,
      ...(onScreen ? { x: s.x, y: s.y } : {}),
      isMaximized: !!s.isMaximized
    }
  } catch {
    return { ...DEFAULTS }
  }
}

/** Persist the window's size/position on resize/move/close so it restores next launch. */
export function manageWindowState(win: BrowserWindow): void {
  let timer: ReturnType<typeof setTimeout> | null = null

  const persist = (): void => {
    if (win.isDestroyed() || win.isMinimized()) return
    // getNormalBounds() = the un-maximized bounds, so we restore sensibly after un-maximizing.
    const b = win.getNormalBounds()
    const state: WindowState = { width: b.width, height: b.height, x: b.x, y: b.y, isMaximized: win.isMaximized() }
    try {
      writeFileSync(filePath(), JSON.stringify(state))
    } catch {
      /* best-effort */
    }
  }

  const debounced = (): void => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(persist, 400)
  }

  win.on('resize', debounced)
  win.on('move', debounced)
  win.on('close', persist)
}
