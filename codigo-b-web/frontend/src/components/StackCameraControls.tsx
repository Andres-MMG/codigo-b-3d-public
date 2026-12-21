import type { FC } from 'react'
import { STACK_CAMERA, type Camera } from '../lib/volumeProjection'

interface StackCameraControlsProps {
  camera: Camera
  onCamera: (next: Camera) => void
}

const LATERAL_YAW = -Math.PI / 2 + 0.12

const preset = (camera: Camera, view: 'Frente' | 'Lateral' | 'Perspectiva'): Camera => {
  if (view === 'Perspectiva') return { ...camera, yaw: STACK_CAMERA.yaw, pitch: STACK_CAMERA.pitch, offset: 0, orthographic: false }
  return { ...camera, yaw: view === 'Frente' ? 0 : LATERAL_YAW, pitch: 0, offset: 0, orthographic: false }
}

const StackCameraControls: FC<StackCameraControlsProps> = ({ camera, onCamera }) => {
  const views = ['Frente', 'Lateral', 'Perspectiva'] as const
  const sliders = [
    ['spacing', 'Separación', 3.8, 7.5],
    ['opacity', 'Opacidad', 0.05, 1],
    ['zoom', 'Zoom', 0.35, 3],
  ] as const

  return (
    <details className="v-tools">
      <summary>Vista 3D · Perspectiva, separación y opacidad</summary>
      <div className="v-bar">
        <div className="v-presets">
          {views.map(view => {
            const next = preset(camera, view)
            return <button key={view} onClick={() => onCamera(next)} aria-pressed={camera.yaw === next.yaw && camera.pitch === next.pitch}>{view}</button>
          })}
        </div>
        {sliders.map(([id, label, min, max]) => <label key={id}>{label}
          <input type="range" min={min} max={max} step="0.05" value={camera[id]} onChange={event => onCamera({ ...camera, [id]: +event.target.value })} />
        </label>)}
      </div>
    </details>
  )
}

export default StackCameraControls
