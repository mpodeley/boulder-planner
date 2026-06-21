// Vector 2D minimal. Pensado para migrar a 3D: agregar `z` aquí y en las
// operaciones cubre la mayor parte del solver y el render sin tocar la lógica.
export interface Vec2 {
  x: number
  y: number
}

export const vec = (x: number, y: number): Vec2 => ({ x, y })
export const clone = (a: Vec2): Vec2 => ({ x: a.x, y: a.y })
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y })
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y })
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s })
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y
export const len = (a: Vec2): number => Math.hypot(a.x, a.y)
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y)

export const normalize = (a: Vec2): Vec2 => {
  const l = len(a)
  return l > 1e-9 ? { x: a.x / l, y: a.y / l } : { x: 0, y: 0 }
}

export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
})

// Ángulo del vector b->a->c en el vértice a (radianes, 0..PI).
export const angleAt = (a: Vec2, b: Vec2, c: Vec2): number => {
  const u = sub(b, a)
  const v = sub(c, a)
  const cos = dot(u, v) / (len(u) * len(v) + 1e-9)
  return Math.acos(Math.max(-1, Math.min(1, cos)))
}

// Distancia perpendicular del punto p a la recta que pasa por a y b.
// Si a y b coinciden, degenera a la distancia punto-punto.
export const perpDistanceToLine = (p: Vec2, a: Vec2, b: Vec2): number => {
  const ab = sub(b, a)
  const l = len(ab)
  if (l < 1e-9) return dist(p, a)
  const ap = sub(p, a)
  // |ab × ap| / |ab|  (módulo del producto cruz 2D)
  return Math.abs(ab.x * ap.y - ab.y * ap.x) / l
}
