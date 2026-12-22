import type { ReactNode } from 'react'

export function DataTable({ label, children }: { label: string; children: ReactNode }) {
  return <div className="edition-table" role="region" aria-label={label} tabIndex={0}>
    <table>{children}</table>
  </div>
}
