# Vale la Vuelta

¿Vale la pena desviarse a cargar bencina más barata? Precios de la CNE, descontando el costo del viaje.

Este sitio no pertenece a la CNE ni a ENAP.

## Desarrollo

Requiere Node 24 y Python 3 (solo biblioteca estándar). En Windows usa `py` en vez de `python`.

```sh
npm ci
npm test                                        # cálculo, distancia y formato
npm run check                                   # tipos
npm run build
npm run e2e                                     # navegador, a 360 px y escritorio (usa Edge)
python -m unittest discover -s datos/tests -t . # limpieza e historial
```

Ningún test llama a la API real.

El sitio se construye con `.datos/` (o la carpeta que diga `DATOS_DIR`).

## Publicación

`.github/workflows/publicar.yml` corre cada hora y en cada push a `main`. En GitHub hay que:

1. En Settings → Pages, elegir **Source: GitHub Actions**.
2. En Settings → Secrets and variables → Actions, crear `CNE_EMAIL` y `CNE_PASSWORD`.
3. Tener las ramas `main` y `datos` subidas.

La dirección y el subdirectorio se toman solos de la configuración de Pages, también con dominio propio.
El proveedor del mapa se cambia con `PUBLIC_MAPA_CLARO` y `PUBLIC_MAPA_OSCURO`.

## Datos

`python -m datos.actualizar` descarga, limpia y escribe en `.datos/` (variables `CNE_EMAIL` y `CNE_PASSWORD`).
La carpeta `.datos/` es la rama `datos` del repositorio:

```sh
git worktree add .datos datos
```

| Archivo | Contenido |
|---|---|
| `estaciones.json` | Estaciones con precios vigentes: `"p": {"93": [precio, informado, autoservicio]}` |
| `meta.json` | Hora de la última descarga y conteo de datos descartados |
| `historial/estaciones.json` | Por estación y código: `[informado, precio, visto]`, solo cuando el precio cambia |
| `historial/diario-AAAA.jsonl` | Mediana y cantidad por día: país, región y comuna |

`informado` es la fecha y hora (de Chile) que declara la bencinera; `visto` es cuando lo descargamos (UTC).
El historial conserva los precios válidos aunque ya estén vencidos.

### Limpieza

- Se descartan precios fuera de $700 a $3.500, fechas ilegibles o futuras, ubicaciones fuera de Chile,
  estaciones repetidas o marcadas en mantención.
- Un precio deja de estar vigente a los 21 días (bencinas) o 42 (diésel) sin actualizarse.
- Si hay autoservicio más barato, se usa ese.
- Si la CNE falla o llegan menos de 1.000 estaciones, no se escribe nada.

### Origen del historial inicial

Del 16 al 24 de diciembre de 2026 se reconstruyó con respuestas de la API de la CNE guardadas en
[precios-combustible](https://github.com/estebanmarchant16-gif/precios-combustible) (MIT), usando
`python -m datos.importar_historial CARPETA`.

## Estimación de ENAP

Cada miércoles hay que actualizar a mano `datos/enap.json` (`publicado`, `desde`, `fuente` y la variación
por combustible) con el [informe de ENAP](https://www.enap.cl/informacion-comercial/informe-semanal-de-precios)
y hacer push. Si el miércoles en la noche sigue la estimación anterior, `.github/workflows/recordar-enap.yml` abre una
incidencia en el repositorio y GitHub avisa por correo.

Las reglas de limpieza están en `datos/reglas.json` y el sitio las publica en la metodología.
Los datos de prueba del navegador se regeneran con `python -m e2e.generar_datos`.

## Comunas vecinas

`src/data/vecinas.json` se genera con `python -m datos.vecinas comunas_final.zip` a partir de la
[División comunal de la Biblioteca del Congreso Nacional](https://www.bcn.cl/siit/mapas_vectoriales/index_html)
(uso libre citando la fuente; material referencial). El archivo original no se guarda aquí.

## Buscadores

El sitio publica `sitemap.xml`. Hay que enviarlo desde Search Console; bajo un subdirectorio de github.io
un `robots.txt` propio no tiene efecto.

## Condiciones

Los términos comerciales de la API de la CNE no están claros: consultar a soporteapi@cne.cl antes de
agregar cualquier forma de monetización.
