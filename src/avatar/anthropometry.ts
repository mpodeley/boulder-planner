import type { JointName } from '../core/types'

// Longitudes de segmento como fracción de la estatura (Drillis & Contini) y
// fracciones de masa lumped por articulación (derivadas de Dempster). Las masas
// se normalizan al construir el avatar, así que importan los valores relativos.

export interface SegmentLengths {
  head: number // cuello -> cabeza
  neck: number // pecho -> cuello
  trunk: number // pelvis -> pecho
  shoulderHalf: number // medio ancho de hombros
  hipHalf: number // medio ancho de caderas
  upperArm: number // hombro -> codo
  foreArm: number // codo -> muñeca
  thigh: number // cadera -> rodilla
  shank: number // rodilla -> tobillo
}

// En metros, dado el alto del escalador.
export function segmentLengths(heightM: number): SegmentLengths {
  const H = heightM
  return {
    head: 0.13 * H,
    neck: 0.05 * H,
    trunk: 0.3 * H,
    shoulderHalf: 0.13 * H,
    hipHalf: 0.095 * H,
    upperArm: 0.186 * H,
    foreArm: 0.16 * H, // antebrazo + mano (la muñeca es el efector)
    thigh: 0.245 * H,
    shank: 0.25 * H, // pierna + pie
  }
}

// Masa relativa por articulación (lumped). Se normaliza luego.
export const MASS_FRACTION: Record<JointName, number> = {
  head: 0.08,
  neck: 0.0,
  chest: 0.3,
  pelvis: 0.22,
  shoulderL: 0.02,
  shoulderR: 0.02,
  elbowL: 0.02,
  elbowR: 0.02,
  wristL: 0.015,
  wristR: 0.015,
  hipL: 0.015,
  hipR: 0.015,
  kneeL: 0.07,
  kneeR: 0.07,
  ankleL: 0.06,
  ankleR: 0.06,
}
