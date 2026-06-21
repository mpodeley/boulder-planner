import type { BalanceInfo } from '../scene/SceneController'

function color(score: number): string {
  if (score >= 66) return 'var(--good)'
  if (score >= 33) return 'var(--accent)'
  return 'var(--bad)'
}

export function StabilityBadge({ info }: { info: BalanceInfo | null }) {
  const score = info?.score ?? 0
  return (
    <div className="badge">
      <h2>Equilibrio</h2>
      <div className="score" style={{ color: color(score) }}>
        {score}
        <span style={{ fontSize: 14, color: 'var(--text-dim)' }}> / 100</span>
      </div>
      <div className="hint">
        {info?.contactCount ?? 0} contacto(s) · {info?.withinBase ? 'COM sobre apoyo' : 'COM fuera de apoyo'}
      </div>
      {info?.barnDoor && <div className="warn">⚠️ Riesgo de barn-door</div>}
    </div>
  )
}
