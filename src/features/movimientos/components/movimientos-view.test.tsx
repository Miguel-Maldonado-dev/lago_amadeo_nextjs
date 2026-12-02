import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MovimientosView } from './movimientos-view'

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/movimientos',
  useSearchParams: () => new URLSearchParams(''),
}))

vi.mock('../export/actions', () => ({ obtenerMovimientosParaExportar: vi.fn() }))

const props = {
  rows: [{ id: 1, tipo_id: 1, tipo_movimiento: 'Ingreso', importe: 100, descripcion: 'Cuota', fecha_movimiento: '2026-11-01' }],
  total: 1139,
  resumen: { ingresos: 90000, egresos: 30000, total: 1139 },
  saldo: 60000,
  anios: [2026],
  filtros: { q: '', anio: null, mes: null, tipo: null },
  paginacion: { pagina: 1, filas: 10, orden: { clave: 'fecha', dir: 'desc' as const } },
} as Parameters<typeof MovimientosView>[0]

describe('MovimientosView', () => {
  beforeEach(() => replace.mockClear())

  it('métricas sobre todos los registros filtrados', () => {
    render(<MovimientosView {...props} />)
    expect(screen.getByText('$90,000.00')).toBeInTheDocument()
    expect(screen.getByText('$30,000.00')).toBeInTheDocument()
    expect(screen.getByText('1139')).toBeInTheDocument()
  })

  it('filtrar por tipo actualiza la URL', async () => {
    render(<MovimientosView {...props} />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Tipo' }))
    await userEvent.click(screen.getByRole('option', { name: 'Egreso' }))
    expect(replace).toHaveBeenCalledWith('/movimientos?tipo=2', { scroll: false })
  })

  it('ordenar por importe actualiza la URL', async () => {
    render(<MovimientosView {...props} />)
    await userEvent.click(screen.getByRole('button', { name: 'Importe' }))
    expect(replace).toHaveBeenCalledWith('/movimientos?orden=importe.desc', { scroll: false })
  })
})
