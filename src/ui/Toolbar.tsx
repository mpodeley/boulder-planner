import { useStore, type Tool } from '../store/projectStore'

const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: 'pan', label: '✋ Mover', hint: 'Arrastrá para desplazar, rueda para zoom' },
  { id: 'scale', label: '📏 Escala', hint: 'Clic en dos puntos de distancia conocida' },
  { id: 'hold', label: '⭕ Holds', hint: 'Clic para marcar presas' },
  { id: 'pose', label: '🧍 Posar', hint: 'Arrastrá extremidades a las presas' },
]

export function Toolbar() {
  const tool = useStore((s) => s.tool)
  const setTool = useStore((s) => s.setTool)
  const active = TOOLS.find((t) => t.id === tool)

  return (
    <div className="toolbar">
      {TOOLS.map((t) => (
        <button
          key={t.id}
          className={tool === t.id ? 'active' : 'ghost'}
          onClick={() => setTool(t.id)}
          title={t.hint}
        >
          {t.label}
        </button>
      ))}
      <span className="hint" style={{ alignSelf: 'center', margin: '0 6px' }}>
        {active?.hint}
      </span>
    </div>
  )
}
