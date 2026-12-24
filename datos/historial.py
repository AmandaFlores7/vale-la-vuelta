"""Historial compacto.

- Por estación y código (93, A93, …): una entrada solo cuando cambia el precio,
  como [informado_por_la_bencinera, precio, visto_por_nosotros_en_UTC].
- Por día: mediana y cantidad de bencineras para el país, cada región y cada comuna.
  Los días sin descarga quedan sin línea: no se rellenan.
"""
import statistics

from .limpiar import COMBUSTIBLES


def agregar_cambios(historial, observados, visto):
    """Modifica `historial` en el lugar y devuelve cuántas entradas agregó."""
    nuevas = 0
    for ident, precios in observados.items():
        series = historial.setdefault(ident, {})
        for codigo, (valor, cuando) in precios.items():
            serie = series.setdefault(codigo, [])
            if not serie or serie[-1][1] != valor:
                serie.append([cuando, valor, visto])
                nuevas += 1
    return nuevas


def resumen(filas):
    """{combustible: [mediana, n]} solo para los combustibles con datos."""
    salida = {}
    for c in COMBUSTIBLES:
        valores = [f["p"][c][0] for f in filas if c in f["p"]]
        if valores:
            salida[c] = [round(statistics.median(valores)), len(valores)]
    return salida


def resumen_dia(filas, fecha):
    grupos = {"region": {}, "comuna": {}}
    for f in filas:
        grupos["region"].setdefault(f["rc"], []).append(f)
        grupos["comuna"].setdefault(f["cc"], []).append(f)
    return {
        "fecha": fecha,
        "pais": resumen(filas),
        **{nivel: {k: resumen(v) for k, v in sorted(g.items())} for nivel, g in grupos.items()},
    }


def agregar_dia(dias, nuevo):
    """Reemplaza la línea del mismo día (vale la última descarga) y mantiene el orden."""
    return sorted([d for d in dias if d["fecha"] != nuevo["fecha"]] + [nuevo], key=lambda d: d["fecha"])
