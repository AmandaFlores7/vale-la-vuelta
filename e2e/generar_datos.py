"""Regenera e2e/datos desde la muestra guardada, con una ronda de cambios inventada el jueves 17.

Uso: python -m e2e.generar_datos
"""
import copy
import json
import shutil
from datetime import datetime, timezone
from pathlib import Path

from datos.actualizar import procesar

muestra = json.loads(Path("datos/tests/muestra_cne.json").read_text("utf-8"))


def con_fecha(estaciones, fecha, hora, alza=0, cada=1):
    salida = copy.deepcopy(estaciones)
    for i, e in enumerate(salida):
        for codigo, p in (e.get("precios") or {}).items():
            valor = float(p.get("precio") or 0)
            if i % cada == 0 and 700 < valor < 3500:
                p.update(precio=f"{valor + alza:.3f}", fecha_actualizacion=fecha, hora_actualizacion=hora)
    return salida


shutil.rmtree("e2e/datos", ignore_errors=True)
antes = con_fecha(muestra, "2026-12-10", "08:00:00")
despues = con_fecha(antes, "2026-12-17", "07:30:00", alza=10, cada=1)
for crudas, cuando in ((antes, (16, 12)), (despues, (17, 18)), (despues, (23, 18))):
    procesar(crudas, "e2e/datos", datetime(2026, 12, cuando[0], cuando[1], tzinfo=timezone.utc), minimo=5)
