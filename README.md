# Project Tracker

A local-first desktop app (macOS + Windows) for tracking development and network-engineering
projects — tasks, notes, and documents per project. Built to replace an ad-hoc OneNote workflow.

This is the **Phase 0 + Phase 1 MVP**: Projects, Tasks, Notes, and Documents. Time tracking,
dev-project Git/Jira integrations, mindmapping, and sync are planned for later phases (see
`project_idea.md`).

## Stack

- **Electron + TypeScript**, scaffolded with `electron-vite`, packaged with `electron-builder`
- **React 18 + Tailwind CSS** renderer, **TipTap** rich-text notes editor
- **SQLite** (`better-sqlite3`) + **Drizzle ORM**, owned entirely by the main process
- Renderer talks to the DB only through a typed, allow-listed IPC bridge (`window.api`),
  with `contextIsolation` on and `nodeIntegration` off

## Architecture

```
src/
  main/           # Electron main process — owns DB + filesystem
    db/           # schema, client, migrations, per-entity repositories
    services/     # documentStorage (file import/open/remove)
    ipc.ts        # ipcMain.handle handlers → repositories
    index.ts      # app lifecycle, window, runs migrations on startup
  preload/        # contextBridge exposes typed window.api
  shared/         # models + IPC contract shared by main and renderer
  renderer/       # React UI (features/: projects, tasks, notes, documents)
```

Data is stored under Electron's `userData` dir: `project-tracker.sqlite` plus a `documents/`
folder for imported files. Every table uses UUID PKs, `created_at`/`updated_at`, and a
`deleted_at` soft-delete marker so a future sync layer needs no schema rewrite.

## Develop

```bash
npm install
npm run dev          # launch with HMR
npm run typecheck    # tsc for main+preload and renderer
npm run build        # production bundle to out/
npm run dist:mac     # package a .dmg (macOS)
npm run dist:win     # package an NSIS installer (Windows)
```

> **Native module note:** `better-sqlite3` is compiled for Electron's ABI. If you switch Electron
> versions, run `npx electron-builder install-app-deps` to rebuild it.
