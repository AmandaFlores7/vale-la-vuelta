"""Cliente de la API de la CNE. Nunca escribe credenciales ni el token en los mensajes."""
import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request

from .limpiar import REGLAS

API = "https://api.cne.cl"
MIN_ESTACIONES = REGLAS["minimo_estaciones"]  # menos que esto es una respuesta incompleta
USER_AGENT = "vale-la-vuelta/1.0"


class ErrorDescarga(SystemExit):
    """Termina el proceso con un mensaje, sin traceback."""


def pedir(ruta, datos=None, token=None, espera=5):
    cabeceras = {"Accept": "application/json", "User-Agent": USER_AGENT}
    if token:
        cabeceras["Authorization"] = f"Bearer {token}"
    cuerpo = urllib.parse.urlencode(datos).encode() if datos else None
    for intento in range(3):
        try:
            peticion = urllib.request.Request(API + ruta, cuerpo, cabeceras)
            with urllib.request.urlopen(peticion, timeout=60) as respuesta:
                return json.load(respuesta)
        except urllib.error.HTTPError as error:
            if error.code in (401, 403, 422) or intento == 2:
                raise ErrorDescarga(f"La CNE respondió {error.code} en {ruta}") from None
        except (urllib.error.URLError, TimeoutError, ValueError) as error:
            if intento == 2:
                raise ErrorDescarga(f"No se pudo leer {ruta}: {type(error).__name__}") from None
        time.sleep(espera * (intento + 1))


def lista_completa(respuesta, minimo=MIN_ESTACIONES):
    """La API avisa errores de token con código 200 y {"status": "..."}."""
    if isinstance(respuesta, dict):
        respuesta = respuesta.get("data")
    if not isinstance(respuesta, list) or len(respuesta) < minimo:
        raise ErrorDescarga("La CNE respondió sin la lista completa de estaciones")
    return respuesta


def descargar():
    email, clave = os.getenv("CNE_EMAIL"), os.getenv("CNE_PASSWORD")
    if not email or not clave:
        raise ErrorDescarga("Faltan los secretos CNE_EMAIL y CNE_PASSWORD")
    sesion = pedir("/api/login", {"email": email, "password": clave})
    token = sesion.get("token") if isinstance(sesion, dict) else None
    if not token:
        raise ErrorDescarga("La CNE no aceptó el correo o la contraseña")
    return lista_completa(pedir("/api/v4/estaciones", token=token))
