import { useEffect, useRef } from 'react'
import { SceneController, type BalanceInfo } from './SceneController'

interface Props {
  onReady: (controller: SceneController) => void
  onBalance: (info: BalanceInfo) => void
}

export function SceneCanvas({ onReady, onBalance }: Props) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!ref.current) return
    const controller = new SceneController(ref.current)
    controller.onBalance = onBalance
    onReady(controller)
    return () => controller.dispose()
    // se monta una sola vez; los callbacks son estables vía refs en App
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <div ref={ref} style={{ position: 'absolute', inset: 0 }} />
}
