import type { HoldType } from '../core/types'

// Color por tipo de hold (compartido entre escena y UI).
export const HOLD_COLORS: Record<HoldType, number> = {
  jug: 0x49e06b, // verde: fácil
  crimp: 0xff5a5a, // rojo: regleta
  sloper: 0xffb84f, // naranja
  pinch: 0xb06cff, // violeta
  pocket: 0x4fc3ff, // celeste
  foot: 0x9aa3b2, // gris: pie
}

export const holdColorCss = (t: HoldType): string =>
  '#' + HOLD_COLORS[t].toString(16).padStart(6, '0')
