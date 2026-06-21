import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { Project } from '../core/types'

interface BoulderDB extends DBSchema {
  projects: {
    key: string
    value: Project
  }
  meta: {
    key: string
    value: string
  }
}

const DB_NAME = 'boulder-planner'
const LAST_PROJECT_KEY = 'lastProjectId'

let dbPromise: Promise<IDBPDatabase<BoulderDB>> | null = null

function db(): Promise<IDBPDatabase<BoulderDB>> {
  if (!dbPromise) {
    dbPromise = openDB<BoulderDB>(DB_NAME, 1, {
      upgrade(database) {
        database.createObjectStore('projects', { keyPath: 'id' })
        database.createObjectStore('meta')
      },
    })
  }
  return dbPromise
}

export async function saveProject(project: Project): Promise<void> {
  const d = await db()
  await d.put('projects', project)
  await d.put('meta', project.id, LAST_PROJECT_KEY)
}

export async function loadLastProject(): Promise<Project | null> {
  const d = await db()
  const id = await d.get('meta', LAST_PROJECT_KEY)
  if (!id) return null
  return (await d.get('projects', id)) ?? null
}

export async function listProjects(): Promise<Project[]> {
  const d = await db()
  return d.getAll('projects')
}

export async function deleteProject(id: string): Promise<void> {
  const d = await db()
  await d.delete('projects', id)
}

// Export/import a JSON para compartir o respaldar (la foto va como dataURL).
export function exportProject(project: Project): string {
  return JSON.stringify(project, null, 2)
}

export function importProject(json: string): Project {
  const parsed = JSON.parse(json) as Project
  if (!parsed.id || !Array.isArray(parsed.holds) || !Array.isArray(parsed.moves)) {
    throw new Error('JSON de proyecto inválido')
  }
  return parsed
}
