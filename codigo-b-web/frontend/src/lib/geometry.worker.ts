import { prepareMirrors, strictCoreSize, type GeometrySheet } from './geometryControls.ts'
import { sampleControls, unitSquares, type GeometryUpdate } from './geometryStudy.ts'

const send = (update: GeometryUpdate) => self.postMessage(update)

self.onmessage = (event: MessageEvent<GeometrySheet[]>) => {
  const sample = prepareMirrors(event.data)
  const masks = sample(0)
  const observed = strictCoreSize(masks)
  const squares = unitSquares(masks)
  send({ masks, observed, squares })
  sampleControls(sample, observed, squares, send)
}
