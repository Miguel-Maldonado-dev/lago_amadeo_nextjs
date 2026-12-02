import { beforeEach, describe, expect, test, vi } from 'vitest'
import { getCurrentUser } from '@/lib/auth/current-user'
import { createClient } from '@/lib/supabase/server'
import { listMovimientosFiltrados } from '../queries'
import { obtenerMovimientosParaExportar } from './actions'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/auth/current-user', () => ({ getCurrentUser: vi.fn() }))
vi.mock('@/lib/listado-queries', async (orig) => ({ ...(await orig<object>()), aniosConRegistros: vi.fn().mockResolvedValue([2026]) }))
vi.mock('../queries', () => ({ listMovimientosFiltrados: vi.fn() }))

const user = { id: 'u1', email: 'a@b.c', userName: 'Ana', roleName: 'Comite', roleId: 3, isActive: true }
const filtros = { q: '', anio: 2026, mes: null, tipo: null }
const orden = { clave: 'fecha', dir: 'desc' as const }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getCurrentUser).mockResolvedValue(user as never)
  vi.mocked(createClient).mockResolvedValue({} as never)
})

describe('obtenerMovimientosParaExportar', () => {
  test('sin sesión no lee nada', async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(null)
    const r = await obtenerMovimientosParaExportar(filtros, orden)
    expect(r).toEqual({ ok: false, error: 'Tu sesión expiró. Inicia sesión de nuevo.' })
    expect(listMovimientosFiltrados).not.toHaveBeenCalled()
  })

  test('más de 20000 filas devuelve el aviso', async () => {
    vi.mocked(listMovimientosFiltrados).mockResolvedValue('excede')
    const r = await obtenerMovimientosParaExportar(filtros, orden)
    expect(r).toEqual({ ok: false, error: 'Hay demasiados movimientos para exportar; aplica un filtro de año o mes.' })
    expect(vi.mocked(listMovimientosFiltrados).mock.calls[0][4]).toBe(20000)
  })

  test('devuelve filas y totales', async () => {
    vi.mocked(listMovimientosFiltrados).mockResolvedValue([
      { id: 1, tipo_id: 1, importe: 300 },
      { id: 2, tipo_id: 2, importe: 120 },
    ] as never)
    const r = await obtenerMovimientosParaExportar(filtros, orden)
    expect(r.ok && r.data.totales).toEqual({ ingresos: 300, egresos: 120 })
    expect(r.ok && r.data.rows).toHaveLength(2)
  })

  test('valida filtros y orden recibidos del cliente', async () => {
    vi.mocked(listMovimientosFiltrados).mockResolvedValue([])
    await obtenerMovimientosParaExportar({ q: 'x', anio: 1, mes: 99, tipo: 7 }, { clave: 'hack', dir: 'up' } as never)
    const [, f, o] = vi.mocked(listMovimientosFiltrados).mock.calls[0]
    expect(f).toEqual({ q: 'x', anio: null, mes: null, tipo: null })
    expect(o).toEqual({ clave: 'fecha', dir: 'desc' })
  })
})
