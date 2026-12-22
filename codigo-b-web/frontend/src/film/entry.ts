// Unknown hashes belong to the app, including shared links and owner activation.
const chapters = new Set(['', '#inicio', '#historia', '#investigacion', '#origen', '#archivo'])

export function isCover(hash: string) {
  return chapters.has(hash)
}
