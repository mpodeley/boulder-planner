import { memo, useEffect, useRef, useState } from 'react'
import { useStore } from '../store/projectStore'
import { LIMB_LABEL, type Limb } from '../core/types'
import { holdColorCss } from '../scene/holdColors'
import { poseAt } from '../moves/replay'
import type { SceneController } from '../scene/SceneController'

const LIMBS: Limb[] = ['LH', 'RH', 'LF', 'RF']

export const MovesPanel = memo(function MovesPanel({
  controller,
}: {
  controller: SceneController | null
}) {
  const project = useStore((s) => s.project)
  const draftContacts = useStore((s) => s.draftContacts)
  const selectedMoveId = useStore((s) => s.selectedMoveId)

  const contactOf = (limb: Limb) => draftContacts.find((c) => c.limb === limb)?.holdId ?? ''

  // ---- replay ----
  const [playing, setPlaying] = useState(false)
  const [t, setT] = useState(0)
  const rafRef = useRef(0)
  const lastTs = useRef(0)
  const SECONDS_PER_MOVE = 1.2

  const applyT = (val: number) => {
    setT(val)
    const pose = poseAt(project.moves, val)
    if (pose && controller) controller.applyPose(pose)
  }

  useEffect(() => {
    if (!playing || !controller) return
    controller.paused = true
    lastTs.current = 0
    const tick = (ts: number) => {
      if (!lastTs.current) lastTs.current = ts
      const dt = (ts - lastTs.current) / 1000
      lastTs.current = ts
      setT((prev) => {
        const next = prev + dt / SECONDS_PER_MOVE
        const max = project.moves.length - 1
        if (next >= max) {
          const pose = poseAt(project.moves, max)
          if (pose) controller.applyPose(pose)
          setPlaying(false)
          return max
        }
        const pose = poseAt(project.moves, next)
        if (pose) controller.applyPose(pose)
        return next
      })
      rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafRef.current)
      if (controller) controller.paused = false
    }
  }, [playing, controller, project.moves])

  const canReplay = project.moves.length >= 2

  return (
    <div className="sidebar right">
      <div className="section">
        <h2>Contacto de extremidades</h2>
        <div className="stack">
          {LIMBS.map((limb) => (
            <label key={limb} className="row spread">
              <span>{LIMB_LABEL[limb]}</span>
              <select
                value={contactOf(limb)}
                onChange={(e) => useStore.getState().setContact(limb, e.target.value || null)}
              >
                <option value="">— libre —</option>
                {project.holds.map((h, i) => (
                  <option key={h.id} value={h.id}>
                    Presa {i + 1} ({h.type})
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <div className="hint">
          También podés arrastrar manos/pies a las presas con la herramienta 🧍.
        </div>
      </div>

      <div className="section">
        <div className="row">
          <button
            style={{ flex: 1 }}
            onClick={() => {
              if (!controller) return
              useStore.getState().addMove(controller.capturePose())
            }}
          >
            📸 Capturar toma
          </button>
          <button className="ghost" onClick={() => controller?.resetAvatar()} title="Pose neutra">
            ↺
          </button>
        </div>
      </div>

      <div className="section">
        <h2>Tomas ({project.moves.length})</h2>
        {project.moves.length === 0 && <div className="hint">Aún no capturaste ninguna toma.</div>}
        {project.moves.map((m) => (
          <div key={m.id} className={'move' + (m.id === selectedMoveId ? ' selected' : '')}>
            <span
              className="dot"
              style={{ background: m.balance >= 66 ? 'var(--good)' : m.balance >= 33 ? 'var(--accent)' : 'var(--bad)' }}
            />
            <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => controller?.loadMove(m)}>
              <input
                className="name"
                value={m.name}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => useStore.getState().updateMove(m.id, { name: e.target.value })}
                style={{ background: 'transparent', border: 'none', padding: 0, width: '100%' }}
              />
              <div className="meta">
                equilibrio {m.balance}
                {m.barnDoor ? ' · barn-door' : ''} ·{' '}
                {m.contacts.map((c) => (
                  <span key={c.limb}>
                    <span
                      className="swatch"
                      style={{
                        width: 8,
                        height: 8,
                        background: holdColorCss(
                          project.holds.find((h) => h.id === c.holdId)?.type ?? 'foot',
                        ),
                      }}
                    />
                    {c.limb}{' '}
                  </span>
                ))}
              </div>
            </div>
            <div className="stack" style={{ gap: 2 }}>
              <button className="ghost" onClick={() => useStore.getState().reorderMove(m.id, -1)}>
                ▲
              </button>
              <button className="ghost" onClick={() => useStore.getState().reorderMove(m.id, 1)}>
                ▼
              </button>
            </div>
            <button className="ghost" onClick={() => useStore.getState().removeMove(m.id)}>
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="section">
        <h2>Replay</h2>
        <div className="row">
          <button disabled={!canReplay} onClick={() => setPlaying((p) => !p)} style={{ flex: 1 }}>
            {playing ? '⏸️ Pausa' : '▶️ Reproducir'}
          </button>
          <button
            className="ghost"
            disabled={!canReplay}
            onClick={() => {
              setPlaying(false)
              applyT(0)
            }}
          >
            ⏮️
          </button>
        </div>
        <input
          className="range"
          type="range"
          min={0}
          max={Math.max(0, project.moves.length - 1)}
          step={0.01}
          value={t}
          disabled={!canReplay}
          onChange={(e) => {
            setPlaying(false)
            if (controller) controller.paused = true
            applyT(Number(e.target.value))
          }}
          onMouseUp={() => controller && (controller.paused = false)}
        />
        {!canReplay && <div className="hint">Capturá al menos 2 tomas para reproducir.</div>}
      </div>
    </div>
  )
})
