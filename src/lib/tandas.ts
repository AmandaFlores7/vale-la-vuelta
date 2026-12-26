/** La lista muestra primero unas pocas bencineras y después crece por tandas. */
export const PRIMERAS = 5;
const TANDA = 20;

export const siguienteTanda = (visibles: number): number => (visibles < TANDA ? TANDA : visibles + TANDA);
