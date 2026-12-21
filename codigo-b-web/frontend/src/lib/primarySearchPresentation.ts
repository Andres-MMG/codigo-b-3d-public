export function isCurrentMatrix(response: object, selectedId: string, capturedResponse: object, capturedId: string): boolean {
  return response === capturedResponse && selectedId === capturedId
}

export function logicalInputDisplay(fragments: string[], language: 'latin' | 'hebrew', hebrewInput: string): string {
  return language === 'latin' ? fragments.join('') : hebrewInput
}
