const revision = '2dbbfdb1b59bd034eb959428c6a7da9dd7ea27f0'

// Transformers.js 4.3 discovers files before passing the pipeline revision
// to the loaders. Both phases must look up the very same browser cache keys.
export const gemmaAssets = {
  model: 'onnx-community/gemma-3-270m-it-ONNX',
  revision,
  remotePathTemplate: `{model}/resolve/${revision}/`,
} as const
