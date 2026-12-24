"""Usa solo muestras guardadas o inventadas. Nunca llama a la API real."""
import io
import json
import tempfile
import unittest
import urllib.error
from collections import Counter
from datetime import date, datetime, timezone
from pathlib import Path
from unittest import mock

from datos import cne
from datos.actualizar import procesar
from datos.historial import agregar_cambios, agregar_dia, resumen
from datos.limpiar import limpiar, numero

HOY = date(2026, 12, 23)
AHORA = datetime(2026, 12, 23, 18, 0, tzinfo=timezone.utc)
MUESTRA = json.loads((Path(__file__).parent / "muestra_cne.json").read_text("utf-8"))


def precio(valor, fecha="2026-12-20", hora="08:00:00"):
    return {"precio": valor, "fecha_actualizacion": fecha, "hora_actualizacion": hora}


def estacion(codigo="a1", precios=None, lat="-33.45", lon="-70.66", **extra):
    return {
        "codigo": codigo,
        "distribuidor": {"marca": "COPEC"},
        "ubicacion": {"nombre_comuna": "Santiago", "codigo_comuna": "13101", "codigo_region": "13",
                      "direccion": "CALLE FALSA 123", "latitud": lat, "longitud": lon},
        "precios": {"93": precio("1550.000")} if precios is None else precios,
        **extra,
    }


class Limpieza(unittest.TestCase):
    def una(self, **kwargs):
        filas, observados, descartes = limpiar([estacion(**kwargs)], HOY)
        return (filas[0] if filas else None), observados, descartes

    def test_coma_decimal(self):
        fila, _, _ = self.una(lat="-32,873774", lon="-71,2423")
        self.assertEqual((fila["lat"], fila["lon"]), (-32.87377, -71.2423))

    def test_numero_rechaza_basura(self):
        for valor in (None, "", "abc", "nan", "inf"):
            self.assertIsNone(numero(valor))

    def test_precios_imposibles(self):
        for malo in ("153.100", "15018.000", "1.000", "0", None):
            fila, observados, descartes = self.una(precios={"93": precio(malo)})
            self.assertIsNone(fila, malo)
            self.assertEqual(observados, {})
            self.assertEqual(descartes["precio_imposible"], 1)

    def test_sin_precios(self):
        for vacio in (None, {}):
            filas, _, descartes = limpiar([{**estacion(), "precios": vacio}], HOY)
            self.assertEqual(filas, [])
            self.assertEqual(descartes["sin_precios_vigentes"], 1)

    def test_vigencia_por_combustible(self):
        fila, observados, descartes = self.una(precios={
            "93": precio("1550", "2026-12-01"),  # 22 días: vencido
            "95": precio("1590", "2026-12-02"),  # 21 días: vigente
            "DI": precio("1400", "2026-11-11"),  # 42 días: vigente
        })
        self.assertEqual(sorted(fila["p"]), ["95", "DI"])
        self.assertEqual(descartes["precio_vencido"], 1)
        self.assertIn("93", observados["a1"], "el historial sí conserva el precio antiguo observado")

    def test_fecha_futura_o_rota(self):
        for fecha in ("2027-01-10", "ayer", None):
            fila, _, descartes = self.una(precios={"93": precio("1550", fecha)})
            self.assertIsNone(fila)
            self.assertEqual(descartes["fecha_invalida"], 1)

    def test_autoservicio_si_es_mas_barato(self):
        fila, observados, _ = self.una(precios={"93": precio("1550"), "A93": precio("1520")})
        self.assertEqual(fila["p"]["93"], [1520, "2026-12-20T08:00", 1])
        self.assertEqual(sorted(observados["a1"]), ["93", "A93"])

    def test_descarta_fuera_de_chile_repetidas_y_en_mantenimiento(self):
        filas, _, descartes = limpiar(
            [estacion("a"), estacion("a"), estacion("b", lat="40.4", lon="-3.7"),
             estacion("c", en_mantenimiento=1), estacion("")], HOY)
        self.assertEqual([f["id"] for f in filas], ["a"])
        self.assertEqual(descartes, {"en_mantenimiento": 1, "sin_codigo_o_repetida": 2, "sin_ubicacion_en_chile": 1})

    def test_muestra_real(self):
        filas, _, descartes = limpiar(MUESTRA, HOY)
        self.assertGreater(len(filas), 10)
        self.assertGreater(descartes["precio_imposible"], 0)
        self.assertGreater(descartes["sin_precios_vigentes"], 0)
        for f in filas:
            for valor, _, _ in f["p"].values():
                self.assertTrue(700 < valor < 3500)


