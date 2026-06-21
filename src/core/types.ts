import type { Vec2 } from './vec'

// --- Esqueleto ---------------------------------------------------------------
// Nombres de articulaciones (partículas del solver). Orden estable: se usa para
// serializar poses.
export const JOINTS = [
  'head',
  'neck',
  'chest',
  'pelvis',
  'shoulderL',
  'shoulderR',
  'elbowL',
  'elbowR',
  'wristL',
  'wristR',
  'hipL',
  'hipR',
  'kneeL',
  'kneeR',
  'ankleL',
  'ankleR',
] as const
export type JointName = (typeof JOINTS)[number]

// Las cuatro extremidades que se fijan a holds.
export type Limb = 'LH' | 'RH' | 'LF' | 'RF'
export const LIMB_JOINT: Record<Limb, JointName> = {
  LH: 'wristL',
  RH: 'wristR',
  LF: 'ankleL',
  RF: 'ankleR',
}
export const LIMB_LABEL: Record<Limb, string> = {
  LH: 'Mano izq.',
  RH: 'Mano der.',
  LF: 'Pie izq.',
  RF: 'Pie der.',
}

// --- Holds -------------------------------------------------------------------
export type HoldType = 'jug' | 'crimp' | 'sloper' | 'pinch' | 'pocket' | 'foot'
export const HOLD_TYPES: HoldType[] = ['jug', 'crimp', 'sloper', 'pinch', 'pocket', 'foot']

export interface Hold {
  id: string
  pos: Vec2 // coordenadas de mundo (px de la imagen, +y hacia arriba)
  type: HoldType
  label?: string
}

// --- Escala ------------------------------------------------------------------
export interface Scale {
  p1: Vec2 | null
  p2: Vec2 | null
  meters: number // distancia real entre p1 y p2
}

// --- Pose y tomas ------------------------------------------------------------
export type Pose = Record<JointName, Vec2>

export interface Contact {
  limb: Limb
  holdId: string
}

export interface Move {
  id: string
  name: string
  contacts: Contact[]
  pose: Pose
  com: Vec2
  balance: number // 0..100
  barnDoor: boolean
}

// --- Configuración del escalador --------------------------------------------
export interface SkeletonConfig {
  heightM: number
  massKg: number
}

// --- Proyecto ----------------------------------------------------------------
export interface Project {
  id: string
  name: string
  imageDataUrl: string | null
  imageWidth: number
  imageHeight: number
  scale: Scale
  holds: Hold[]
  moves: Move[]
  skeleton: SkeletonConfig
}

export function emptyProject(id: string): Project {
  return {
    id,
    name: 'Boulder sin título',
    imageDataUrl: null,
    imageWidth: 0,
    imageHeight: 0,
    scale: { p1: null, p2: null, meters: 1 },
    holds: [],
    moves: [],
    skeleton: { heightM: 1.75, massKg: 70 },
  }
}

export function pixelsPerMeter(scale: Scale, fallback = 100): number {
  if (!scale.p1 || !scale.p2 || scale.meters <= 0) return fallback
  const dx = scale.p1.x - scale.p2.x
  const dy = scale.p1.y - scale.p2.y
  const px = Math.hypot(dx, dy)
  return px > 1e-6 ? px / scale.meters : fallback
}
