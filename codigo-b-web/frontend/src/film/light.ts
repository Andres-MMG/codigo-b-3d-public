// The artwork never moves. Each warm pixel belongs to one of 64 fixed bands.
// Cycle the palette rather than recomputing the geometry or recoloring the text.
export function cyclePalette(pixels: Uint8ClampedArray, width: number, scene: number) {
  const bands: number[][] = Array.from({ length: 64 }, () => [])
  const weight = new Uint8Array(pixels.length / 4)
  const height = weight.length / width
  for (let p = 0; p < weight.length; p++) {
    const r = pixels[p * 4], g = pixels[p * 4 + 1], b = pixels[p * 4 + 2]
    const x = (p % width) / width, y = Math.floor(p / width) / height
    if (r < 80 || r - b < 36 || g < 54) continue
    // Vertical light on the threshold, rays over the ridge, candlelight on paper.
    const path = scene === 0 ? y * 2.8 + Math.abs(x - .775) * 6 :
      scene === 1 ? Math.hypot((x - .62) * 1.78, y - .32) * 4 : x * 2.8 + y * 1.2
    const phase = path + .09 * Math.sin(20 * x + 5 * y) + .09 * Math.cos(23 * y)
    bands[Math.floor(phase * 64) & 63].push(p)
    weight[p] = Math.min(140, (r - b) * .85, (r - 78) * 1.4)
  }
  const palette = Array.from({ length: 64 }, (_, i) => {
    const light = (.5 + .5 * Math.cos(i * Math.PI / 32)) ** 3
    return [255, 140 + light * 88, 62 + light * 104, .04 + light * .84]
  })
  return (layer: Uint8ClampedArray, step: number) => {
    for (let i = 0; i < bands.length; i++) {
      const [r, g, b, alpha] = palette[(i + step) & 63]
      for (const p of bands[i]) {
        layer[p * 4] = r
        layer[p * 4 + 1] = g
        layer[p * 4 + 2] = b
        layer[p * 4 + 3] = weight[p] * alpha
      }
    }
  }
}
