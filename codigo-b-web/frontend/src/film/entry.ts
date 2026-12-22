// Unknown hashes belong to the app, including shared links and owner activation.
const chapters = new Set(['', '#inicio', '#historia', '#investigacion', '#origen', '#archivo'])

export const editions = {
  dossier: 'Dossier original',
  vigilantes: 'Guion de los Vigilantes',
  locucion: 'Locución completa',
}

export type Edition = keyof typeof editions

export function editionFor(hash: string) {
  return (Object.keys(editions) as Edition[]).find(id => hash === '#archivo/' + id)
}

export function isCover(hash: string) {
  return chapters.has(hash) || !!editionFor(hash)
}
