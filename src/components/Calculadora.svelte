<script lang="ts">
  import { onMount } from 'svelte';
  import { COMUNA_EJEMPLO, MIN_PARA_CONCLUIR, RADIO_KM, ruta } from '../config';
  import { comparar, TEXTO_VEREDICTO, type Evaluada } from '../lib/calculo';
  import {
    buscarComuna,
    marcasFrecuentes,
    cercanas,
    cortes,
    decodificar,
    NOMBRE_COMBUSTIBLE,
    type Cercana,
    type Comuna,
    type DatosSitio,
    type Estacion,
  } from '../lib/datos';
  import { kilometros, peso } from '../lib/formato';
  import { opcionesDe, positivo, PREFERENCIAS, guardar, leerGuardado, leerPreferencias } from '../lib/preferencias';
  import { slug } from '../lib/resumen';
  import type { Vista } from '../lib/mapa';
  import Ajustes from './Ajustes.svelte';
  import Mapa from './Mapa.svelte';
  import '../styles/calculadora.css';

  interface Lugar {
    tipo: 'ejemplo' | 'comuna' | 'gps' | 'mapa';
    lat: number;
    lon: number;
    nombre: string;
  }

  let estaciones = $state.raw<Estacion[]>([]);
  let comunas = $state.raw<Comuna[]>([]);
  let carga = $state<'cargando' | 'lista' | 'error'>('cargando');
  let lugar = $state.raw<Lugar | null>(null);
  let textoComuna = $state('');
  let prefs = $state({ ...PREFERENCIAS });
  let avisoUbicacion = $state('');
  let buscandoUbicacion = $state(false);
  let verTodas = $state(false);
  let veredictoVisible = $state(true);
  let tarjeta = $state<HTMLElement>();

  const marcas = $derived(marcasFrecuentes(estaciones));

  const candidatas = $derived(lugar ? cercanas(estaciones, lugar, prefs.combustible, RADIO_KM) : []);

  const resultado = $derived(comparar(candidatas, opcionesDe(prefs)));

  const concluye = $derived(candidatas.length >= MIN_PARA_CONCLUIR);
  const masBarata = $derived(
    resultado?.todas.reduce((a, b) => (b.precioFinal < a.precioFinal ? b : a)),
  );
  // Sin conclusiones: solo precios, de menor a mayor.
  const lista = $derived.by(() => {
    if (!resultado) return [];
    const orden = concluye ? resultado.todas : [...resultado.todas].sort((a, b) => a.precioFinal - b.precioFinal);
    if (verTodas) return orden;
    const primeras = orden.slice(0, 5);
    if (concluye && !primeras.includes(resultado.cercana)) primeras[4] = resultado.cercana;
    return primeras;
  });

  const resumen = $derived.by(() => {
    if (!resultado) return '';
    if (!concluye) return `${candidatas.length} bencineras cerca: muy pocas para concluir.`;
    const t = TEXTO_VEREDICTO[resultado.veredicto];
    return resultado.veredicto === 'quedate' ? t : `${t}: ahorro estimado ${peso(resultado.mejor.ahorro)}`;
  });

  const nombre = (e: Cercana) => `${e.marca}, ${e.direccion || e.comuna}`;
  const comoLlegar = (e: Cercana) => `https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}`;
  const fecha = (iso: string) => iso.split('-').reverse().join('-');

  function diferencia(e: Evaluada<Cercana>): string {
    if (!resultado) return '';
    if (e === resultado.cercana) return 'La más cercana';
    if (!concluye) return '';
    return e.ahorro >= 0 ? `Ahorras ${peso(e.ahorro)}` : `Pierdes ${peso(-e.ahorro)}`;
  }

  function elegirComuna(aproximada: boolean) {
    const c = buscarComuna(comunas, textoComuna, aproximada);
    if (!c) return;
    textoComuna = c.nombre;
    lugar = { tipo: 'comuna', lat: c.lat, lon: c.lon, nombre: c.nombre };
    avisoUbicacion = '';
    verTodas = false;
  }

  function usarUbicacion() {
    avisoUbicacion = '';
    if (!navigator.geolocation) {
      avisoUbicacion = 'Tu navegador no permite ubicarte. Escribe tu comuna.';
      return;
    }
    buscandoUbicacion = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        buscandoUbicacion = false;
        textoComuna = '';
        lugar = { tipo: 'gps', lat: coords.latitude, lon: coords.longitude, nombre: 'tu ubicación' };
      },
      () => {
        buscandoUbicacion = false;
        avisoUbicacion = 'No pudimos ubicarte. Escribe tu comuna.';
      },
      { timeout: 10_000, maximumAge: 60_000 },
    );
  }

  async function cargarDatos() {
    carga = 'cargando';
    try {
      const respuesta = await fetch(ruta('datos/estaciones.json'));
      if (!respuesta.ok) throw new Error(String(respuesta.status));
      ({ estaciones, comunas } = decodificar((await respuesta.json()) as DatosSitio));
      const deEnlace = comunas.find((c) => slug(c.nombre) === pedida);
      if (deEnlace) textoComuna = deEnlace.nombre;
      // Lo escrito mientras llegaban los precios puede estar incompleto.
      else if (document.activeElement?.id !== 'comuna') textoComuna = buscarComuna(comunas, textoComuna, true)?.nombre ?? textoComuna;
      const inicial = buscarComuna(comunas, textoComuna) ?? buscarComuna(comunas, COMUNA_EJEMPLO) ?? comunas[0];
      if (inicial) {
        const esEjemplo = !textoComuna;
        lugar = { tipo: esEjemplo ? 'ejemplo' : 'comuna', lat: inicial.lat, lon: inicial.lon, nombre: inicial.nombre };
      }
      carga = 'lista';
    } catch {
      carga = 'error';
    }
  }

  let pedida = '';

  function restaurar() {
    const g = leerGuardado();
    prefs = leerPreferencias(g);
    if (typeof g.comuna === 'string') textoComuna = g.comuna;
    // Desde la página de una comuna se llega con ?comuna=…
    pedida = new URLSearchParams(location.search).get('comuna') ?? '';
  }

  let restaurado = false;
  $effect(() => {
    // Solo preferencias y comuna: la ubicación exacta no se guarda.
    const g = { ...prefs, comuna: lugar?.tipo === 'comuna' ? lugar.nombre : undefined };
    if (restaurado && carga === 'lista') guardar(g);
  });

  onMount(() => {
    restaurar();
    restaurado = true;
    void cargarDatos();
    const ojo = new IntersectionObserver(([x]) => (veredictoVisible = x!.isIntersecting));
    ojo.observe(tarjeta!);
    return () => ojo.disconnect();
  });

  function elegirPunto(lat: number, lon: number) {
    textoComuna = '';
    lugar = { tipo: 'mapa', lat, lon, nombre: 'el punto que marcaste' };
  }

  const vista = $derived.by((): Vista | null => {
    if (!lugar) return null;
    return {
      estaciones,
      combustible: prefs.combustible,
      punto: lugar,
      limites: cortes((resultado?.todas ?? []).map((e) => e.precioFinal)),
      cercana: resultado?.cercana ?? null,
      mejor: concluye ? (resultado?.mejor ?? null) : null,
      descuento: opcionesDe(prefs).descuento ?? null,
    };
  });

  const rango = $derived.by(() => {
    const p = (resultado?.todas ?? []).map((e) => e.precioFinal);
    return p.length ? [Math.min(...p), Math.max(...p)] : null;
  });
