import { describe, expect, it } from 'vitest';
import { celda, csv } from './csv';

describe('csv', () => {
  it.each(['=1+1', '+56', '-cmd', '@SUM(A1)', '  =1', '\t=1'])('neutraliza la fórmula %j', (texto) => {
    expect(celda(texto).replace(/^"/, '').startsWith("'")).toBe(true);
  });

  it('deja los números negativos como números y escapa comillas y comas', () => {
    expect(celda(-33.45)).toBe('-33.45');
    expect(celda('Av. "Uno", 2')).toBe('"Av. ""Uno"", 2"');
    expect(csv(['a', 'b'], [['x\ny', 1]])).toBe('﻿a,b\r\n"x\ny",1\r\n');
  });
});
