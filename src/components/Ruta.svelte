<script lang="ts">
  import { onMount } from 'svelte';
  import { MIN_PARA_CONCLUIR, ruta } from '../config';
  import { TEXTO_VEREDICTO, type Evaluada } from '../lib/calculo';
  import {
    buscarComuna,
    cortes,
    decodificar,
    marcasFrecuentes,
    NOMBRE_COMBUSTIBLE,
    type Comuna,
    type DatosSitio,
    type Estacion,
  } from '../lib/datos';
  import { FACTOR_CALLE, lineaRecta, type Punto } from '../lib/distancia';
  import { kilometros, peso } from '../lib/formato';
  import { PRIMERAS, siguienteTanda } from '../lib/tandas';
  import type { Vista } from '../lib/mapa';
  import { guardar, leerGuardado, leerPreferencias, opcionesDe, PREFERENCIAS } from '../lib/preferencias';
  import { ANCHOS_KM, compararRuta, DE_PASO_KM, enElCorredor, TRAMO_MINIMO_KM, type EnRuta } from '../lib/ruta';
  import Ajustes from './Ajustes.svelte';
  import Cuenta from './Cuenta.svelte';
  import Mapa from './Mapa.svelte';
  import '../styles/calculadora.css';

  type Extremo = 'origen' | 'destino';
  interface Lugar extends Punto {
    nombre: string;
  }

  let estaciones = $state.raw<Estacion[]>([]);
  let comunas = $state.raw<Comuna[]>([]);
  let carga = $state<'cargando' | 'lista' | 'error'>('cargando');
  let lugares = $state.raw<Record<Extremo, Lugar | null>>({ origen: null, destino: null });
  let textos = $state<Record<Extremo, string>>({ origen: '', destino: '' });
  let marcar = $state<Extremo>('destino');
  let ancho = $state<number>(ANCHOS_KM[1]);
  let prefs = $state({ ...PREFERENCIAS });
  let avisoUbicacion = $state('');
  let buscandoUbicacion = $state(false);
  let visibles = $state(PRIMERAS);
  let veredictoVisible = $state(true);
  let tarjeta = $state<HTMLElement>();

  const marcas = $derived(marcasFrecuentes(estaciones));
  const origen = $derived(lugares.origen);
  const destino = $derived(lugares.destino);
  const recta = $derived(origen && destino ? lineaRecta(origen, destino) : 0);
  const hayTramo = $derived(recta >= TRAMO_MINIMO_KM);
  const candidatas = $derived(
    hayTramo ? enElCorredor(estaciones, origen!, destino!, prefs.combustible, ancho) : [],
  );
  const resultado = $derived(compararRuta(candidatas, opcionesDe(prefs)));
  const concluye = $derived(candidatas.length >= MIN_PARA_CONCLUIR);
  const lista = $derived.by(() => {
    if (!resultado) return [];
    const orden = concluye ? resultado.todas : [...resultado.todas].sort((a, b) => a.precioFinal - b.precioFinal);
    const primeras = orden.slice(0, visibles);
    if (concluye && !primeras.includes(resultado.cercana)) primeras[primeras.length - 1] = resultado.cercana;
    return primeras;
  });

  const resumen = $derived.by(() => {
    if (!resultado) return '';
    if (!concluye) return `${candidatas.length} bencineras en el camino: muy pocas para concluir.`;
    const t = TEXTO_VEREDICTO[resultado.veredicto];
    return resultado.veredicto === 'quedate' ? t : `${t}: ahorro estimado ${peso(resultado.mejor.ahorro)}`;
  });

  const tope = $derived(Math.max(1, ...lista.map((e) => Math.abs(e.ahorro))));

  const nombre = (e: EnRuta) => `${e.marca}, ${e.direccion ? `${e.direccion}, ` : ''}${e.comuna}`;
  const comoLlegar = (e: EnRuta) => `https://www.google.com/maps/dir/?api=1&destination=${e.lat},${e.lon}`;
  const fecha = (iso: string) => iso.split('-').reverse().join('-');
  const desvio = (e: EnRuta) => (e.km < 0.2 ? 'sin desvío' : `desvío de ${kilometros(e.km * 2)}`);
  const altura = (e: EnRuta) => `a unos ${kilometros(e.alKm)} del origen`;

  function diferencia(e: Evaluada<EnRuta>): string {
    if (!resultado) return '';
    if (e === resultado.cercana) return concluye ? 'De paso' : '';
    if (!concluye) return '';
    return e.ahorro >= 0 ? `Ahorras ${peso(e.ahorro)}` : `Pierdes ${peso(-e.ahorro)}`;
  }

  function fijar(cual: Extremo, lugar: Lugar | null) {
    lugares = { ...lugares, [cual]: lugar };
    visibles = PRIMERAS;
  }

  function elegirComuna(cual: Extremo, aproximada: boolean) {
    if (!textos[cual].trim()) return fijar(cual, null);
    const c = buscarComuna(comunas, textos[cual], aproximada);
    if (!c) return;
    textos[cual] = c.nombre;
    fijar(cual, { lat: c.lat, lon: c.lon, nombre: c.nombre });
    if (cual === 'origen') avisoUbicacion = '';
  }

  // La lista del navegador se filtra por lo escrito: con una comuna puesta no muestra las demás.
  // Por eso el campo se vacía al entrar y se repone al salir si no se eligió otra.
  function abrirLista(cual: Extremo, campo: HTMLInputElement) {
    if (textos[cual] && textos[cual] === lugares[cual]?.nombre) textos[cual] = '';
    else campo.select();
  }

  function cerrarLista(cual: Extremo) {
    const nombreElegido = lugares[cual]?.nombre;
    if (!textos[cual] && comunas.some((c) => c.nombre === nombreElegido)) textos[cual] = nombreElegido!;
  }

  function elegirPunto(lat: number, lon: number) {
    textos[marcar] = '';
    fijar(marcar, { lat, lon, nombre: marcar === 'origen' ? 'el origen que marcaste' : 'el destino que marcaste' });
  }

  function invertir() {
    lugares = { origen: lugares.destino, destino: lugares.origen };
    textos = { origen: textos.destino, destino: textos.origen };
    visibles = PRIMERAS;
  }

  function usarUbicacion() {
    avisoUbicacion = '';
    if (!navigator.geolocation) {
      avisoUbicacion = 'Tu navegador no permite ubicarte. Escribe tu comuna de partida.';
      return;
    }
    buscandoUbicacion = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        buscandoUbicacion = false;
        textos.origen = '';
        fijar('origen', { lat: coords.latitude, lon: coords.longitude, nombre: 'tu ubicación' });
      },
      () => {
        buscandoUbicacion = false;
        avisoUbicacion = 'No pudimos ubicarte. Escribe tu comuna de partida.';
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
      carga = 'lista';
      // Lo que se escribió mientras llegaban los precios.
      // A un nombre incompleto se le busca la comuna, salvo que todavía se esté escribiendo en ese campo.
      for (const cual of ['origen', 'destino'] as const) elegirComuna(cual, document.activeElement?.id !== cual);
    } catch {
      carga = 'error';
    }
  }

  let restaurado = false;
  $effect(() => {
    // Solo preferencias: ni el origen ni el destino se guardan.
    const g = { ...prefs };
    if (restaurado && carga === 'lista') guardar(g);
  });

  onMount(() => {
    const g = leerGuardado();
    prefs = leerPreferencias(g);
    if (typeof g.comuna === 'string') textos.origen = g.comuna;
    restaurado = true;
    void cargarDatos();
    const ojo = new IntersectionObserver(([x]) => (veredictoVisible = x!.isIntersecting));
    ojo.observe(tarjeta!);
    return () => ojo.disconnect();
  });

  const vista = $derived.by((): Vista | null => {
    const punto = origen ?? destino;
    if (!punto) return null;
    return {
      estaciones: candidatas,
      combustible: prefs.combustible,
      punto,
      destino: origen ? destino : null,
      rotuloPunto: origen ? 'Origen' : 'Destino',
      rotuloCercana: 'De paso',
      limites: cortes((resultado?.todas ?? []).map((e) => e.precioFinal)),
      cercana: concluye ? (resultado?.cercana ?? null) : null,
      mejor: concluye ? (resultado?.mejor ?? null) : null,
      descuento: opcionesDe(prefs).descuento ?? null,
    };
  });

  const rango = $derived.by(() => {
    const p = (resultado?.todas ?? []).map((e) => e.precioFinal);
    return p.length ? [Math.min(...p), Math.max(...p)] : null;
  });
