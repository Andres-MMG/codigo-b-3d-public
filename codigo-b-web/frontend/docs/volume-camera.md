## Result-stack camera

`VolumeCanvas` preserves the original volume-lab contract and adds two opt-in props:

```tsx
<VolumeCanvas
  scene={scene}
  camera={STACK_CAMERA}
  onCamera={setCamera}
  stack
  activeSheet={selectedSheet}
/>
```

`stack` renders the supplied, spatially registered matrices at their original coordinates.
The framing is calculated from those matrices only, so newly discovered paths do not pan,
resize, or recrop the study. `activeSheet` is zero-based and only brightens that sheet's
border; it never hides the other result pages.

`STACK_CAMERA` restores the original perspective yaw and pitch and uses wider spacing for
eleven 31 × 41 matrices. `StackCameraControls` restores the collapsed perspective,
separation, opacity, and zoom controls without an offset control. Its lateral preset keeps
a slight angle so cell highlights retain visible area. Set yaw and pitch to zero when
presenting a single sheet front-on; individual Hebrew glyphs are drawn without mirroring.
Stack colors are yellow for the primary path, pink, aqua, and green for the next three
associated paths, then `pathColor` supplies distinct later colors. A path is connected only
when all successive cell deltas are identical; wrapped or bent paths remain marked
cell-by-cell without a misleading line. White-blue rings denote shared cells.
