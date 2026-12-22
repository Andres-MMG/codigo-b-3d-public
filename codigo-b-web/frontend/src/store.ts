import { create } from 'zustand'
import { clampResultIndex, moveResultIndex, replaceResults } from './lib/resultNavigation'
import type { HistoryEntry, SavedAssociation } from './lib/history'
import { mergePins, type WordPin } from './lib/wordPins'
import { savedPins } from './lib/sheetWords'

export interface SearchFormData {
  pattern: string
  language: 'latin' | 'hebrew'
  patternMode: 'standard' | 'atbash' | 'next' | 'previous'
  minSkip: number
  maxSkip: number
  maxResults: number
  direction: 'forward' | 'backward' | 'both'
  searchIn: 'pentateuch'
}

export interface MatrixData {
  rows: string[]
  highlightPrimaryCells: string[]
  highlightSecondaryCells: string[]
  skip: number
  origin: number
  anchor: number
  cellStep: number
  rowStarts: number[]
}

export interface MatrixResponse {
  status: 'available' | 'unavailable'
  matrix: MatrixData | null
  reason: string | null
}

export interface SearchResult {
  id: string
  pattern: string
  transformedPattern: string
  matchedSequence: string
  letterPositions: number[]
  startPosition: number
  skip: number
  direction: 'forward' | 'backward'
  witness: { p: number; q: number; signedStep: number }
  matrix: MatrixData | null
}

export interface SearchMeta {
  durationMs: number
  returnedMatches: number
  source: string
  partial: boolean
  truncated: boolean
  reason: 'work_limit' | 'time_limit' | 'result_limit' | 'native_cap' | null
  workUnits: number
  workLimit: number
  maxResults: number
  timeLimitSeconds: number
  orientationReversed: boolean
  input: {
    displayPattern: string
    logicalDisplay: string
    transformedPattern: string
    searchPattern: string
    displayUnits: number[]
    fragments: string[]
    language: 'latin' | 'hebrew'
  }
  corpus: {
    sourceFile: string
    sha256: string
    length: number
    encoding: string
    normalization: string
    positionBase: 1
    verseMappingVerified: false
  }
  notices: string[]
}

export interface SearchResponse {
  results: SearchResult[]
  meta: SearchMeta
}

interface AppState {
  submittedQuery: SearchFormData | null
  searchResponse: SearchResponse | null
  responseVersion: number
  selectedResultIndex: number
  moveSelectedResult: (direction: -1 | 1) => void
  selectResult: (index: number) => void
  searchResults: SearchResult[]
  searchMeta: SearchMeta | null
  suggestedTerm: string
  wordPins: WordPin[]
  referenceNotice: string
  verifiedSheets: number[]
  addPins: (pins: WordPin[], recheck?: boolean) => void
  togglePin: (id: string) => void
  setSearchResponse: (response: SearchResponse | null, suggestedTerm?: string, form?: SearchFormData) => void
  isLoading: boolean
  setIsLoading: (loading: boolean) => void
  error: string | null
  setError: (error: string | null) => void
  restoredForm: SearchFormData | null
  discoveryView: { mode: 'adjacent' | 'stride'; minimum: 3 | 4; filter: string } | null
  activeHistoryId: string | null
  activeAssociation: SavedAssociation | null
  activateHistory: (id: string | null, association?: SavedAssociation | null) => void
  restoreHistory: (entry: HistoryEntry, association?: SavedAssociation | null) => void
  consumeRestoredForm: () => void
}

export const useStore = create<AppState>((set) => ({
  submittedQuery: null,
  searchResponse: null,
  responseVersion: 0,
  selectedResultIndex: 0,
  selectResult: (index) => set(state => ({ selectedResultIndex: clampResultIndex(index, state.searchResults.length) })),
  moveSelectedResult: (direction) => set(state => ({
    selectedResultIndex: moveResultIndex(state.selectedResultIndex, state.searchResults.length, direction),
  })),
  searchResults: [],
  searchMeta: null,
  suggestedTerm: '',
  wordPins: [],
  referenceNotice: '',
  verifiedSheets: [],
  addPins: (pins, recheck) => set(state => ({ wordPins: mergePins(state.wordPins, pins, recheck) })),
  togglePin: id => set(state => ({
    wordPins: state.wordPins.map(pin => pin.id === id ? { ...pin, checked: !pin.checked } : pin),
  })),
  setSearchResponse: (response, suggestedTerm = '', form) => set(state => ({
    submittedQuery: response && form ? form : null,
    wordPins: [],
    referenceNotice: '',
    verifiedSheets: [],
    responseVersion: state.responseVersion + 1,
    searchResponse: response,
    suggestedTerm,
    discoveryView: null,
    activeHistoryId: null,
    activeAssociation: null,
    ...replaceResults(response?.results ?? null),
    searchMeta: response?.meta ?? null,
  })),
  isLoading: false,
  setIsLoading: (loading) => set({ isLoading: loading }),
  error: null,
  setError: (error) => set({ error }),
  restoredForm: null,
  discoveryView: null,
  activeHistoryId: null,
  activeAssociation: null,
  activateHistory: (id, association = null) => set({ activeHistoryId: id, activeAssociation: association }),
  restoreHistory: (entry, association = null) => set(state => {
    const restoredIndex = association?.selectedResultIndex ?? entry.selectedResultIndex
    return {
      responseVersion: state.responseVersion + 1,
      searchResponse: entry.response,
      submittedQuery: entry.form,
      wordPins: association ? savedPins(association) : [],
      referenceNotice: '',
      verifiedSheets: [],
      suggestedTerm: '',
      ...replaceResults(entry.response.results),
      searchMeta: entry.response.meta,
      selectedResultIndex: clampResultIndex(restoredIndex, entry.response.results.length),
      restoredForm: entry.form,
      discoveryView: entry.openDiscovery ?? null,
      activeHistoryId: entry.id,
      activeAssociation: association,
      error: null,
      isLoading: false,
    }
  }),
  consumeRestoredForm: () => set({ restoredForm: null }),
}))
