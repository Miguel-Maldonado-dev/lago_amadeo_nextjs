"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useDebouncedValue } from "./use-debounced-value";

const POR_DEFECTO: Record<string, string> = {
  pagina: "1",
  filas: "10",
  orden: "fecha.desc",
};

/** Lee y escribe los filtros, la página y el orden de un listado en la URL (sin historial ni scroll). */
export function useListadoUrl() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [cargando, startTransition] = useTransition();

  const navegar = useCallback(
    (qs: URLSearchParams) => {
      const s = qs.toString();
      startTransition(() =>
        router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false }),
      );
    },
    [router, pathname],
  );

  const actualizar = useCallback(
    (
      cambios: Record<string, string | number | null>,
      opciones: { mantenerPagina?: boolean } = {},
    ) => {
      const qs = new URLSearchParams(searchParams.toString());
      if (!opciones.mantenerPagina) qs.delete("pagina");
      for (const [clave, valor] of Object.entries(cambios)) {
        const v = valor === null ? "" : String(valor);
        if (v === "" || POR_DEFECTO[clave] === v) qs.delete(clave);
        else qs.set(clave, v);
      }
      navegar(qs);
    },
    [searchParams, navegar],
  );

  return {
    actualizar,
    limpiar: () => navegar(new URLSearchParams()),
    cargando,
  };
}

/**
 * Texto de búsqueda local con debounce: escribe `q` en la URL 300 ms después de dejar de teclear.
 * El estado local mantiene el input fluido mientras la página se vuelve a consultar.
 */
export function useBusquedaUrl(
  inicial: string,
  actualizar: (cambios: Record<string, string | null>) => void,
) {
  const [texto, setTexto] = useState(inicial);
  const debounced = useDebouncedValue(texto, 300);
  const ultimo = useRef(inicial);
  useEffect(() => {
    const valor = debounced.trim();
    if (valor === ultimo.current) return;
    ultimo.current = valor;
    actualizar({ q: valor || null });
  }, [debounced, actualizar]);
  return [texto, setTexto] as const;
}
