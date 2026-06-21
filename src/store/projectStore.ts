import { create } from 'zustand'
import type { Vec2 } from '../core/vec'
import {
  emptyProject,
  type Contact,
  type Hold,
  type HoldType,
  type Limb,
  type Move,
  type Project,
  type SkeletonConfig,
} from '../core/types'
import { saveProject } from './persistence'

export type Tool = 'pan' | 'scale' | 'hold' | 'pose'

function uid(): string {
  return crypto.randomUUID()
}

// Autosave con debounce: cada mutación agenda un guardado a IndexedDB.
let saveTimer: ReturnType<typeof setTimeout> | null = null
function scheduleSave(project: Project): void {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => void saveProject(project), 400)
}

interface State {
  project: Project
  tool: Tool
  selectedHoldId: string | null
  selectedMoveId: string | null
  newHoldType: HoldType
  // Estado de trabajo: qué extremidad está fijada a qué hold ahora mismo.
  draftContacts: Contact[]

  // proyecto
  newProject: () => void
  loadProject: (p: Project) => void
  setName: (name: string) => void
  setImage: (dataUrl: string, w: number, h: number) => void
  setSkeleton: (cfg: Partial<SkeletonConfig>) => void

  // herramienta
  setTool: (t: Tool) => void

  // escala
  setScalePoint: (which: 'p1' | 'p2', pos: Vec2 | null) => void
  setScaleMeters: (m: number) => void

  // holds
  addHold: (pos: Vec2, type?: HoldType) => string
  updateHold: (id: string, patch: Partial<Hold>) => void
  removeHold: (id: string) => void
  selectHold: (id: string | null) => void
  setNewHoldType: (t: HoldType) => void

  // contactos en curso
  setContact: (limb: Limb, holdId: string | null) => void
  clearContacts: () => void

  // tomas
  addMove: (move: Omit<Move, 'id' | 'name'> & { name?: string }) => string
  updateMove: (id: string, patch: Partial<Move>) => void
  removeMove: (id: string) => void
  reorderMove: (id: string, dir: -1 | 1) => void
  selectMove: (id: string | null) => void
}

export const useStore = create<State>((set, get) => {
  const commit = (project: Project) => {
    scheduleSave(project)
    set({ project })
  }

  return {
    project: emptyProject(uid()),
    tool: 'pan',
    selectedHoldId: null,
    selectedMoveId: null,
    newHoldType: 'jug',
    draftContacts: [],

    newProject: () =>
      set({
        project: emptyProject(uid()),
        selectedHoldId: null,
        selectedMoveId: null,
        draftContacts: [],
        tool: 'pan',
      }),

    loadProject: (p) =>
      set({ project: p, selectedHoldId: null, selectedMoveId: null, draftContacts: [] }),

    setName: (name) => commit({ ...get().project, name }),

    setImage: (dataUrl, w, h) =>
      commit({ ...get().project, imageDataUrl: dataUrl, imageWidth: w, imageHeight: h }),

    setSkeleton: (cfg) =>
      commit({ ...get().project, skeleton: { ...get().project.skeleton, ...cfg } }),

    setTool: (tool) => set({ tool }),

    setScalePoint: (which, pos) =>
      commit({ ...get().project, scale: { ...get().project.scale, [which]: pos } }),

    setScaleMeters: (meters) =>
      commit({ ...get().project, scale: { ...get().project.scale, meters } }),

    addHold: (pos, type = 'jug') => {
      const id = uid()
      const hold: Hold = { id, pos, type }
      commit({ ...get().project, holds: [...get().project.holds, hold] })
      return id
    },

    updateHold: (id, patch) =>
      commit({
        ...get().project,
        holds: get().project.holds.map((h) => (h.id === id ? { ...h, ...patch } : h)),
      }),

    removeHold: (id) => {
      const project = get().project
      commit({
        ...project,
        holds: project.holds.filter((h) => h.id !== id),
        // limpia contactos de tomas que referían a este hold
        moves: project.moves.map((m) => ({
          ...m,
          contacts: m.contacts.filter((c) => c.holdId !== id),
        })),
      })
      set({
        draftContacts: get().draftContacts.filter((c) => c.holdId !== id),
        selectedHoldId: get().selectedHoldId === id ? null : get().selectedHoldId,
      })
    },

    selectHold: (id) => set({ selectedHoldId: id }),

    setNewHoldType: (t) => set({ newHoldType: t }),

    setContact: (limb, holdId) => {
      const others = get().draftContacts.filter((c) => c.limb !== limb)
      set({ draftContacts: holdId ? [...others, { limb, holdId }] : others })
    },

    clearContacts: () => set({ draftContacts: [] }),

    addMove: (move) => {
      const id = uid()
      const project = get().project
      const name = move.name ?? `Toma ${project.moves.length + 1}`
      commit({ ...project, moves: [...project.moves, { ...move, id, name }] })
      set({ selectedMoveId: id })
      return id
    },

    updateMove: (id, patch) =>
      commit({
        ...get().project,
        moves: get().project.moves.map((m) => (m.id === id ? { ...m, ...patch } : m)),
      }),

    removeMove: (id) => {
      commit({ ...get().project, moves: get().project.moves.filter((m) => m.id !== id) })
      if (get().selectedMoveId === id) set({ selectedMoveId: null })
    },

    reorderMove: (id, dir) => {
      const moves = [...get().project.moves]
      const i = moves.findIndex((m) => m.id === id)
      const j = i + dir
      if (i < 0 || j < 0 || j >= moves.length) return
      ;[moves[i], moves[j]] = [moves[j], moves[i]]
      commit({ ...get().project, moves })
    },

    selectMove: (id) => set({ selectedMoveId: id }),
  }
})
