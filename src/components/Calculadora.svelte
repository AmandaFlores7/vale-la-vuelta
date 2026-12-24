<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { COMUNA_EJEMPLO, MIN_PARA_CONCLUIR, RADIO_KM, ruta } from '../config';
  import { comparar, TEXTO_VEREDICTO, type Evaluada } from '../lib/calculo';
  import {
    buscarComuna,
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
  import { slug } from '../lib/resumen';
  import type { ControlMapa } from '../lib/mapa';

  interface Lugar {
    tipo: 'ejemplo' | 'comuna' | 'gps' | 'mapa';
    lat: number;
    lon: number;
    nombre: string;
  }

  const CLAVE = 'vale-la-vuelta';

  let estaciones = $state.raw<Estacion[]>([]);
  let comunas = $state.raw<Comuna[]>([]);
  let carga = $state<'cargando' | 'lista' | 'error'>('cargando');
  let lugar = $state.raw<Lugar | null>(null);
  let textoComuna = $state('');
  let combustible = $state(0);
  let litros = $state(40);
  let rendimiento = $state(12);
  let marcaDescuento = $state('');
  let pesosDescuento = $state(0);
  let contarTiempo = $state(false);
  let valorHora = $state(5000);
  let avisoUbicacion = $state('');
  let buscandoUbicacion = $state(false);
  let verTodas = $state(false);
  let veredictoVisible = $state(true);
  let estadoMapa = $state<'espera' | 'listo' | 'error'>('espera');
  let tarjeta = $state<HTMLElement>();
  let cajaMapa = $state<HTMLElement>();
  let mapa = $state.raw<ControlMapa | null>(null);

  const positivo = (n: number, porDefecto: number) => (Number.isFinite(n) && n > 0 ? n : porDefecto);

  const marcas = $derived.by(() => {
    const n = new Map<string, number>();
    for (const e of estaciones) n.set(e.marca, (n.get(e.marca) ?? 0) + 1);
    return [...n].filter(([m, c]) => c >= 50 && m !== 'Sin bandera').map(([m]) => m).sort();
  });

  const candidatas = $derived(lugar ? cercanas(estaciones, lugar, combustible, RADIO_KM) : []);

  const resultado = $derived(
    comparar(candidatas, {
      litros: positivo(litros, 40),
      rendimiento: positivo(rendimiento, 12),
      valorHora: contarTiempo ? positivo(valorHora, 0) : 0,
      ...(marcaDescuento && positivo(pesosDescuento, 0)
        ? { descuento: { marca: marcaDescuento, pesos: Math.min(pesosDescuento, 500) } }
        : {}),
    }),
  );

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
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE) ?? '{}');
      if ([0, 1, 2, 3].includes(g.combustible)) combustible = g.combustible;
      litros = positivo(g.litros, litros);
      rendimiento = positivo(g.rendimiento, rendimiento);
      if (typeof g.marca === 'string') marcaDescuento = g.marca;
      pesosDescuento = positivo(g.descuento, 0);
      contarTiempo = g.tiempo === true;
      valorHora = positivo(g.valorHora, valorHora);
      if (typeof g.comuna === 'string') textoComuna = g.comuna;
    } catch {
      /* preferencias ilegibles: se usan los valores por defecto */
    }
    // Desde la página de una comuna se llega con ?comuna=…
    pedida = new URLSearchParams(location.search).get('comuna') ?? '';
  }

  let restaurado = false;
  $effect(() => {
    // Solo preferencias y comuna: la ubicación exacta no se guarda.
    const g = {
      combustible,
      litros,
      rendimiento,
      marca: marcaDescuento,
      descuento: pesosDescuento,
      tiempo: contarTiempo,
      valorHora,
      comuna: lugar?.tipo === 'comuna' ? lugar.nombre : undefined,
    };
    if (restaurado && carga === 'lista') localStorage.setItem(CLAVE, JSON.stringify(g));
  });

  onMount(() => {
    restaurar();
    restaurado = true;
    void cargarDatos();
    const ojo = new IntersectionObserver(([x]) => (veredictoVisible = x!.isIntersecting));
    ojo.observe(tarjeta!);
    return () => {
      ojo.disconnect();
      mapa?.destruir();
    };
  });

  // El mapa se descarga después del veredicto y solo cuando se acerca a la pantalla.
  $effect(() => {
    if (carga !== 'lista' || !cajaMapa || untrack(() => mapa || estadoMapa === 'error')) return;
    const ojo = new IntersectionObserver(
      async ([x]) => {
        if (!x!.isIntersecting) return;
        ojo.disconnect();
        try {
          const { crearMapa } = await import('../lib/mapa');
          mapa = crearMapa(cajaMapa!, {
            alCargar: () => (estadoMapa = 'listo'),
            alFallar: () => (estadoMapa = 'error'),
            alElegirPunto: (lat, lon) => {
              textoComuna = '';
              lugar = { tipo: 'mapa', lat, lon, nombre: 'el punto que marcaste' };
            },
          });
        } catch {
          estadoMapa = 'error';
        }
      },
      { rootMargin: '100px' },
    );
    ojo.observe(cajaMapa);
    return () => ojo.disconnect();
  });

  $effect(() => {
    if (!mapa || !lugar) return;
    const precios = (resultado?.todas ?? []).map((e) => e.precioFinal);
    mapa.mostrar({
      estaciones,
      combustible,
      punto: lugar,
      limites: cortes(precios),
      cercana: resultado?.cercana ?? null,
      mejor: concluye ? (resultado?.mejor ?? null) : null,
      descuento: marcaDescuento ? { marca: marcaDescuento, pesos: positivo(pesosDescuento, 0) } : null,
    });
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
      <p>No encontramos {NOMBRE_COMBUSTIBLE[combustible]} a menos de {RADIO_KM} km de {lugar.nombre}. Cambia de combustible o de lugar.</p>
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

    <fieldset class="todo">
      <legend>Combustible</legend>
      <div class="seg">
        {#each NOMBRE_COMBUSTIBLE as n, i (n)}
          <label><input type="radio" name="combustible" value={i} bind:group={combustible} /><span>{n}</span></label>
        {/each}
      </div>
    </fieldset>

    <div>
      <label for="litros">Litros a cargar</label>
      <input id="litros" type="number" inputmode="decimal" min="1" max="200" step="any" bind:value={litros} />
    </div>
    <div>
      <label for="rendimiento">Rinde (km por litro)</label>
      <input id="rendimiento" type="number" inputmode="decimal" min="1" max="60" step="any" bind:value={rendimiento} />
    </div>

    <details class="todo">
      <summary>Descuentos y tu tiempo</summary>
      <div class="mas">
        <div>
          <label for="marca">Tengo descuento en</label>
          <select id="marca" bind:value={marcaDescuento}>
            <option value="">Ninguna marca</option>
            {#each marcas as m (m)}<option value={m}>{m}</option>{/each}
          </select>
        </div>
        <div>
          <label for="descuento">Pesos menos por litro</label>
          <input id="descuento" type="number" inputmode="numeric" min="0" max="500" bind:value={pesosDescuento} />
        </div>
        <label class="casilla todo"><input type="checkbox" bind:checked={contarTiempo} /> Contar mi tiempo</label>
        {#if contarTiempo}
          <div class="todo">
            <label for="hora">Cuánto vale una hora tuya ($)</label>
            <input id="hora" type="number" inputmode="numeric" min="0" step="500" bind:value={valorHora} />
            <p class="letra">Suponemos que manejas a 30 km/h.</p>
          </div>
        {/if}
      </div>
    </details>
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

  <section class="zona-mapa" aria-labelledby="titulo-mapa">
    <h2 id="titulo-mapa" class="oculto">Mapa de bencineras</h2>
    <div class="marco">
      <div class="lienzo" bind:this={cajaMapa}></div>
      {#if estadoMapa !== 'listo'}
        <p class="aviso-mapa">
          {estadoMapa === 'error'
            ? 'No pudimos cargar el mapa. La lista tiene las mismas bencineras.'
            : 'Cargando mapa…'}
        </p>
      {/if}
    </div>
    <p class="letra">Toca el mapa para mover tu punto. Todo lo del mapa está también en la lista.</p>
    {#if rango}
      <div class="leyenda">
        <span>{peso(rango[0]!)}</span>
        <span class="rampa" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
        <span>{peso(rango[1]!)}</span>
      </div>
    {/if}
  </section>
</div>

{#if !veredictoVisible && resultado && concluye}
  <button type="button" class="flotante" onclick={() => tarjeta?.scrollIntoView({ behavior: 'smooth' })}>
    <span>{resumen}</span><span>Ver</span>
  </button>
{/if}

<style>
  .calc { display: grid; grid-template-columns: minmax(0, 1fr); gap: 20px; }

  .veredicto {
    background: var(--sig);
    color: var(--sobre-sig);
    border-radius: 10px;
    padding: 16px 18px;
    /* Reserva el alto del veredicto para que los controles no salten al cargar. */
    min-height: 21.5rem;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }
  .veredicto.neutro { background: var(--sup); color: var(--ink); }
  .veredicto h2 { font-size: clamp(2.3rem, 11vw, 3.6rem); line-height: 1; }
  .veredicto.neutro h2 { font-size: 1.8rem; }
  .donde { font-size: 0.9rem; font-weight: 600; }
  .clave { font-size: 1.45rem; font-weight: 800; line-height: 1.2; }
  .clave span { font-size: 0.9rem; font-weight: 600; }
  .letra { font-size: 0.85rem; }
  .ir {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0 20px;
    margin-top: 6px;
    border-radius: 6px;
    background: var(--sobre-sig);
    color: #fff;
    font-weight: 800;
    text-decoration: none;
  }

  .controles { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-content: start; }
  .todo { grid-column: 1 / -1; }
  .controles .letra { color: var(--mut); }
  label, legend { display: block; font-size: 0.9rem; font-weight: 600; color: var(--mut); padding: 0; margin-bottom: 3px; }
  input:not([type='radio'], [type='checkbox']), select, button.todo { width: 100%; }
  fieldset { border: 0; padding: 0; margin: 0; }
  .seg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .seg label { position: relative; margin: 0; }
  .seg input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .seg span {
    display: grid;
    place-items: center;
    height: 48px;
    border: 1.5px solid var(--line);
    border-radius: 6px;
    color: var(--ink);
    font-weight: 800;
  }
  .seg input:checked + span { background: var(--pet); color: #fff; border-color: var(--ink); box-shadow: inset 0 -5px var(--sig); }
  .seg input:focus-visible + span { outline: 3px solid var(--sig); box-shadow: 0 0 0 5px #10282d; }
  summary { min-height: 48px; display: flex; align-items: center; gap: 8px; cursor: pointer; font-weight: 600; text-decoration: underline; }
  summary::before { content: '+'; font-weight: 800; text-decoration: none; }
  details[open] summary::before { content: '−'; }
  .mas { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .casilla { display: flex; align-items: center; gap: 10px; min-height: 48px; color: var(--ink); }
  .casilla input { width: 24px; height: 24px; min-height: 0; }

  .listado ol { list-style: none; margin: 8px 0; padding: 0; }
  .listado li { border-bottom: 1px solid var(--suave); }
  .listado li a {
    display: grid;
    grid-template-columns: 4.6rem 1fr auto;
    gap: 10px;
    align-items: center;
    padding: 10px 4px;
    text-decoration: none;
  }
  .listado li.destacada { box-shadow: inset 5px 0 var(--sig); padding-left: 8px; }
  .listado strong { font-size: 1.2rem; font-weight: 800; }
  .listado small { display: block; color: var(--mut); font-size: 0.82rem; font-weight: 400; line-height: 1.3; }
  .listado em { font-style: normal; font-weight: 600; font-size: 0.9rem; text-align: right; }

  .zona-mapa { display: flex; flex-direction: column; gap: 8px; }
  .marco { position: relative; height: 420px; border-radius: 10px; overflow: hidden; background: var(--sup); }
  .lienzo { position: absolute; inset: 0; }
  .aviso-mapa { position: absolute; inset: auto 12px 50% 12px; margin: auto; text-align: center; color: var(--mut); }
  .leyenda { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; font-weight: 600; }
  .rampa { display: flex; width: 160px; height: 10px; }
  .rampa i { flex: 1; }
  .rampa i:nth-child(1) { background: #00796b; }
  .rampa i:nth-child(2) { background: #56ae9c; }
  .rampa i:nth-child(3) { background: #b9b29d; }
  .rampa i:nth-child(4) { background: #e8793a; }
  .rampa i:nth-child(5) { background: #c22a1c; }

  .flotante {
    position: fixed;
    inset: auto 10px calc(10px + env(safe-area-inset-bottom)) 10px;
    z-index: 5;
    display: flex;
    justify-content: space-between;
    gap: 12px;
    min-height: 56px;
    align-items: center;
    background: var(--sig);
    color: var(--sobre-sig);
    border: 2px solid var(--sobre-sig);
    font-weight: 800;
    text-align: left;
  }

  @media (min-width: 900px) {
    .veredicto { min-height: 19rem; }
    .calc {
      grid-template-columns: minmax(0, 420px) minmax(0, 1fr);
      grid-template-areas: 'veredicto mapa' 'controles mapa' 'lista mapa';
      grid-template-rows: auto auto 1fr;
      column-gap: 28px;
    }
    .veredicto { grid-area: veredicto; }
    .controles { grid-area: controles; }
    .listado { grid-area: lista; }
    .zona-mapa { grid-area: mapa; position: sticky; top: 12px; align-self: start; }
    .marco { height: calc(100vh - 110px); min-height: 520px; }
    .flotante { inset: auto auto 16px 16px; }
  }
</style>
