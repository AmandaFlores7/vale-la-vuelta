<script lang="ts">
  import { NOMBRE_COMBUSTIBLE } from '../lib/datos';
  import type { Preferencias } from '../lib/preferencias';

  let { prefs = $bindable(), marcas }: { prefs: Preferencias; marcas: string[] } = $props();
</script>

<fieldset class="todo">
  <legend>Combustible</legend>
  <div class="seg">
    {#each NOMBRE_COMBUSTIBLE as n, i (n)}
      <label><input type="radio" name="combustible" value={i} bind:group={prefs.combustible} /><span>{n}</span></label>
    {/each}
  </div>
</fieldset>

<details class="auto">
  <summary>{prefs.litros ?? 40} litros, {prefs.rendimiento ?? 12} km por litro</summary>
  <div class="mas">
    <div>
      <label for="litros">Litros a cargar</label>
      <input id="litros" type="number" inputmode="decimal" min="1" max="200" step="any" bind:value={prefs.litros} />
    </div>
    <div>
      <label for="rendimiento">Rinde (km por litro)</label>
      <input id="rendimiento" type="number" inputmode="decimal" min="1" max="60" step="any" bind:value={prefs.rendimiento} />
    </div>
  </div>
</details>

<details class="extra">
  <summary>Descuentos y tu tiempo</summary>
  <div class="mas">
    <div>
      <label for="marca">Tengo descuento en</label>
      <select id="marca" bind:value={prefs.marca}>
        <option value="">Ninguna marca</option>
        {#each marcas as m (m)}<option value={m}>{m}</option>{/each}
      </select>
    </div>
    <div>
      <label for="descuento">Pesos menos por litro</label>
      <input id="descuento" type="number" inputmode="numeric" min="0" max="500" bind:value={prefs.descuento} />
    </div>
    <label class="casilla todo"><input type="checkbox" bind:checked={prefs.tiempo} /> Contar mi tiempo</label>
    {#if prefs.tiempo}
      <div class="todo">
        <label for="hora">Cuánto vale una hora tuya ($)</label>
        <input id="hora" type="number" inputmode="numeric" min="0" step="500" bind:value={prefs.valorHora} />
        <p class="letra">Suponemos que manejas a 30 km/h.</p>
      </div>
    {/if}
  </div>
</details>
