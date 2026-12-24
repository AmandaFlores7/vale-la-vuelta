export const NOMBRE = 'Vale la Vuelta';
export const REPOSITORIO = 'https://github.com/AmandaFlores7/vale-la-vuelta';
export const PREGUNTA = '¿Vale la pena desviarse?';

/** Proveedor del mapa. Se puede cambiar sin tocar código con PUBLIC_MAPA_CLARO y PUBLIC_MAPA_OSCURO. */
export const ESTILOS_MAPA = {
  claro: import.meta.env.PUBLIC_MAPA_CLARO || 'https://tiles.openfreemap.org/styles/positron',
  oscuro: import.meta.env.PUBLIC_MAPA_OSCURO || 'https://tiles.openfreemap.org/styles/dark',
};

/** Radio de búsqueda, en línea recta. */
export const RADIO_KM = 30;
/** Con menos bencineras que esto se muestran precios, pero no conclusiones. */
export const MIN_PARA_CONCLUIR = 5;
export const HORAS_AVISO = 24;
export const COMUNA_EJEMPLO = 'Ñuñoa';

/** Ruta interna respetando el subdirectorio donde esté publicado el sitio. */
export function ruta(camino = ''): string {
  return `${import.meta.env.BASE_URL.replace(/\/$/, '')}/${camino}`;
}
