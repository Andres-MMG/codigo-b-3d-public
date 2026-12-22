import { createContext } from 'react'

// Each reader owns its target, even when the other tab is still mounted.
export const LifeStage = createContext<HTMLDivElement | null>(null)
