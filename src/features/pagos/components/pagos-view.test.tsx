import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PagosView } from './pagos-view'

const { replace } = vi.hoisted(() => ({ replace: vi.fn() }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/pagos',
  useSearchParams: () => new URLSearchParams('pagina=2'),
}))

const props = {
  rows: [{ id: 1, referencia: 'R1', concepto: 'Acceso', direccion: 'AMADEO 1', importe: 250, fecha_pago: '2026-11-01', tipo_pago_id: 1 }],
  total: 1103,
  resumen: { total: 1103, importe: 250000, extras: 40 },
  anios: [2026, 2025],
  conceptos: [
    { id: 1, nombre: 'Acceso Completo' },
    { id: 3, nombre: 'Tarjeta de Acceso' },
  ],
  filtros: { q: '', anio: null, mes: null, concepto: null },
  paginacion: { pagina: 1, filas: 10, orden: { clave: 'fecha', dir: 'desc' as const } },
} as Parameters<typeof PagosView>[0]

describe('PagosView', () => {
  beforeEach(() => replace.mockClear())

  it('las métricas usan el resumen del servidor, no las filas visibles', () => {
    render(<PagosView {...props} />)
    expect(screen.getByText('1103')).toBeInTheDocument()
    expect(screen.getByText('$250,000.00')).toBeInTheDocument()
    expect(screen.getByText('40')).toBeInTheDocument()
    expect(screen.getByText('Mostrando 1 a 1 de 1103 pagos')).toBeInTheDocument()
  })

  it('elegir un año actualiza la URL y vuelve a la página 1', async () => {
    render(<PagosView {...props} />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Año' }))
    await userEvent.click(screen.getByRole('option', { name: '2026' }))
    expect(replace).toHaveBeenCalledWith('/pagos?anio=2026', { scroll: false })
  })

  it('los conceptos vienen del catálogo', async () => {
    render(<PagosView {...props} />)
    await userEvent.click(screen.getByRole('combobox', { name: 'Concepto' }))
    await userEvent.click(screen.getByRole('option', { name: 'Tarjeta de Acceso' }))
    expect(replace).toHaveBeenCalledWith('/pagos?concepto=3', { scroll: false })
  })

  it('limpiar filtros deja la ruta base', async () => {
    render(<PagosView {...props} />)
    await userEvent.click(screen.getByRole('button', { name: /Limpiar/ }))
    expect(replace).toHaveBeenCalledWith('/pagos', { scroll: false })
  })
})
