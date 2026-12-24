<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { peso } from '../lib/formato';
  import type { ControlMapa, Vista } from '../lib/mapa';

  interface Props {
    /** El mapa se descarga solo cuando ya hay datos y se acerca a la pantalla. */
    activo: boolean;
    vista: Vista | null;
    rango: number[] | null;
    ayuda: string;
    alElegirPunto(lat: number, lon: number): void;
  }
  let { activo, vista, rango, ayuda, alElegirPunto }: Props = $props();

  let estado = $state<'espera' | 'listo' | 'error'>('espera');
  let caja = $state<HTMLElement>();
  let mapa = $state.raw<ControlMapa | null>(null);

  onMount(() => () => mapa?.destruir());

  $effect(() => {
    if (!activo || !caja || untrack(() => mapa || estado === 'error')) return;
    const ojo = new IntersectionObserver(
      async ([x]) => {
        if (!x!.isIntersecting) return;
        ojo.disconnect();
        try {
          const { crearMapa } = await import('../lib/mapa');
          mapa = crearMapa(caja!, {
            alCargar: () => (estado = 'listo'),
            alFallar: () => (estado = 'error'),
            alElegirPunto: (lat, lon) => alElegirPunto(lat, lon),
          });
        } catch {
          estado = 'error';
        }
      },
      { rootMargin: '100px' },
    );
    ojo.observe(caja);
    return () => ojo.disconnect();
  });

  $effect(() => {
    if (mapa && vista) mapa.mostrar(vista);
  });
</script>

<section class="zona-mapa" aria-labelledby="titulo-mapa">
  <h2 id="titulo-mapa" class="oculto">Mapa de bencineras</h2>
  <div class="marco">
    <div class="lienzo" bind:this={caja}></div>
    {#if estado !== 'listo'}
      <p class="aviso-mapa">
        {estado === 'error' ? 'No pudimos cargar el mapa. La lista tiene las mismas bencineras.' : 'Cargando mapa…'}
      </p>
    {/if}
  </div>
  <p class="letra">{ayuda} Todo lo del mapa está también en la lista.</p>
  {#if rango}
    <div class="leyenda">
      <span>{peso(rango[0]!)}</span>
      <span class="rampa" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>
      <span>{peso(rango[1]!)}</span>
    </div>
  {/if}
</section>
