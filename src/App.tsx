import { useEffect, useRef, useState } from 'react'
import { SceneCanvas } from './scene/SceneCanvas'
import type { BalanceInfo, SceneController } from './scene/SceneController'
import { Toolbar } from './ui/Toolbar'
import { Sidebar } from './ui/Sidebar'
import { MovesPanel } from './ui/MovesPanel'
import { StabilityBadge } from './ui/StabilityBadge'
import { useStore } from './store/projectStore'
import { loadLastProject } from './store/persistence'

function App() {
  const [controller, setController] = useState<SceneController | null>(null)
  const [balance, setBalance] = useState<BalanceInfo | null>(null)
  // ref estable para el callback de balance (el canvas se monta una sola vez)
  const balanceRef = useRef(setBalance)
  balanceRef.current = setBalance

  // Cargar el último proyecto guardado al iniciar.
  useEffect(() => {
    loadLastProject().then((p) => {
      if (p) useStore.getState().loadProject(p)
    })
  }, [])

  return (
    <div className="app">
      <Sidebar />
      <div className="viewport">
        <SceneCanvas onReady={setController} onBalance={(b) => balanceRef.current(b)} />
        <Toolbar />
        <StabilityBadge info={balance} />
      </div>
      <MovesPanel controller={controller} />
    </div>
  )
}

export default App
