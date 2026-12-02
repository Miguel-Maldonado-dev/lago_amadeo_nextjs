import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { useListadoUrl } from './use-listado-url'

const { replace, params } = vi.hoisted(() => ({ replace: vi.fn(), params: { value: '' } }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace }),
  usePathname: () => '/pagos',
  useSearchParams: () => new URLSearchParams(params.value),
}))

describe('useListadoUrl', () => {
  beforeEach(() => {
    replace.mockClear()
    params.value = 'anio=2026&pagina=3'
  })

  it('cambiar un filtro vuelve a la página 1', () => {
    const { result } = renderHook(() => useListadoUrl())
    act(() => result.current.actualizar({ mes: 3 }))
    expect(replace).toHaveBeenCalledWith('/pagos?anio=2026&mes=3', { scroll: false })
  })

  it('mantenerPagina conserva la página', () => {
    const { result } = renderHook(() => useListadoUrl())
    act(() => result.current.actualizar({ pagina: 4 }, { mantenerPagina: true }))
    expect(replace).toHaveBeenCalledWith('/pagos?anio=2026&pagina=4', { scroll: false })
  })

  it('null o vacío quitan el parámetro; los valores por defecto no se escriben', () => {
    const { result } = renderHook(() => useListadoUrl())
    act(() => result.current.actualizar({ anio: null, q: '', filas: 10, orden: 'fecha.desc' }))
    expect(replace).toHaveBeenCalledWith('/pagos', { scroll: false })
  })

  it('limpiar deja la ruta base', () => {
    const { result } = renderHook(() => useListadoUrl())
    act(() => result.current.limpiar())
    expect(replace).toHaveBeenCalledWith('/pagos', { scroll: false })
  })
})
