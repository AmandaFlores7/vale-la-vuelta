/** Todo lo de MapLibre vive aquí y se descarga aparte, después del veredicto. */
import {
  LngLatBounds,
  Map as Mapa,
  Marker,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type MapLayerMouseEvent,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { ESTILOS_MAPA } from '../config';
import { precioConDescuento, type Descuento, type Evaluada } from './calculo';
import { nivel, type Cercana, type Estacion } from './datos';
import type { Punto } from './distancia';
import { peso } from './formato';

setWorkerUrl(workerUrl);

const COLORES = ['#00796b', '#56ae9c', '#b9b29d', '#e8793a', '#c22a1c'];
const ESPERA_MS = 20_000;

export interface Vista {
  estaciones: readonly Estacion[];
  combustible: number;
  punto: Punto;
  limites: number[];
  cercana: Evaluada<Cercana> | null;
  mejor: Evaluada<Cercana> | null;
  descuento: Descuento | null;
  /** Solo en la ruta: se dibuja una línea recta desde `punto`. */
  destino?: Punto | null;
  rotuloPunto?: string;
  rotuloCercana?: string;
}

export interface ControlMapa {
  mostrar(vista: Vista): void;
  destruir(): void;
}

interface Avisos {
  alCargar(): void;
  alFallar(): void;
  alElegirPunto(lat: number, lon: number): void;
}

function esOscuro(): boolean {
  const t = document.documentElement.dataset.theme;
  return t ? t === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
}

function etiqueta(clase: string, texto: string): HTMLElement {
  const el = document.createElement('div');
  el.className = `marca-mapa ${clase}`;
  el.textContent = texto;
  return el;
}

export function crearMapa(contenedor: HTMLElement, avisos: Avisos): ControlMapa {
  const sistema = matchMedia('(prefers-color-scheme: dark)');
  let oscuro = esOscuro();
  const map = new Mapa({
    container: contenedor,
    style: oscuro ? ESTILOS_MAPA.oscuro : ESTILOS_MAPA.claro,
    center: [-70.65, -33.45],
    zoom: 11,
    // En pantallas táctiles, un dedo mueve la página y dos mueven el mapa.
    cooperativeGestures: matchMedia('(pointer: coarse)').matches,
    locale: {
      'CooperativeGesturesHandler.MobileHelpText': 'Usa dos dedos para mover el mapa',
      'CooperativeGesturesHandler.WindowsHelpText': 'Usa Ctrl y la rueda para acercar',
      'CooperativeGesturesHandler.MacHelpText': 'Usa ⌘ y la rueda para acercar',
      'NavigationControl.ZoomIn': 'Acercar',
      'NavigationControl.ZoomOut': 'Alejar',
      'Map.Title': 'Mapa interactivo',
    },
  });
  map.addControl(new NavigationControl({ showCompass: false }), 'bottom-right');

  let vista: Vista | null = null;
  let listo = false;
  let encuadrado = '';
  let marcadores: Marker[] = [];

  const plazo = setTimeout(() => !listo && avisos.alFallar(), ESPERA_MS);

  function puntos() {
    const v = vista!;
    return {
      type: 'FeatureCollection' as const,
      features: v.estaciones.flatMap((e) => {
        const p = e.precios[v.combustible];
        if (!p) return [];
        const precio = precioConDescuento(p[0], e.marca, v.descuento ?? undefined);
        return [
          {
            type: 'Feature' as const,
            geometry: { type: 'Point' as const, coordinates: [e.lon, e.lat] },
            properties: { id: e.id, color: COLORES[nivel(precio, v.limites)]! },
          },
        ];
      }),
    };
  }

  function dibujarTramo() {
    const { punto, destino } = vista!;
    const data = {
      type: 'FeatureCollection' as const,
      features: destino
        ? [
            {
              type: 'Feature' as const,
              geometry: { type: 'LineString' as const, coordinates: [[punto.lon, punto.lat], [destino.lon, destino.lat]] },
              properties: {},
            },
          ]
        : [],
    };
    const fuente = map.getSource<GeoJSONSource>('tramo');
    if (fuente) fuente.setData(data);
    else {
      map.addSource('tramo', { type: 'geojson', data });
      map.addLayer({
        id: 'tramo',
        type: 'line',
        source: 'tramo',
        paint: { 'line-color': oscuro ? '#ffd21f' : '#0b4a54', 'line-width': 3, 'line-dasharray': [2, 2] },
      });
    }
  }

  function dibujar() {
    if (!listo || !vista) return;
    dibujarTramo();
    const fuente = map.getSource<GeoJSONSource>('estaciones');
    if (fuente) fuente.setData(puntos());
    else {
      map.addSource('estaciones', { type: 'geojson', data: puntos() });
      map.addLayer({
        id: 'estaciones',
        type: 'circle',
        source: 'estaciones',
        paint: {
          'circle-color': ['get', 'color'],
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 3, 10, 5, 13, 9],
          'circle-stroke-width': 1.5,
          'circle-stroke-color': oscuro ? '#08262c' : '#ffffff',
        },
      });
    }

    for (const m of marcadores) m.remove();
    const { punto, destino, cercana, mejor } = vista;
    const poner = (el: HTMLElement, p: Punto, abajo = false) =>
      new Marker({ element: el, anchor: abajo ? 'top' : 'bottom' }).setLngLat([p.lon, p.lat]).addTo(map);
    marcadores = [poner(etiqueta('yo', vista.rotuloPunto ?? 'Tú'), punto, true)];
    if (destino) marcadores.push(poner(etiqueta('yo', 'Destino'), destino, true));
    if (cercana && cercana.estacion.id !== mejor?.estacion.id) {
      marcadores.push(poner(etiqueta('cercana', `${vista.rotuloCercana ?? 'Cercana'} ${peso(cercana.precioFinal)}`), cercana.estacion));
    }
    if (mejor) marcadores.push(poner(etiqueta('mejor', `Conviene ${peso(mejor.precioFinal)}`), mejor.estacion));

    // Reencuadra solo cuando cambia el punto de partida o la recomendada.
    const clave = `${punto.lat},${punto.lon},${destino?.lat},${destino?.lon},${mejor?.estacion.id},${cercana?.estacion.id}`;
    if (clave === encuadrado) return;
    encuadrado = clave;
    const caja = new LngLatBounds([punto.lon, punto.lat], [punto.lon, punto.lat]);
    for (const e of [cercana, mejor]) if (e) caja.extend([e.estacion.lon, e.estacion.lat]);
    if (destino) caja.extend([destino.lon, destino.lat]);
    // En ruta, más aire abajo: ahí van los rótulos de los extremos y la atribución del mapa.
    const padding = destino ? { top: 70, left: 70, right: 70, bottom: 110 } : 70;
    map.fitBounds(caja, { padding, maxZoom: 14, animate: false });
  }

  map.on('style.load', () => {
    listo = true;
    clearTimeout(plazo);
    avisos.alCargar();
    dibujar();
  });
  map.on('error', () => !listo && avisos.alFallar());

  map.on('click', 'estaciones', (ev: MapLayerMouseEvent) => {
    const id = Number(ev.features?.[0]?.properties.id);
    const e = vista?.estaciones.find((x) => x.id === id);
    const p = e?.precios[vista!.combustible];
    if (!e || !p) return;
    // Los textos vienen de la API: se insertan como texto, nunca como HTML.
    const caja = document.createElement('div');
    const linea = (texto: string, negrita = false) => {
      const el = document.createElement(negrita ? 'strong' : 'div');
      el.textContent = texto;
      caja.append(el);
    };
    linea(e.marca, true);
    linea(`${e.direccion}, ${e.comuna}`);
    linea(`${peso(precioConDescuento(p[0], e.marca, vista!.descuento ?? undefined))} por litro`, true);
    linea(`Informado el ${p[1].split('-').reverse().join('-')}`);
    new Popup({ maxWidth: '260px' }).setLngLat([e.lon, e.lat]).setDOMContent(caja).addTo(map);
  });
  map.on('click', (ev) => {
    if (listo && map.getLayer('estaciones') && map.queryRenderedFeatures(ev.point, { layers: ['estaciones'] }).length) return;
    avisos.alElegirPunto(ev.lngLat.lat, ev.lngLat.lng);
  });

  const cambiarTema = () => {
    if (esOscuro() === oscuro) return;
    oscuro = !oscuro;
    listo = false;
    map.setStyle(oscuro ? ESTILOS_MAPA.oscuro : ESTILOS_MAPA.claro, { diff: false });
  };
  const observador = new MutationObserver(cambiarTema);
  observador.observe(document.documentElement, { attributeFilter: ['data-theme'] });
  sistema.addEventListener('change', cambiarTema);

  return {
    mostrar(nueva) {
      vista = nueva;
      dibujar();
    },
    destruir() {
      clearTimeout(plazo);
      observador.disconnect();
      sistema.removeEventListener('change', cambiarTema);
      map.remove();
    },
  };
}
