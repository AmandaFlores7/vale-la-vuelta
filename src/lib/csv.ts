/** CSV (RFC 4180) con protección contra fórmulas: los textos vienen de la API y no son confiables. */
export function celda(valor: string | number): string {
  if (typeof valor === 'number') return String(valor);
  // Una planilla ejecutaría un texto que parte así; el apóstrofo lo deja como texto.
  const seguro = /^\s*[=+\-@]|^[\t\r]/.test(valor) ? `'${valor}` : valor;
  return /[",\r\n]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

export function csv(cabecera: readonly string[], filas: readonly (readonly (string | number)[])[]): string {
  // La marca BOM hace que Excel lea bien los tildes.
  return '﻿' + [cabecera, ...filas].map((f) => f.map(celda).join(',')).join('\r\n') + '\r\n';
}

export function respuestaCsv(texto: string): Response {
  return new Response(texto, { headers: { 'Content-Type': 'text/csv; charset=utf-8' } });
}
