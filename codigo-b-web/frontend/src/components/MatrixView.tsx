import React, { useContext, useEffect, useRef, useState } from 'react'
import { SheetContext } from '../lib/sheetContext'
import { stackColor } from '../lib/volumeProjection'
import type { Lighting } from '../lib/sheetBook'
import { describeCell } from '../lib/searchAccess'
import './searchAccess.css'

function cellFill(colors: string[]) {
    if (colors.length < 2) return { backgroundColor: colors[0] }
    const size = 100 / colors.length
    const stripes = colors.map((color, i) => color + ' ' + i * size + '% ' + (i + 1) * size + '%')
    return { backgroundImage: 'linear-gradient(135deg, ' + stripes.join(', ') + ')' }
}

interface MatrixViewProps {
    light?: Lighting
    rows: string[]
    highlightPrimaryCells: string[]
    highlightSecondaryCells: string[]
    skip: number
}

const MatrixView: React.FC<MatrixViewProps> = ({ rows, highlightPrimaryCells, highlightSecondaryCells, skip, light }) => {
    const scrollArea = useRef<HTMLDivElement>(null)
    const keyboardInspection = useRef(false)
    const [zoom, setZoom] = useState(false)
    const [activeCell, setActiveCell] = useState({ row: 0, column: 0 })
    const { cells: paths, entries, primary: term, focused } = useContext(SheetContext)
    const inspected = entries.find(pin => pin.checked && pin.id === focused)
    const primary = new Set(highlightPrimaryCells)
    const secondary = new Set(highlightSecondaryCells)

    useEffect(() => {
        const container = scrollArea.current
        const cells = container?.querySelectorAll<HTMLElement>('[data-primary="true"]')
        const marked = container?.querySelectorAll<HTMLElement>('[data-secondary="true"]')
        const primaryCell = container?.querySelector<HTMLElement>('[data-verse], [data-pattern]')
            ?? container?.querySelector<HTMLElement>('[data-primary][data-secondary]')
            ?? marked?.[Math.floor(marked.length / 2)] ?? cells?.[Math.floor(cells.length / 2)]
        if (!container || !primaryCell) return
        container.scrollTop = Math.max(0, primaryCell.offsetTop - (container.clientHeight - primaryCell.offsetHeight) / 2)
        container.scrollLeft = Math.max(0, primaryCell.offsetLeft - (container.clientWidth - primaryCell.offsetWidth) / 2)
    }, [highlightPrimaryCells, highlightSecondaryCells, rows, zoom, light])

    useEffect(() => {
        if (!keyboardInspection.current) return
        const active = scrollArea.current?.querySelector<HTMLElement>(`#matrix-cell-${activeCell.row}-${activeCell.column}`)
        active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }, [activeCell])

    if (!rows.length) return null
    const activeCharacter = rows[activeCell.row]?.[activeCell.column] ?? ''
    const activeKey = `${activeCell.row}:${activeCell.column}`
    const activeMarks = paths.get(activeKey) ?? []
    const activeNames = [...new Set(activeMarks.map(pin => pin.term))]
    const activePrimary = primary.has(activeKey)
    const activeSecondary = secondary.has(activeKey)
    if (activePrimary) activeNames.unshift(term)
    const moveActiveCell = (event: React.KeyboardEvent<HTMLDivElement>) => {
        const offsets: Record<string, [number, number]> = {
            ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1],
        }
        const offset = offsets[event.key]
        if (!offset) return
        event.preventDefault()
        keyboardInspection.current = true
        setActiveCell(current => ({
            row: Math.max(0, Math.min(rows.length - 1, current.row + offset[0])),
            column: Math.max(0, Math.min(rows[0].length - 1, current.column + offset[1])),
        }))
    }

    return (
        <div className="sheet-board" data-zoom={zoom}>
            <div ref={scrollArea} className="matrix-window relative overflow-auto rounded border border-slate-200 bg-slate-50 p-2"
                data-associated={secondary.size > 0 || undefined} tabIndex={0} role="grid" onKeyDown={moveActiveCell}
                aria-label="Matriz de letras" aria-describedby="matrix-keyboard-help" aria-activedescendant={`matrix-cell-${activeCell.row}-${activeCell.column}`}>
                <div className="matrix-grid w-max font-mono text-[14px] text-slate-900" dir="ltr" role="rowgroup" data-inspecting={inspected ? 'true' : undefined}>
                    {rows.map((row, rowIndex) => (
                        <div key={rowIndex} className="matrix-row" dir="ltr" data-row={rowIndex} role="row">
                            {row.split('').map((character, colIndex) => {
                                const cellKey = `${rowIndex}:${colIndex}`
                                const isPrimary = primary.has(cellKey)
                                const isSecondary = secondary.has(cellKey)
                                const marks = paths.get(cellKey) ?? []
                                const colors = [...new Set(marks.map(pin => pin.color))]
                                const names = [...new Set(marks.map(pin => pin.term))]
                                if (isPrimary) { colors.unshift(stackColor(0)); names.unshift(term) }
                                return (
                                    <span
                                        key={cellKey}
                                        id={`matrix-cell-${rowIndex}-${colIndex}`}
                                        className="matrix-cell"
                                        style={colors.length ? cellFill(colors) : undefined}
                                        dir="ltr"
                                        data-cell={cellKey}
                                        data-verse={light?.verse.has(cellKey) || undefined}
                                        data-pattern={light?.pattern.has(cellKey) || undefined}
                                        title={[cellKey, ...names].join(' · ')}
                                        data-overlap={colors.length > 1 || undefined}
                                        data-inspected={inspected && marks.includes(inspected) ? 'true' : undefined}
                                        data-primary={isPrimary ? 'true' : undefined}
                                        data-secondary={isSecondary ? 'true' : undefined}
                                        data-active={rowIndex === activeCell.row && colIndex === activeCell.column || undefined}
                                        role="gridcell"
                                        aria-label={describeCell(rowIndex, colIndex, character, names, isPrimary, isSecondary)}
                                    >
                                        {character}
                                    </span>
                                )
                            })}
                        </div>
                    ))}
                </div>
            </div>
            <div className="sheet-caption">
                <span>{rows.length} × {rows[0].length} · Salto {skip}</span>
                <span id="matrix-keyboard-help" className="matrix-keyboard-help">En la matriz, usa las flechas para inspeccionar una celda; coordenadas desde 0.</span>
                <output className="matrix-cell-status" aria-live="polite">
                    {describeCell(activeCell.row, activeCell.column, activeCharacter, activeNames, activePrimary, activeSecondary)}
                </output>
                <button type="button" className="btn-secondary sheet-zoom no-print" aria-pressed={zoom}
                    onClick={() => setZoom(value => !value)}>{zoom ? 'Ver hoja completa' : 'Ampliar letras'}</button>
                {inspected ? <strong><bdi>{inspected.term}</bdi> · {inspected.cells.join(' → ')}</strong>
                    : <span>Las celdas con varios colores son intersecciones.</span>}
            </div>
        </div>
    )
}

export default MatrixView
