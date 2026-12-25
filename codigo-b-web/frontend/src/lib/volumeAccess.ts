import type { Camera } from './volumeProjection.ts'

const clamp = (value: number, minimum: number, maximum: number): number => Math.min(Math.max(value, minimum), maximum)

/** Returns the camera change associated with an intentional keyboard command. */
export function cameraForKey(camera: Camera, key: string, reset: Camera): Camera | undefined {
  switch (key) {
    case 'ArrowLeft': return { ...camera, yaw: camera.yaw - 0.1 }
    case 'ArrowRight': return { ...camera, yaw: camera.yaw + 0.1 }
    case 'ArrowUp': return { ...camera, pitch: clamp(camera.pitch - 0.1, -1.35, 1.35) }
    case 'ArrowDown': return { ...camera, pitch: clamp(camera.pitch + 0.1, -1.35, 1.35) }
    case '+':
    case '=': return { ...camera, zoom: clamp(camera.zoom * 1.1, 0.35, 3) }
    case '-':
    case '_': return { ...camera, zoom: clamp(camera.zoom * 0.9, 0.35, 3) }
    case 'Home': return reset
    default: return undefined
  }
}

/** A compact live-region description for keyboard camera adjustments. */
export function cameraStatus(camera: Camera): string {
  const yaw = Math.round(camera.yaw * 180 / Math.PI)
  const pitch = Math.round(camera.pitch * 180 / Math.PI)
  return `Vista 3D: giro ${yaw} grados, inclinación ${pitch} grados, zoom ${Math.round(camera.zoom * 100)} %.`
}