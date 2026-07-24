import { app, shell } from 'electron'
import { copyFile, mkdir, unlink, stat } from 'fs/promises'
import { existsSync } from 'fs'
import { basename, extname, join } from 'path'
import type { Document } from '@shared/models'
import { createDocument, deleteDocument, getDocument } from '../db/documents.repo'

/** Root folder that holds all copied document binaries, under Electron userData. */
function documentsRoot(): string {
  return join(app.getPath('userData'), 'documents')
}

/** The flat folder holding a project's document files: documents/<projectId>. */
function projectDir(projectId: string): string {
  return join(documentsRoot(), projectId)
}

export function absolutePath(relPath: string): string {
  return join(documentsRoot(), relPath)
}

/** Pick a name that doesn't collide in `dir`, appending " (n)" before the extension if needed. */
function uniqueName(dir: string, name: string): string {
  if (!existsSync(join(dir, name))) return name
  const ext = extname(name)
  const base = name.slice(0, name.length - ext.length)
  let i = 2
  while (existsSync(join(dir, `${base} (${i})${ext}`))) i++
  return `${base} (${i})${ext}`
}

/**
 * Copy an external file into the project's flat document folder, keeping its original filename.
 * On a genuine name collision the stored name gets a " (n)" suffix (never a rename to gibberish).
 */
export async function importDocument(projectId: string, sourcePath: string): Promise<Document> {
  const dir = projectDir(projectId)
  await mkdir(dir, { recursive: true })

  const finalName = uniqueName(dir, basename(sourcePath))
  const relPath = join(projectId, finalName)
  const destPath = join(documentsRoot(), relPath)

  await copyFile(sourcePath, destPath)
  const info = await stat(destPath)

  return createDocument({
    projectId,
    fileName: finalName,
    relPath,
    mimeType: extname(finalName).replace('.', ''),
    sizeBytes: info.size
  })
}

/** Open a stored document with the OS default handler. Returns the OS error string, or '' on success. */
export async function openDocument(id: string): Promise<string> {
  const doc = getDocument(id)
  if (!doc) return 'Document not found'
  return shell.openPath(absolutePath(doc.relPath))
}

/** Open a project's document folder in the OS file manager. Returns an error string, or '' on success. */
export async function revealProjectDocuments(projectId: string): Promise<string> {
  const dir = projectDir(projectId)
  await mkdir(dir, { recursive: true })
  return shell.openPath(dir)
}

/** Soft-delete the metadata and remove the backing file (best-effort). */
export async function removeDocument(id: string): Promise<void> {
  const doc = getDocument(id)
  deleteDocument(id)
  if (doc) {
    await unlink(absolutePath(doc.relPath)).catch(() => {
      /* file already gone — ignore */
    })
  }
}
