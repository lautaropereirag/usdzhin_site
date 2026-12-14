// DolarApi manda numeros pelados (1595, 1662.9): se formatean como el resto.
const priceFormatter = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// Misma fila que la lista de proveedores: nombre a la izquierda, a la derecha
// el precio al que se compran dolares (la venta de la casa) y abajo, en chico,
// el otro lado. Dos columnas rotuladas en cada fila se leian como planilla.
const Card = ({ title, priceBuy, priceSell }) => {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[color:var(--border-color)] py-3.5">
      <h3 className="min-w-0 truncate text-base font-semibold text-[color:var(--text-color)]">{title}</h3>
      <span className="shrink-0 text-right tabular-nums">
        <span className="block text-lg font-semibold text-[color:var(--text-color)]">
          {priceSell !== undefined ? priceFormatter.format(priceSell) : "N/A"}
        </span>
        {priceBuy !== undefined && (
          <span className="block text-xs text-slate-500 dark:text-slate-400">
            Compra {priceFormatter.format(priceBuy)}
          </span>
        )}
      </span>
    </div>
  );
};

export default Card;
