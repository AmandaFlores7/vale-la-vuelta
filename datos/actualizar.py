"""Descarga, limpia y guarda. Uso: python -m datos.actualizar

Si algo falla, termina con error y NO toca los archivos: quedan los últimos datos buenos.
Salida en la carpeta DATOS_DIR (por defecto .datos/):
  estaciones.json, meta.json, historial/estaciones.json, historial/diario-AAAA.jsonl
"""
import json
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from . import cne
from .historial import agregar_cambios, agregar_dia, resumen_dia
from .limpiar import limpiar

try:
    CHILE = ZoneInfo("America/Santiago")
except ZoneInfoNotFoundError:
    # Windows no trae la base de zonas horarias. Solo se usa para saber qué día es,
    # así que un desfase de una hora en invierno no cambia los datos publicados.
    CHILE = timezone(timedelta(hours=-3))


def compacto(valor):
    return json.dumps(valor, ensure_ascii=False, separators=(",", ":"))


def por_lineas(objeto):
    """Un elemento por línea: diffs chicos en git."""
    if isinstance(objeto, dict):
        cuerpo = ",\n".join(f"{compacto(k)}:{compacto(v)}" for k, v in sorted(objeto.items()))
        return "{\n" + cuerpo + "\n}\n"
    return "[\n" + ",\n".join(compacto(v) for v in objeto) + "\n]\n"


def procesar(crudas, carpeta, ahora, minimo=cne.MIN_ESTACIONES):
    """Aplica una respuesta cruda sobre la carpeta de datos. `ahora` debe tener zona horaria."""
    carpeta = Path(carpeta)
    hoy = ahora.astimezone(CHILE).date()
    visto = ahora.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%MZ")
    filas, observados, descartes = limpiar(cne.lista_completa(crudas, minimo), hoy)
    if len(filas) < minimo:
        raise SystemExit(f"Solo quedaron {len(filas)} estaciones válidas; no se publica")

    ruta_historial = carpeta / "historial" / "estaciones.json"
    ruta_diario = carpeta / "historial" / f"diario-{hoy.year}.jsonl"
    historial = json.loads(ruta_historial.read_text("utf-8")) if ruta_historial.exists() else {}
    dias = [json.loads(x) for x in ruta_diario.read_text("utf-8").splitlines() if x] if ruta_diario.exists() else []
    cambios = agregar_cambios(historial, observados, visto)
    dia = resumen_dia(filas, hoy.isoformat())
    meta = {
        "actualizado": ahora.astimezone(timezone.utc).isoformat(timespec="seconds"),
        "crudas": len(crudas),
        "estaciones": len(filas),
        "descartes": descartes,
    }
    escribir({
        carpeta / "estaciones.json": por_lineas(filas),
        ruta_historial: por_lineas(historial),
        ruta_diario: "".join(compacto(d) + "\n" for d in agregar_dia(dias, dia)),
        carpeta / "meta.json": compacto(meta) + "\n",
    })
    return {"estaciones": len(filas), "cambios": cambios, "medianas": dia["pais"], "descartes": descartes}


def escribir(archivos):
    """Primero escribe todos los temporales y recién después reemplaza."""
    temporales = []
    for ruta, contenido in archivos.items():
        ruta.parent.mkdir(parents=True, exist_ok=True)
        temporal = ruta.with_name(ruta.name + ".tmp")
        temporal.write_text(contenido, encoding="utf-8", newline="\n")
        temporales.append((temporal, ruta))
    for temporal, ruta in temporales:
        temporal.replace(ruta)


def main():
    carpeta = os.getenv("DATOS_DIR", ".datos")
    r = procesar(cne.descargar(), carpeta, datetime.now(timezone.utc))
    print(f"{r['estaciones']} estaciones, {r['cambios']} cambios de precio, medianas {r['medianas']}")
    print(f"Descartes: {r['descartes']}")


if __name__ == "__main__":
    main()
