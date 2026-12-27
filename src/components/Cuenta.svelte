<script lang="ts">
  // El ahorro desglosado: lo que se gana en el surtidor menos lo que cuesta llegar.
  import { peso } from '../lib/formato';

  interface Props {
    titulo: string;
    litros: number;
    /** Precio por litro en la bencinera que se evalúa y en la de referencia. */
    alla: number;
    base: number;
    rotuloBase: string;
    rotuloViaje: string;
    /** Ahorro neto. Negativo = se pierde plata. */
    ahorro: number;
  }
  let { titulo, litros, alla, base, rotuloBase, rotuloViaje, ahorro }: Props = $props();

  const surtidor = $derived(litros * (base - alla));
  const viaje = $derived(surtidor - ahorro);
</script>

<table class="cuenta">
  <caption>{titulo}</caption>
  <tbody>
    <tr>
      <th scope="row">Precio por litro allá<small>{rotuloBase}: {peso(base)}</small></th>
      <td>{peso(alla)}</td>
    </tr>
    <tr>
      <th scope="row">Diferencia en el surtidor<small>{litros} litros a {peso(Math.abs(base - alla))} {alla <= base ? 'menos' : 'más'} cada uno</small></th>
      <td>{peso(surtidor)}</td>
    </tr>
    <tr>
      <th scope="row">{rotuloViaje}</th>
      <td>{peso(-viaje)}</td>
    </tr>
  </tbody>
  <tfoot>
    <tr class={{ mal: ahorro < 0 }}>
      <th scope="row">{ahorro < 0 ? 'Terminas perdiendo' : 'Te queda'}</th>
      <td>{peso(Math.abs(ahorro))}</td>
    </tr>
  </tfoot>
</table>

<style>
  .cuenta { width: 100%; border-collapse: collapse; }
  caption { text-align: left; font-weight: 700; padding: 16px 18px 6px; }
  th, td { padding-block: 9px; border-bottom: 1px solid var(--suave); vertical-align: baseline; }
  th { text-align: left; font-weight: 400; padding-left: 18px; }
  small { display: block; font-size: 0.82rem; color: var(--mut); }
  td { text-align: right; padding-right: 18px; font-size: 1.2rem; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
  tfoot th, tfoot td { border-bottom: 0; font-weight: 700; padding-block: 14px; }
  tfoot td { font-size: 1.9rem; color: var(--gana); }
  tfoot .mal td { color: var(--pierde); }
</style>