</script>

<div class="calc">
  <div class="banda">
    <form class="ancho controles" onsubmit={(e) => (e.preventDefault(), elegirComuna('origen', true), elegirComuna('destino', true))}>
      {#each ['origen', 'destino'] as const as cual (cual)}
        <div class="todo">
          <label for={cual}>{cual === 'origen' ? 'Sales de' : 'Vas a'}</label>
          <input
            id={cual}
            list="comunas"
            autocomplete="off"
            placeholder={lugares[cual]?.nombre ?? 'Escribe la comuna'}
            bind:value={textos[cual]}
            oninput={() => elegirComuna(cual, false)}
            onchange={() => elegirComuna(cual, true)}
            onfocus={(e) => abrirLista(cual, e.currentTarget)}
            onblur={() => cerrarLista(cual)}
          />
          {#if lugares[cual] && !textos[cual] && !comunas.some((c) => c.nombre === lugares[cual]!.nombre)}<p class="letra">Elegido: {lugares[cual]!.nombre}.</p>{/if}
        </div>
      {/each}
      <datalist id="comunas">
        {#each comunas as c (c.codigo)}<option value={c.nombre}></option>{/each}
      </datalist>
      <button type="button" class="mitad" onclick={usarUbicacion} disabled={buscandoUbicacion || carga !== 'lista'}>
        {buscandoUbicacion ? 'Ubicándote…' : 'Salir desde aquí'}
      </button>
      <button type="button" class="mitad" onclick={invertir} disabled={!origen && !destino}>Invertir</button>
      <p class="todo letra" role="status">
        {avisoUbicacion || 'Ni tu origen ni tu destino se envían o se guardan. El mapa sí pide a su proveedor las imágenes de la zona que ves.'}
      </p>

      <details>
        <summary>Mapa y franja de {ancho} km</summary>
        <div class="mas">
          <fieldset class="todo">
            <legend>Al tocar el mapa se marca</legend>
            <div class="seg dos">
              <label><input type="radio" name="marcar" value="origen" bind:group={marcar} /><span>Origen</span></label>
              <label><input type="radio" name="marcar" value="destino" bind:group={marcar} /><span>Destino</span></label>
            </div>
          </fieldset>
          <div class="todo">
            <label for="ancho">Buscar a cada lado del camino</label>
            <select id="ancho" bind:value={ancho}>
              {#each ANCHOS_KM as km (km)}<option value={km}>Hasta {km} km</option>{/each}
            </select>
          </div>
        </div>
      </details>

      <Ajustes bind:prefs {marcas} />
    </form>

  </div>

  <div class="ancho cuerpo">
    <section
      class="veredicto"
      class:neutro={!resultado || !concluye}
      class:con-cuenta={resultado && concluye && resultado.veredicto !== 'quedate'}
      bind:this={tarjeta}
      aria-labelledby="titulo-veredicto"
    >
      {#if carga === 'error'}
        <h2 id="titulo-veredicto">No pudimos cargar los precios</h2>
        <p>Revisa tu conexión.</p>
        <button type="button" onclick={cargarDatos}>Intentar de nuevo</button>
      {:else if carga === 'cargando'}
        <h2 id="titulo-veredicto">Cargando precios…</h2>
      {:else if !origen || !destino}
        <h2 id="titulo-veredicto">¿De dónde a dónde?</h2>
        <p>Elige {!origen && !destino ? 'el origen y el destino' : !origen ? 'el origen' : 'el destino'}, escribiendo la comuna o tocando el mapa.</p>
      {:else if !hayTramo}
        <h2 id="titulo-veredicto">Están muy cerca</h2>
        <p>Origen y destino son casi el mismo lugar. Para eso usa la <a href={ruta()}>calculadora del inicio</a>.</p>
      {:else if !resultado}
        <h2 id="titulo-veredicto">No hay precios en el camino</h2>
        <p>No encontramos {NOMBRE_COMBUSTIBLE[prefs.combustible]} a menos de {ancho} km de la línea. Prueba con una franja más ancha.</p>
      {:else if !concluye}
        <h2 id="titulo-veredicto">Muy pocas para concluir</h2>
        <p>
          Hay {candidatas.length} {candidatas.length === 1 ? 'bencinera' : 'bencineras'} en la franja. Te mostramos sus
          precios, pero con menos de {MIN_PARA_CONCLUIR} no decimos cuál conviene.
        </p>
      {:else}
        {@const { cercana, mejor } = resultado}
        <div class="dicho">
        <p class="donde">De {origen.nombre} a {destino.nombre}</p>
        <h2 id="titulo-veredicto">{TEXTO_VEREDICTO[resultado.veredicto]}</h2>
        {#if resultado.veredicto === 'quedate'}
          <p class="clave">Carga de paso.</p>
          <p>
            {nombre(mejor.estacion)}, {altura(mejor.estacion)}: <strong>{peso(mejor.precioFinal)}</strong> por litro,
            {desvio(mejor.estacion)}. Desviarte más no te ahorra nada.
          </p>
        {:else}
          <p class="clave">Ahorras {peso(mejor.ahorro)} <span>(estimado)</span></p>
          <p>
            {nombre(mejor.estacion)}, {altura(mejor.estacion)}: <strong>{peso(mejor.precioFinal)}</strong> por litro,
            {desvio(mejor.estacion)}. De paso cuesta {peso(cercana.precioFinal)}. Ya descontamos el viaje.
          </p>
        {/if}
        <p class="letra">
          «De paso»: hasta {DE_PASO_KM} km de desvío más que la que menos te desvía. Precio informado el {fecha(mejor.estacion.informado)}{mejor.estacion.autoservicio ? ', en autoservicio' : ''}.
          Distancias estimadas.
        </p>
        <a class="ir" href={comoLlegar(mejor.estacion)} rel="noopener noreferrer">Cómo llegar</a>
        </div>
        {#if resultado.veredicto !== 'quedate'}
          <Cuenta
            titulo="La cuenta, comparada con cargar de paso"
            litros={opcionesDe(prefs).litros}
            alla={mejor.precioFinal}
            base={cercana.precioFinal}
            rotuloBase="De paso"
            rotuloViaje={prefs.tiempo ? 'Desvío y tu tiempo' : 'Gastas de más en el desvío'}
            ahorro={mejor.ahorro}
          />
        {/if}
      {/if}
    </section>
    <p class="oculto" aria-live="polite">{resumen}</p>

    <section class="listado" aria-labelledby="titulo-lista">
      <h2 id="titulo-lista">{concluye ? 'De la que más conviene en adelante' : 'Precios en el camino'}</h2>
      {#if hayTramo}
        <p class="letra">Tramo de unos {kilometros(recta * FACTOR_CALLE)} (estimado). No calculamos si te alcanza la bencina para llegar a cada una.</p>
      {/if}
      <ol>
        {#each lista as e (e.estacion.id)}
          <li class:destacada={concluye && e === resultado?.mejor}>
            <a href={comoLlegar(e.estacion)} rel="noopener noreferrer">
              <strong>{peso(e.precioFinal)}</strong>
              <span>{e.estacion.marca}<small>{e.estacion.direccion}, {e.estacion.comuna}</small></span>
              <i
                class="barra"
                class:pierde={e.ahorro < 0}
                style:--ancho="{concluye ? (Math.abs(e.ahorro) / tope) * 50 : 0}%"
                aria-hidden="true"></i>
              <em class:pierde={concluye && e.ahorro < 0}>{diferencia(e)}<small>{desvio(e.estacion)}<br />km {Math.round(e.estacion.alKm)}</small></em>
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

    <Mapa
      activo={carga === 'lista'}
      {vista}
      {rango}
      ayuda={`Toca el mapa para marcar el ${marcar}. La línea es recta: no es la carretera.`}
      alElegirPunto={elegirPunto}
    />
  </div>
</div>

{#if !veredictoVisible && resultado && concluye}
  <button type="button" class="flotante" onclick={() => tarjeta?.scrollIntoView({ behavior: 'smooth' })}>
    <span>{resumen}</span><span>Ver</span>
  </button>
{/if}
