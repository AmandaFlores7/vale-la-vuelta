"""Convierte la respuesta cruda de la CNE en estaciones confiables.

Los textos de la API son datos no confiables: aquí solo se recortan y normalizan.
El escape se hace al mostrarlos.
"""
import json
import math
from collections import Counter
from datetime import date, timedelta
from pathlib import Path

# Reglas compartidas con el sitio, que las publica en la metodología.
REGLAS = json.loads((Path(__file__).parent / "reglas.json").read_text("utf-8"))
RANGO = tuple(REGLAS["rango"])  # $/litro; fuera de esto es error de digitación
COMBUSTIBLES = ("93", "95", "97", "DI")
# Días que un precio sin actualizar se considera vigente. El diésel cambia menos seguido.
VIGENCIA = REGLAS["vigencia_dias"]
MARCAS = {"COPEC": "Copec", "SHELL": "Shell", "ARAMCO": "Aramco", "SIN BANDERA": "Sin bandera"}
REGIONES = {
    "15": "Arica y Parinacota", "1": "Tarapacá", "2": "Antofagasta", "3": "Atacama", "4": "Coquimbo",
    "5": "Valparaíso", "13": "Metropolitana", "6": "O’Higgins", "7": "Maule", "16": "Ñuble", "8": "Biobío",
    "9": "La Araucanía", "14": "Los Ríos", "10": "Los Lagos", "11": "Aysén", "12": "Magallanes",
}


def numero(valor):
    """Acepta coma decimal. Devuelve None si no es un número finito."""
    try:
        n = float(str(valor).replace(",", "."))
    except ValueError:
        return None
    return n if math.isfinite(n) else None


def texto(valor, largo=120):
    return " ".join(str(valor or "").split())[:largo]


def marca(valor):
    m = texto(valor, 60) or "Sin bandera"
    return MARCAS.get(m.upper(), m.title() if m.isupper() and len(m) > 5 else m)


def informado(precio):
    """Fecha y hora que declara la bencinera, como "AAAA-MM-DDTHH:MM". Vacío si no sirve."""
    try:
        fecha = date.fromisoformat(str(precio.get("fecha_actualizacion"))).isoformat()
    except ValueError:
        return ""
    hora = str(precio.get("hora_actualizacion") or "")[:5]
    if not (len(hora) == 5 and hora[2] == ":" and hora[:2].isdigit() and hora[3:].isdigit()):
        hora = "00:00"
    return f"{fecha}T{hora}"


def precios_validos(estacion, hoy, descartes):
    """{código: (precio, informado)} de los códigos de interés (incluye autoservicio), sin filtrar antigüedad."""
    crudos = estacion.get("precios")
    validos = {}
    if not isinstance(crudos, dict):
        return validos
    limite = (hoy + timedelta(days=1)).isoformat()
    for combustible in COMBUSTIBLES:
        for codigo in (combustible, "A" + combustible):
            p = crudos.get(codigo)
            if not isinstance(p, dict):
                continue
            valor, cuando = numero(p.get("precio")), informado(p)
            if valor is None or not RANGO[0] < valor < RANGO[1]:
                descartes["precio_imposible"] += 1
            elif not cuando or cuando[:10] > limite:
                descartes["fecha_invalida"] += 1
            else:
                validos[codigo] = (round(valor), cuando)
    return validos


def limpiar(estaciones, hoy):
    """Devuelve (filas vigentes, precios por estación para el historial, conteo de descartes)."""
    filas, observados, descartes, vistos = [], {}, Counter(), set()
    for e in estaciones:
        if not isinstance(e, dict):
            descartes["registro_invalido"] += 1
            continue
        ident = texto(e.get("codigo"), 20)
        if not ident or ident in vistos:
            descartes["sin_codigo_o_repetida"] += 1
            continue
        vistos.add(ident)
        if e.get("en_mantenimiento"):
            descartes["en_mantenimiento"] += 1
            continue
        u = e.get("ubicacion") or {}
        lat, lon = numero(u.get("latitud")), numero(u.get("longitud"))
        if lat is None or lon is None or not (-56 < lat < -17 and -76 < lon < -66):
            descartes["sin_ubicacion_en_chile"] += 1
            continue
        validos = precios_validos(e, hoy, descartes)
        vigentes = {}
        for combustible in COMBUSTIBLES:
            desde = (hoy - timedelta(days=VIGENCIA[combustible])).isoformat()
            opciones = []
            for codigo in (combustible, "A" + combustible):
                if codigo not in validos:
                    continue
                valor, cuando = validos[codigo]
                if cuando[:10] < desde:
                    descartes["precio_vencido"] += 1
                else:
                    opciones.append((valor, codigo != combustible, cuando))
            if opciones:
                valor, auto, cuando = min(opciones)  # a igual precio, gana el asistido
                vigentes[combustible] = [valor, cuando, int(auto)]
        if validos:
            observados[ident] = validos
        if not vigentes:
            descartes["sin_precios_vigentes"] += 1
            continue
        direccion = texto(u.get("direccion"))
        region = str(u.get("codigo_region") or "").lstrip("0")
        filas.append({
            "id": ident,
            "lat": round(lat, 5),
            "lon": round(lon, 5),
            "marca": marca((e.get("distribuidor") or {}).get("marca")),
            "dir": direccion.title() if direccion.isupper() else direccion,
            "comuna": texto(u.get("nombre_comuna"), 60),
            "cc": texto(u.get("codigo_comuna"), 6),
            "region": REGIONES.get(region, texto(u.get("nombre_region"), 60)),
            "rc": region,
            "p": vigentes,
        })
    filas.sort(key=lambda f: f["id"])
    return filas, observados, dict(sorted(descartes.items()))
