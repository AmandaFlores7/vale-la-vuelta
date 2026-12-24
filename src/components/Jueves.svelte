<script lang="ts">
  import { onMount } from 'svelte';
  import { consejo, hoyEnChile, momento, type Enap } from '../lib/enap';
  import { entero, peso } from '../lib/formato';

  interface Props {
    enap: Enap;
    /** Por combustible: cuántas bencineras informaron precio nuevo desde que rige. */
    avance: Partial<Record<'93' | '97' | 'DI', { ajustadas: number; total: number }>>;
  }

  let { enap, avance }: Props = $props();
  // La respuesta depende del día de quien mira, así que se calcula en el navegador.
  let hoy = $state('');
  let litros = $state(40);
  let combustible = $state<'93' | '97' | 'DI'>('93');

  onMount(() => (hoy = hoyEnChile(new Date())));

  const fecha = (iso: string) =>
    new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
      .format(new Date(`${iso}T12:00:00Z`))
      .replace(',', '');
  const variacion = $derived(enap[combustible] ?? 0);
  const estado = $derived(hoy ? momento(enap, hoy) : null);
  const c = $derived(consejo(variacion, Number.isFinite(litros) && litros > 0 ? litros : 40));
  const cifra = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}$${String(Math.abs(v)).replace('.', ',')}`;
  const hecho = $derived(avance[combustible]);
</script>

<section class="jueves" aria-labelledby="t-jueves">
  <h2 id="t-jueves">¿Cargo hoy o espero al jueves?</h2>

  <fieldset>
    <legend>Combustible</legend>
    {#each [['93', '93'], ['97', '97'], ['DI', 'Diésel']] as const as [valor, nombre] (valor)}
      <label><input type="radio" name="comb" value={valor} bind:group={combustible} /> {nombre}</label>
    {/each}
  </fieldset>

  <div class="caja" aria-live="polite">
    {#if !estado}
      <p class="respuesta">Viendo la fecha…</p>
    {:else if estado === 'antes'}
      <p class="respuesta">{c.accion === 'carga-hoy' ? 'Carga hoy' : c.accion === 'espera' ? 'Espera al jueves' : 'Da lo mismo'}</p>
      <p>
        ENAP estima {variacion === 0 ? 'que no habrá cambio' : `${cifra(variacion)} por litro`} desde el {fecha(enap.desde)}.
        {#if c.accion !== 'da-igual'}En tu carga serían {peso(c.monto)} {c.accion === 'espera' ? 'menos si esperas' : 'más si esperas'}.{/if}
      </p>
    {:else if estado === 'vigente'}
      <p class="respuesta">El cambio ya entró en vigencia</p>
      <p>
        Desde el {fecha(enap.desde)} ENAP estimaba {cifra(variacion)} por litro. No hay nada que esperar hasta la próxima
        estimación, que ENAP publica los miércoles.
      </p>
      {#if hecho && hecho.total}
        <p>
          A la última descarga, {entero(hecho.ajustadas)} de {entero(hecho.total)} bencineras habían informado un precio nuevo. Confirma
          el precio antes de ir.
        </p>
      {/if}
    {:else}
      <p class="respuesta">Sin estimación vigente</p>
      <p>La última cargada era para el {fecha(enap.desde)}. No respondemos con datos vencidos.</p>
    {/if}
  </div>

  {#if estado === 'antes'}
    <label class="litros">Litros a cargar <input type="number" inputmode="decimal" min="1" max="200" bind:value={litros} /></label>
  {/if}
  <p class="letra">
    Estimación publicada el {fecha(enap.publicado)}; no es un precio. ENAP no fija precios: cada distribuidora decide.
    <a href={enap.fuente} rel="noopener noreferrer">Ver el informe de ENAP</a>.
  </p>
</section>

<style>
  .jueves { background: var(--sig); color: var(--sobre-sig); border-radius: 10px; padding: 16px 18px; display: grid; gap: 10px; }
  /* Reserva el alto de la respuesta para que la página no salte al saber la fecha. */
  .caja { min-height: 17rem; }
  @media (min-width: 700px) {
    .caja { min-height: 10rem; }
  }
  .respuesta { font-size: clamp(1.8rem, 8vw, 2.8rem); font-weight: 800; line-height: 1.05; margin-bottom: 8px; }
  fieldset { border: 0; padding: 0; margin: 0; display: flex; flex-wrap: wrap; gap: 4px 18px; }
  legend { font-size: 0.9rem; font-weight: 600; padding: 0; }
  fieldset label { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; font-weight: 800; }
  fieldset input { width: 22px; height: 22px; accent-color: var(--sobre-sig); }
  .litros { display: flex; align-items: center; gap: 10px; font-weight: 600; }
  .litros input { width: 6rem; background: #fff; color: var(--sobre-sig); border-color: var(--sobre-sig); }
  .letra { font-size: 0.85rem; }
</style>
