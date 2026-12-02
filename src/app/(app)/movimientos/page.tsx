import { Plus } from 'lucide-react'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { getResumenFinanciero } from '@/features/dashboard/queries'
import { MovimientosView } from '@/features/movimientos/components/movimientos-view'
import { RegistrarMovimientoDialog } from '@/features/movimientos/components/registrar-movimiento-dialog'
import { ORDEN_MOVIMIENTOS, parseFiltrosMovimientos } from '@/features/movimientos/listado'
import { listMovimientosPagina, listTiposMovimiento, resumenMovimientos } from '@/features/movimientos/queries'
import { listMetodosPago } from '@/features/pagos/queries'
import { getCurrentUser } from '@/lib/auth/current-user'
import { hasRole } from '@/lib/auth/require-role'
import { ROLES_GESTION } from '@/lib/constants'
import { paginaValida, parsePaginacion, type Params } from '@/lib/listado'
import { aniosConRegistros } from '@/lib/listado-queries'
import { createClient } from '@/lib/supabase/server'

export default async function MovimientosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams
  const filtros = parseFiltrosMovimientos(sp)
  const paginacion = parsePaginacion(sp, Object.keys(ORDEN_MOVIMIENTOS))

  const supabase = await createClient()
  // Los años se necesitan antes: el filtro de solo mes se traduce a un rango por cada año.
  const anios = await aniosConRegistros(supabase, 'movimientos_info', 'fecha_movimiento')
  const [user, financiero, pagina, resumen, tipos, metodos] = await Promise.all([
    getCurrentUser(),
    getResumenFinanciero(supabase),
    listMovimientosPagina(supabase, filtros, paginacion, anios),
    resumenMovimientos(supabase, filtros, anios),
    listTiposMovimiento(supabase),
    listMetodosPago(supabase),
  ])

  // Una página fuera de rango (enlace viejo o filtro más estricto) lleva a la última válida.
  const valida = paginaValida(paginacion, pagina.total)
  if (valida !== paginacion.pagina) {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'string' && k !== 'pagina') qs.set(k, v)
    if (valida > 1) qs.set('pagina', String(valida))
    redirect(qs.size ? `/movimientos?${qs}` : '/movimientos')
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Movimientos Financieros"
        description="Consulta y administra todos los movimientos financieros del fraccionamiento Lago Amadeo."
        breadcrumbs={[{ label: 'Movimientos' }]}
        actions={
          hasRole(user, ROLES_GESTION) ? (
            <RegistrarMovimientoDialog
              tipos={tipos}
              metodos={metodos}
              trigger={
                <Button>
                  <Plus />
                  Nuevo Movimiento
                </Button>
              }
            />
          ) : undefined
        }
      />
      <MovimientosView
        rows={pagina.rows}
        total={pagina.total}
        resumen={resumen}
        saldo={financiero?.saldo_actual ?? null}
        anios={anios}
        filtros={filtros}
        paginacion={paginacion}
      />
    </div>
  )
}
