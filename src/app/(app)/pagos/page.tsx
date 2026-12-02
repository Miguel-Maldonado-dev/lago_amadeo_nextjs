import { Plus } from 'lucide-react'
import { redirect } from 'next/navigation'
import { PageHeader } from '@/components/page-header'
import { Button } from '@/components/ui/button'
import { listConceptosRecurrentes, listDomiciliosOptions } from '@/features/domicilios/queries'
import { PagosView } from '@/features/pagos/components/pagos-view'
import { RegistrarPagoExtraDialog } from '@/features/pagos/components/registrar-pago-extra-dialog'
import { ORDEN_PAGOS, parseFiltrosPagos } from '@/features/pagos/listado'
import { listConceptosExtra, listMetodosPago, listPagosPagina, resumenPagos } from '@/features/pagos/queries'
import { getCurrentUser } from '@/lib/auth/current-user'
import { hasRole } from '@/lib/auth/require-role'
import { ROLES_GESTION } from '@/lib/constants'
import { paginaValida, parsePaginacion, type Params } from '@/lib/listado'
import { aniosConRegistros } from '@/lib/listado-queries'
import { createClient } from '@/lib/supabase/server'

export default async function PagosPage({ searchParams }: { searchParams: Promise<Params> }) {
  const sp = await searchParams
  const filtros = parseFiltrosPagos(sp)
  const paginacion = parsePaginacion(sp, Object.keys(ORDEN_PAGOS))

  const supabase = await createClient()
  // Los años se necesitan antes: el filtro de solo mes se traduce a un rango por cada año.
  const anios = await aniosConRegistros(supabase, 'pagos_info', 'fecha_pago')
  const [user, pagina, resumen, recurrentes, extras, domicilios, metodos] = await Promise.all([
    getCurrentUser(),
    listPagosPagina(supabase, filtros, paginacion, anios),
    resumenPagos(supabase, filtros, anios),
    listConceptosRecurrentes(supabase),
    listConceptosExtra(supabase),
    listDomiciliosOptions(supabase),
    listMetodosPago(supabase),
  ])

  // Una página fuera de rango (enlace viejo o filtro más estricto) lleva a la última válida.
  const valida = paginaValida(paginacion, pagina.total)
  if (valida !== paginacion.pagina) {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) if (typeof v === 'string' && k !== 'pagina') qs.set(k, v)
    if (valida > 1) qs.set('pagina', String(valida))
    redirect(qs.size ? `/pagos?${qs}` : '/pagos')
  }

  const conceptos = [...recurrentes, ...extras]
    .map((c) => ({ id: c.id, nombre: c.nombre }))
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pagos"
        description="Consulta y administra los pagos del fraccionamiento Lago Amadeo."
        breadcrumbs={[{ label: 'Pagos' }]}
        actions={
          hasRole(user, ROLES_GESTION) ? (
            <RegistrarPagoExtraDialog
              domicilios={domicilios}
              conceptos={extras}
              metodos={metodos}
              trigger={
                <Button>
                  <Plus />
                  Pago Extra
                </Button>
              }
            />
          ) : undefined
        }
      />
      <PagosView
        rows={pagina.rows}
        total={pagina.total}
        resumen={resumen}
        anios={anios}
        conceptos={conceptos}
        filtros={filtros}
        paginacion={paginacion}
      />
    </div>
  )
}