class Historial(unittest.TestCase):
    def test_solo_cuando_cambia(self):
        h = {}
        self.assertEqual(agregar_cambios(h, {"a": {"93": (1550, "t1")}}, "v1"), 1)
        self.assertEqual(agregar_cambios(h, {"a": {"93": (1550, "t2")}}, "v2"), 0)
        self.assertEqual(agregar_cambios(h, {"a": {"93": (1560, "t3")}}, "v3"), 1)
        self.assertEqual(h["a"]["93"], [["t1", 1550, "v1"], ["t3", 1560, "v3"]])

    def test_mediana_y_cantidad(self):
        filas = [{"p": {"93": [v, "", 0]}} for v in (1500, 1520, 1600)]
        self.assertEqual(resumen(filas), {"93": [1520, 3]})

    def test_mismo_dia_reemplaza(self):
        dias = agregar_dia([{"fecha": "2026-12-22"}, {"fecha": "2026-12-23", "x": 1}], {"fecha": "2026-12-23", "x": 2})
        self.assertEqual(dias, [{"fecha": "2026-12-22"}, {"fecha": "2026-12-23", "x": 2}])


class Descarga(unittest.TestCase):
    def test_estado_con_codigo_200(self):
        with self.assertRaises(SystemExit):
            cne.lista_completa({"status": "Token is Expired"})

    def test_menos_de_mil(self):
        with self.assertRaises(SystemExit):
            cne.lista_completa([{}] * 999)
        self.assertEqual(len(cne.lista_completa({"data": [{}] * 1000})), 1000)

    def test_error_no_filtra_credenciales(self):
        error = urllib.error.HTTPError("u", 401, "no", {}, io.BytesIO())
        with mock.patch("urllib.request.urlopen", side_effect=error):
            with self.assertRaises(SystemExit) as cm:
                cne.pedir("/api/login", {"email": "persona@ejemplo.cl", "password": "secreto"})
        self.assertNotIn("secreto", str(cm.exception))
        self.assertNotIn("persona", str(cm.exception))

    def test_reintenta_y_se_rinde(self):
        with mock.patch("urllib.request.urlopen", side_effect=urllib.error.URLError("x")) as abrir:
            with self.assertRaises(SystemExit):
                cne.pedir("/api/v4/estaciones", token="t", espera=0)
        self.assertEqual(abrir.call_count, 3)


class Procesar(unittest.TestCase):
    def test_escribe_y_no_toca_nada_si_falla(self):
        with tempfile.TemporaryDirectory() as carpeta:
            procesar(MUESTRA, carpeta, AHORA, minimo=5)
            antes = {p: p.read_bytes() for p in Path(carpeta).rglob("*") if p.is_file()}
            self.assertEqual(sorted(p.name for p in antes),
                             ["diario-2026.jsonl", "estaciones.json", "estaciones.json", "meta.json"])
            for respuesta in ({"status": "Token is Invalid"}, MUESTRA[:3], []):
                with self.assertRaises(SystemExit):
                    procesar(respuesta, carpeta, AHORA, minimo=5)
            self.assertEqual(antes, {p: p.read_bytes() for p in Path(carpeta).rglob("*") if p.is_file()})

    def test_repetir_no_agrega_cambios(self):
        with tempfile.TemporaryDirectory() as carpeta:
            self.assertGreater(procesar(MUESTRA, carpeta, AHORA, minimo=5)["cambios"], 0)
            self.assertEqual(procesar(MUESTRA, carpeta, AHORA, minimo=5)["cambios"], 0)


if __name__ == "__main__":
    unittest.main()
