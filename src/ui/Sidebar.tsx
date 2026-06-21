import { memo, useRef } from 'react'
import { useStore } from '../store/projectStore'
import { HOLD_TYPES, pixelsPerMeter, type HoldType } from '../core/types'
import { holdColorCss } from '../scene/holdColors'
import { exportProject, importProject } from '../store/persistence'

const HOLD_LABEL: Record<HoldType, string> = {
  jug: 'Agarre (jug)',
  crimp: 'Regleta',
  sloper: 'Romo (sloper)',
  pinch: 'Pinza',
  pocket: 'Bidedo',
  foot: 'Pie',
}

function readImage(file: File): Promise<{ dataUrl: string; w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = reader.result as string
      const img = new Image()
      img.onload = () => resolve({ dataUrl, w: img.naturalWidth, h: img.naturalHeight })
      img.onerror = reject
      img.src = dataUrl
    }
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}

export const Sidebar = memo(function Sidebar() {
  const project = useStore((s) => s.project)
  const newHoldType = useStore((s) => s.newHoldType)
  const selectedHoldId = useStore((s) => s.selectedHoldId)
  const fileRef = useRef<HTMLInputElement>(null)
  const importRef = useRef<HTMLInputElement>(null)

  const selectedHold = project.holds.find((h) => h.id === selectedHoldId)
  const ppm = pixelsPerMeter(project.scale)
  const scaleSet = !!(project.scale.p1 && project.scale.p2)

  return (
    <div className="sidebar">
      <div className="section">
        <input
          value={project.name}
          onChange={(e) => useStore.getState().setName(e.target.value)}
          style={{ width: '100%', fontSize: 16, fontWeight: 700 }}
        />
      </div>

      <div className="section">
        <h2>Foto del boulder</h2>
        <button onClick={() => fileRef.current?.click()} style={{ width: '100%' }}>
          {project.imageDataUrl ? '🖼️ Cambiar foto' : '📷 Subir foto'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          hidden
          onChange={async (e) => {
            const file = e.target.files?.[0]
            if (!file) return
            const { dataUrl, w, h } = await readImage(file)
            useStore.getState().setImage(dataUrl, w, h)
          }}
        />
      </div>

      <div className="section">
        <h2>Escala</h2>
        <div className="row">
          <span>Distancia real:</span>
          <input
            type="number"
            step="0.05"
            min="0.1"
            value={project.scale.meters}
            onChange={(e) => useStore.getState().setScaleMeters(Number(e.target.value) || 1)}
          />
          <span>m</span>
        </div>
        <div className="hint">
          {scaleSet
            ? `≈ ${ppm.toFixed(0)} px/m. Usá la herramienta 📏 para recolocar los puntos.`
            : 'Elegí 📏 y marcá dos puntos de distancia conocida, luego ajustá los metros.'}
        </div>
      </div>

      <div className="section">
        <h2>Escalador</h2>
        <div className="stack">
          <label className="row spread">
            Altura
            <span>
              <input
                type="number"
                step="0.01"
                value={project.skeleton.heightM}
                onChange={(e) => useStore.getState().setSkeleton({ heightM: Number(e.target.value) || 1.75 })}
              />{' '}
              m
            </span>
          </label>
          <label className="row spread">
            Peso
            <span>
              <input
                type="number"
                step="1"
                value={project.skeleton.massKg}
                onChange={(e) => useStore.getState().setSkeleton({ massKg: Number(e.target.value) || 70 })}
              />{' '}
              kg
            </span>
          </label>
        </div>
      </div>

      <div className="section">
        <h2>Tipo de presa nueva</h2>
        <div className="stack">
          {HOLD_TYPES.map((t) => (
            <button
              key={t}
              className={newHoldType === t ? 'active' : 'ghost'}
              onClick={() => useStore.getState().setNewHoldType(t)}
              style={{ textAlign: 'left' }}
            >
              <span className="swatch" style={{ background: holdColorCss(t) }} />
              {HOLD_LABEL[t]}
            </button>
          ))}
        </div>
      </div>

      {selectedHold && (
        <div className="section">
          <h2>Presa seleccionada</h2>
          <select
            value={selectedHold.type}
            onChange={(e) =>
              useStore.getState().updateHold(selectedHold.id, { type: e.target.value as HoldType })
            }
            style={{ width: '100%', marginBottom: 6 }}
          >
            {HOLD_TYPES.map((t) => (
              <option key={t} value={t}>
                {HOLD_LABEL[t]}
              </option>
            ))}
          </select>
          <button
            className="ghost"
            style={{ width: '100%' }}
            onClick={() => useStore.getState().removeHold(selectedHold.id)}
          >
            🗑️ Borrar presa
          </button>
        </div>
      )}

      <div className="section">
        <h2>Proyecto</h2>
        <div className="stack">
          <button
            onClick={() => {
              const blob = new Blob([exportProject(useStore.getState().project)], {
                type: 'application/json',
              })
              const a = document.createElement('a')
              a.href = URL.createObjectURL(blob)
              a.download = `${project.name || 'boulder'}.json`
              a.click()
              URL.revokeObjectURL(a.href)
            }}
          >
            ⬇️ Exportar JSON
          </button>
          <button onClick={() => importRef.current?.click()}>⬆️ Importar JSON</button>
          <input
            ref={importRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0]
              if (!file) return
              try {
                useStore.getState().loadProject(importProject(await file.text()))
              } catch (err) {
                alert('No se pudo importar: ' + (err as Error).message)
              }
            }}
          />
          <button
            className="ghost"
            onClick={() => {
              if (confirm('¿Empezar un proyecto nuevo? Se perderá lo no exportado.')) {
                useStore.getState().newProject()
              }
            }}
          >
            ✨ Nuevo proyecto
          </button>
        </div>
      </div>
    </div>
  )
})
