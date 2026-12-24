"""Reconstruye el historial desde respuestas crudas guardadas (*.json.gz).

Uso: python -m datos.importar_historial CARPETA_CON_CRUDOS [DATOS_DIR]

Los nombres deben terminar en AAAA-MM-DD_HHMM.json.gz (hora UTC), como los de
https://github.com/estebanmarchant16-gif/precios-combustible (MIT).
"""
import gzip
import json
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

from .actualizar import procesar

NOMBRE = re.compile(r"(\d{4}-\d{2}-\d{2}_\d{4})\.json\.gz$")


def main(origen, destino=".datos"):
    archivos = sorted((m.group(1), f) for f in Path(origen).glob("*.json.gz") if (m := NOMBRE.search(f.name)))
    if not archivos:
        raise SystemExit("No hay respuestas crudas para importar")
    if (Path(destino) / "historial").exists():
        raise SystemExit("La carpeta de destino ya tiene historial; bórralo antes de importar")
    for marca_tiempo, archivo in archivos:
        ahora = datetime.strptime(marca_tiempo, "%Y-%m-%d_%H%M").replace(tzinfo=timezone.utc)
        with gzip.open(archivo, "rt", encoding="utf-8") as f:
            r = procesar(json.load(f), destino, ahora)
        print(f"{marca_tiempo}: {r['estaciones']} estaciones, {r['cambios']} cambios")


if __name__ == "__main__":
    main(*sys.argv[1:3])
