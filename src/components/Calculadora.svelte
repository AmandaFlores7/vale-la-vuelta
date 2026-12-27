<script lang="ts">
  import { onMount } from 'svelte';
  import { MIN_PARA_CONCLUIR, RADIO_KM, ruta } from '../config';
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
  import { PRIMERAS, siguienteTanda } from '../lib/tandas';
  import { opcionesDe, positivo, PREFERENCIAS, guardar, leerGuardado, leerPreferencias } from '../lib/preferencias';
  import { slug } from '../lib/resumen';
  import type { Vista } from '../lib/mapa';
  import Ajustes from './Ajustes.svelte';
  import Cuenta from './Cuenta.svelte';
  import Mapa from './Mapa.svelte';
  import '../styles/calculadora.css';

  interface Lugar {
    tipo: 'comuna' | 'gps' | 'mapa';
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
  let visibles = $state(PRIMERAS);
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
    const primeras = orden.slice(0, visibles);
    if (concluye && !primeras.includes(resultado.cercana)) primeras[primeras.length - 1] = resultado.cercana;
    return primeras;
  });

  const resumen = $derived.by(() => {
    if (!resultado) return '';
    if (!concluye) return `${candidatas.length} bencineras cerca: muy pocas para concluir.`;
    const t = TEXTO_VEREDICTO[resultado.veredicto];
    return resultado.veredicto === 'quedate' ? t : `${t}: ahorro estimado ${peso(resultado.mejor.ahorro)}`;
  });

  // Escala de las barras: la mayor diferencia de las que se ven.
  const tope = $derived(Math.max(1, ...lista.map((e) => Math.abs(e.ahorro))));

  const nombre = (e: Cercana) => `${e.marca}, ${e.direccion || e.comuna}`;
  const comoLlegar = (e: Cercana) => `https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}`;
  const fecha = (iso: string) => iso.split('-').reverse().join('-');

  function diferencia(e: Evaluada<Cercana>): string {
    if (!resultado) return '';
    if (e === resultado.cercana) return 'La más cercana';
    if (!concluye) return '';
    return e.ahorro >= 0 ? `Ahorras ${peso(e.ahorro)}` : `Pierdes ${peso(-e.ahorro)}`;
  }

  // Solo con una comuna elegida: la ubicación exacta no sale del navegador.
  const compartir = $derived.by(() => {
    if (lugar?.tipo !== 'comuna' || !resultado || !concluye) return '';
    const { cercana, mejor, veredicto } = resultado;
    const quedate = veredicto === 'quedate';
    const e = quedate ? cercana : mejor;
    const enlace = `${location.origin}${ruta()}?comuna=${slug(lugar.nombre)}&combustible=${prefs.combustible}`;
    const consejo = quedate ? 'carga en la más cercana' : `en mi carga ahorro unos ${peso(mejor.ahorro)}`;
    // El precio sin descuento: quien recibe el enlace puede no tenerlo.
    const texto = `${TEXTO_VEREDICTO[veredicto]} desde ${lugar.nombre} (${NOMBRE_COMBUSTIBLE[prefs.combustible]}): ${consejo}. ${nombre(e.estacion)}, ${peso(e.estacion.precio)} por litro.\n${enlace}`;
    return `https://wa.me/?text=${encodeURIComponent(texto)}`;
  });

  function elegirComuna(aproximada: boolean) {
    const c = buscarComuna(comunas, textoComuna, aproximada);
    if (!c) return;
    textoComuna = c.nombre;
    lugar = { tipo: 'comuna', lat: c.lat, lon: c.lon, nombre: c.nombre };
    avisoUbicacion = '';
    visibles = PRIMERAS;
  }

  /** La automática, al entrar, no bloquea el botón ni pisa lo que ya se eligió o escribió. */
  // La lista del navegador se filtra por lo escrito: con una comuna puesta no muestra las demás.
  // Por eso el campo se vacía al entrar y se repone al salir si no se eligió otra.
  function abrirLista(campo: HTMLInputElement) {
    if (lugar?.tipo === 'comuna' && textoComuna === lugar.nombre) textoComuna = '';
    else campo.select();
  }

  function cerrarLista() {
    if (!textoComuna && lugar?.tipo === 'comuna') textoComuna = lugar.nombre;
  }

  function usarUbicacion(automatica = false) {
    const tarde = () => automatica && (lugar !== null || textoComuna !== '');
    avisoUbicacion = '';
    if (!navigator.geolocation) {
      avisoUbicacion = 'Tu navegador no permite ubicarte. Escribe tu comuna.';
      return;
    }
    buscandoUbicacion = !automatica;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        buscandoUbicacion = false;
        if (tarde()) return;
        textoComuna = '';
        lugar = { tipo: 'gps', lat: coords.latitude, lon: coords.longitude, nombre: 'tu ubicación' };
      },
      () => {
        buscandoUbicacion = false;
        if (tarde()) return;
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
      const inicial = buscarComuna(comunas, textoComuna);
      if (inicial) lugar = { tipo: 'comuna', lat: inicial.lat, lon: inicial.lon, nombre: inicial.nombre };
      carga = 'lista';
      // Sin comuna guardada ni en el enlace, se pide la ubicación de inmediato.
      if (!lugar && !textoComuna) usarUbicacion(true);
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
    const enlace = new URLSearchParams(location.search);
    pedida = enlace.get('comuna') ?? '';
    // Un enlace compartido trae también el combustible.
    const combustible = enlace.get('combustible');
    if (combustible) prefs = leerPreferencias({ ...g, combustible: Number(combustible) });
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

<div class="calc inicio">
  <div class="banda">
    <form class="ancho controles" onsubmit={(e) => (e.preventDefault(), elegirComuna(true))}>
      <div class="comuna">
        <label class="oculto" for="comuna">Tu comuna</label>
        <div class="junto">
          <input
            id="comuna"
            list="comunas"
            autocomplete="off"
            placeholder={lugar?.tipo === 'comuna' ? lugar.nombre : 'Tu comuna'}
            bind:value={textoComuna}
            oninput={() => elegirComuna(false)}
            onchange={() => elegirComuna(true)}
            onfocus={(e) => abrirLista(e.currentTarget)}
            onblur={cerrarLista}
          />
          <datalist id="comunas">
            {#each comunas as c (c.codigo)}<option value={c.nombre}></option>{/each}
          </datalist>
          <button type="button" onclick={() => usarUbicacion()} disabled={buscandoUbicacion || carga !== 'lista'}>
            {buscandoUbicacion ? 'Ubicándote…' : 'Usar mi ubicación'}
          </button>
        </div>
      </div>

      <Ajustes bind:prefs {marcas} />
      <p class="todo letra" role="status">{avisoUbicacion || 'Tu ubicación no se envía ni se guarda.'}</p>
    </form>
  </div>

  <div class="ancho cuerpo">
    <section
      class={['veredicto', { neutro: !resultado || !concluye }]}
      bind:this={tarjeta}
      aria-labelledby="titulo-veredicto"
    >
      {#if carga === 'error'}
        <h2 id="titulo-veredicto">No pudimos cargar los precios</h2>
        <p>Revisa tu conexión.</p>
        <button type="button" onclick={cargarDatos}>Intentar de nuevo</button>
      {:else if carga === 'cargando'}
        <h2 id="titulo-veredicto">Cargando precios…</h2>
      {:else if !lugar}
        <h2 id="titulo-veredicto">¿Dónde estás?</h2>
        <p>Permite usar tu ubicación o escribe tu comuna. También puedes tocar un punto en el mapa.</p>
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
        {const { cercana, mejor } = $derived(resultado)}
        {const quedate = $derived(resultado.veredicto === 'quedate')}
        {const destino = $derived(quedate ? cercana : mejor)}
        <!-- Si conviene quedarse, la cuenta explica por qué no vale la pena ir a la más barata. -->
        {const otra = $derived(quedate ? (masBarata && masBarata.precioFinal < cercana.precioFinal ? masBarata : null) : mejor)}
        <p class="donde">Desde {lugar.nombre}</p>
        <h2 id="titulo-veredicto">{TEXTO_VEREDICTO[resultado.veredicto]}</h2>
        <p class="clave">
          {#if quedate}
            Carga en la más cercana
          {:else}
            Ahorras {peso(mejor.ahorro)} <span>(estimado)</span>
          {/if}
        </p>
        <p class="donde">
          {nombre(destino.estacion)} · a {kilometros(destino.estacion.km)} · <strong>{peso(destino.precioFinal)}</strong> por litro
        </p>
        <a class="ir" href={comoLlegar(destino.estacion)} rel="noopener noreferrer">
          {destino.estacion.marca === 'Sin bandera' ? 'Cómo llegar' : `Cómo llegar a ${destino.estacion.marca}`}
        </a>
        <p class="letra">
          Precio informado el {fecha(destino.estacion.informado)}{destino.estacion.autoservicio ? ', en autoservicio' : ''}.
          Distancia estimada.
        </p>
        {#if otra}
          <details class="detalle">
            <summary>Ver la cuenta</summary>
            {#if quedate}
              <p class="letra">
                La más barata cuesta {peso(cercana.precioFinal - otra.precioFinal)} menos por litro, pero está a
                {kilometros(otra.estacion.km)} y el viaje se come la diferencia.
              </p>
            {:else}
              <p class="letra">Contra {peso(cercana.precioFinal)} por litro en la más cercana. Ya descontamos el viaje.</p>
            {/if}
            <Cuenta
              titulo={quedate ? `Si vas a la más barata, ${otra.estacion.marca}` : 'La cuenta, comparada con la más cercana'}
              litros={opcionesDe(prefs).litros}
              alla={otra.precioFinal}
              base={cercana.precioFinal}
              rotuloBase="En la más cercana"
              rotuloViaje={prefs.tiempo ? 'Ir y volver, con tu tiempo' : 'Gastas de más en ir y volver'}
              ahorro={otra.ahorro}
            />
          </details>
        {/if}
        {#if compartir}
          <a class="compartir" href={compartir} target="_blank" rel="noopener noreferrer">Compartir por WhatsApp</a>
        {/if}
      {/if}
    </section>
    <p class="oculto" aria-live="polite">{resumen}</p>

    {#if resultado}
      <section class="listado" aria-labelledby="titulo-lista">
        <h2 id="titulo-lista">{concluye ? 'De la que más conviene en adelante' : 'Precios cerca'}</h2>
        <ol>
          {#each lista as e (e.estacion.id)}
            <li class={{ destacada: concluye && e === resultado?.mejor }}>
              <a href={comoLlegar(e.estacion)} rel="noopener noreferrer">
                <strong>{peso(e.precioFinal)}</strong>
                <span>{e.estacion.marca}<small>{e.estacion.direccion}, {e.estacion.comuna}</small></span>
                <i
                  class={['barra', { pierde: e.ahorro < 0 }]}
                  style:--ancho="{concluye ? (Math.abs(e.ahorro) / tope) * 50 : 0}%"
                  aria-hidden="true"></i>
                <em class={{ pierde: concluye && e.ahorro < 0 }}>{diferencia(e)}<small>a {kilometros(e.estacion.km)}</small></em>
              </a>
            </li>
          {/each}
        </ol>
        {#if candidatas.length > visibles}
          <button type="button" onclick={() => (visibles = siguienteTanda(visibles))}>
            Ver más ({visibles} de {candidatas.length})
          </button>
        {/if}
        {#if visibles > PRIMERAS && candidatas.length > PRIMERAS}
          <button type="button" onclick={() => (visibles = PRIMERAS)}>Ver menos</button>
        {/if}
      </section>
    {/if}

    <Mapa activo={carga === 'lista'} {vista} {rango} ayuda="Toca el mapa para mover tu punto. El mapa pide a su proveedor las imágenes de la zona que ves." alElegirPunto={elegirPunto} />
  </div>
</div>

{#if !veredictoVisible && resultado && concluye}
  <button type="button" class="flotante" onclick={() => tarjeta?.scrollIntoView({ behavior: 'smooth' })}>
    <span>{resumen}</span><span>Ver</span>
  </button>
{/if}
