import { createContext } from 'react'
import { sheetWords } from './sheetWords'

export const SheetContext = createContext({
  ...sheetWords([], 0), primary: '', focused: '',
})
