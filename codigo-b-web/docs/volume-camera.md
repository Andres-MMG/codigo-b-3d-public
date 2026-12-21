# Volume canvas camera

`VolumeCanvas` is a dependency-free Canvas 2D renderer. Give its parent a sized
container; the canvas fills that container and reacts to its dimensions through
`ResizeObserver`. The parent owns scene creation and every camera control.

```tsx
<div style={{ height: 620 }}>
  <VolumeCanvas scene={scene} camera={camera} onCamera={setCamera} />
</div>
```

The renderer treats each layer's `x` and `y` as the upper-left corner of its
cropped grid. Its `z` value can be nonconsecutive. `rows` are read in
x-increasing order, and spaces are empty cells. A path point's `position` is
used to identify values listed in `scene.shared`.

## Camera presets

`DEFAULT_CAMERA` gives the presentation view: close layers are larger and lower
left, while deeper layers recede upward and right.

```ts
const front: Camera = {
  yaw: 0,
  pitch: 0,
  zoom: 1,
  spacing: 0.9,
  opacity: 0.3,
  offset: 0,
}

const side: Camera = {
  yaw: -Math.PI / 2,
  pitch: 0,
  zoom: 1,
  spacing: 0.9,
  opacity: 0.3,
  offset: 0,
}
```

`spacing` is measured in cells and physically separates depth planes. `offset`
is a visual horizontal shear measured in cells per layer; it changes the layer
presentation without changing the scene coordinates. Canvas drag changes yaw
and pitch, while the wheel changes zoom. Opacity is consumed during each draw,
so a parent slider can update it directly.

## Anchored words

Context is a target, never a reason to drop a letter. Each path uses one
or more 13 × 13 crops on its actual Z levels, including widely separated
cells in the same plane. A sparse selection may need more crops than the
context setting. Focus changes line weight, glow and opacity without
changing canonical coordinates. A selected term and its control share
the same color, including terms beyond the first four.
