"""Genera src/data/vecinas.json: qué comunas comparten límite.

Uso: python -m datos.vecinas comunas_final.zip

Fuente: Biblioteca del Congreso Nacional de Chile, "División comunal" (material referencial)
https://www.bcn.cl/siit/mapas_vectoriales/index_html
El archivo no se guarda en el repositorio; solo la lista resultante.
"""
import json
import struct
import sys
import zipfile
from collections import defaultdict
from pathlib import Path

CELDA_M = 10  # dos vértices a menos de esta distancia se consideran el mismo
MINIMO_COMUNES = 2  # un solo punto en común (una esquina) no hace vecinas


def atributos(dbf):
    """Filas de un .dbf como diccionarios."""
    n, largo_cabecera, largo_fila = struct.unpack("<IHH", dbf[4:12])
    campos, p = [], 32
    while dbf[p] != 13:
        campos.append((dbf[p:p + 11].split(b"\0")[0].decode(), dbf[p + 16]))
        p += 32
    for i in range(n):
        o = largo_cabecera + i * largo_fila + 1
        fila = {}
        for nombre, largo in campos:
            fila[nombre] = dbf[o:o + largo].decode("utf-8", "replace").strip()
            o += largo
        yield fila


def poligonos(shp):
    """Vértices (x, y) de cada registro de un .shp de polígonos, en orden."""
    p = 100
    while p < len(shp):
        largo = struct.unpack(">I", shp[p + 4:p + 8])[0] * 2
        registro = shp[p + 8:p + 8 + largo]
        p += 8 + largo
        tipo = struct.unpack("<i", registro[:4])[0]
        if tipo == 0:
            yield []
            continue
        if tipo not in (5, 15, 25):
            raise ValueError(f"Tipo de geometría no esperado: {tipo}")
        partes, puntos = struct.unpack("<ii", registro[36:44])
        inicio = 44 + 4 * partes
        yield list(struct.iter_unpack("<dd", registro[inicio:inicio + 16 * puntos]))


def vecindad(codigos, geometrias, celda=CELDA_M, minimo=MINIMO_COMUNES):
    duenos = defaultdict(set)
    for codigo, puntos in zip(codigos, geometrias, strict=True):
        for x, y in puntos:
            duenos[(round(x / celda), round(y / celda))].add(codigo)
    comunes = defaultdict(int)
    for quienes in duenos.values():
        if len(quienes) < 2:
            continue
        for a in quienes:
            for b in quienes:
                if a != b:
                    comunes[(a, b)] += 1
    vecinas = defaultdict(list)
    for (a, b), n in sorted(comunes.items()):
        if n >= minimo:
            vecinas[a].append(b)
    return dict(vecinas)


def main(archivo):
    with zipfile.ZipFile(archivo) as z:
        nombres = {Path(n).suffix.lower(): n for n in z.namelist() if not n.lower().endswith(".shp.xml")}
        codigos = [f["cod_comuna"].zfill(5) for f in atributos(z.read(nombres[".dbf"]))]
        vecinas = vecindad(codigos, poligonos(z.read(nombres[".shp"])))
    salida = Path("src/data/vecinas.json")
    salida.parent.mkdir(parents=True, exist_ok=True)
    cuerpo = ",\n".join(f'"{c}":{json.dumps(v, separators=(",", ":"))}' for c, v in sorted(vecinas.items()))
    salida.write_text("{\n" + cuerpo + "\n}\n", encoding="utf-8", newline="\n")
    print(f"{len(codigos)} comunas, {len(vecinas)} con vecinas")


if __name__ == "__main__":
    main(*sys.argv[1:2])