</script>

<div class="ancho calc">
  <section
    class="veredicto"
    class:neutro={!resultado || !concluye}
    bind:this={tarjeta}
    aria-labelledby="titulo-veredicto"
  >
    {#if carga === 'error'}
      <h2 id="titulo-veredicto">No pudimos cargar los precios</h2>
      <p>Revisa tu conexión.</p>
      <button type="button" onclick={cargarDatos}>Intentar de nuevo</button>
    {:else if carga === 'cargando' || !lugar}
      <h2 id="titulo-veredicto">Sacando la cuenta…</h2>
    {:else if !resultado}
      <h2 id="titulo-veredicto">No hay precios cerca</h2>
      <p>No encontramos {NOMBRE_COMBUSTIBLE[prefs.combustible]} a menos de {RADIO_KM} km de {lugar.nombre}. Cambia de combustible o de lugar.</p>
    {:else if !concluye}
      <p class="donde">Desde {lugar.nombre}</p>
      <h2 id="titulo-veredicto">Muy pocas para concluir</h2>
      <p>
        Hay {candidatas.length} {candidatas.length === 1 ? 'bencinera' : 'bencineras'} a menos de {RADIO_KM} km. Te
        mostramos sus precios, pero con menos de {MIN_PARA_CONCLUIR} no decimos cuál conviene.
      </p>
    {:else}
      {@const { cercana, mejor } = resultado}
      <p class="donde">
        {lugar.tipo === 'ejemplo' ? `Ejemplo desde ${lugar.nombre}: elige tu comuna` : `Desde ${lugar.nombre}`}
      </p>
      <h2 id="titulo-veredicto">{TEXTO_VEREDICTO[resultado.veredicto]}</h2>
      {#if resultado.veredicto === 'quedate'}
        <p class="clave">Carga en la más cercana.</p>
        <p>
          {nombre(cercana.estacion)}, a {kilometros(cercana.estacion.km)}: <strong>{peso(cercana.precioFinal)}</strong> por
          litro.
          {#if masBarata && masBarata.precioFinal < cercana.precioFinal}
            La más barata cuesta {peso(cercana.precioFinal - masBarata.precioFinal)} menos por litro, pero está a
            {kilometros(masBarata.estacion.km)} y el viaje se come la diferencia.
          {/if}
        </p>
      {:else}
        <p class="clave">Ahorras {peso(mejor.ahorro)} <span>(estimado)</span></p>
        <p>
          {nombre(mejor.estacion)}, a {kilometros(mejor.estacion.km)}: <strong>{peso(mejor.precioFinal)}</strong> por
          litro, contra {peso(cercana.precioFinal)} en la más cercana. Ya descontamos el viaje.
        </p>
      {/if}
      <p class="letra">
        Precio informado el {fecha(mejor.estacion.informado)}{mejor.estacion.autoservicio ? ', en autoservicio' : ''}.
        Distancia estimada.
      </p>
      <a class="ir" href={comoLlegar(mejor.estacion)} rel="noopener noreferrer">Cómo llegar</a>
    {/if}
  </section>
  <p class="oculto" aria-live="polite">{resumen}</p>

  <form class="controles" onsubmit={(e) => (e.preventDefault(), elegirComuna(true))}>
    <div class="todo">
      <label for="comuna">Tu comuna</label>
      <input
        id="comuna"
        list="comunas"
        autocomplete="off"
        placeholder="Escribe tu comuna"
        bind:value={textoComuna}
        oninput={() => elegirComuna(false)}
        onchange={() => elegirComuna(true)}
        onfocus={(e) => e.currentTarget.select()}
      />
      <datalist id="comunas">
        {#each comunas as c (c.codigo)}<option value={c.nombre}></option>{/each}
      </datalist>
    </div>
    <button type="button" class="todo" onclick={usarUbicacion} disabled={buscandoUbicacion || carga !== 'lista'}>
      {buscandoUbicacion ? 'Ubicándote…' : 'Usar mi ubicación'}
    </button>
    <p class="todo letra" role="status">
      {avisoUbicacion || 'Tu ubicación no se envía ni se guarda. El mapa sí pide a su proveedor las imágenes de la zona que ves.'}
    </p>

    <Ajustes bind:prefs {marcas} />
  </form>

  <section class="listado" aria-labelledby="titulo-lista">
    <h2 id="titulo-lista">{concluye ? 'De la que más conviene en adelante' : 'Precios cerca'}</h2>
    <ol>
      {#each lista as e (e.estacion.id)}
        <li class:destacada={concluye && e === resultado?.mejor}>
          <a href={comoLlegar(e.estacion)} rel="noopener noreferrer">
            <strong>{peso(e.precioFinal)}</strong>
            <span>{e.estacion.marca}<small>{e.estacion.direccion}, {e.estacion.comuna}</small></span>
            <em>{diferencia(e)}<small>a {kilometros(e.estacion.km)}</small></em>
          </a>
        </li>
      {/each}
    </ol>
    {#if candidatas.length > 5}
      <button type="button" aria-expanded={verTodas} onclick={() => (verTodas = !verTodas)}>
        {verTodas ? 'Ver menos' : `Ver las ${candidatas.length} bencineras cercanas`}
      </button>
    {/if}
  </section>

  <Mapa activo={carga === 'lista'} {vista} {rango} ayuda="Toca el mapa para mover tu punto." alElegirPunto={elegirPunto} />
</div>

{#if !veredictoVisible && resultado && concluye}
  <button type="button" class="flotante" onclick={() => tarjeta?.scrollIntoView({ behavior: 'smooth' })}>
    <span>{resumen}</span><span>Ver</span>
  </button>
{/if}
