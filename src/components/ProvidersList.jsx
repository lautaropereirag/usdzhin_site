import { useSelector } from "react-redux";
import default_img from "@assets/default_img.png";

const currencyFormatter = new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

export default function ProvidersList() {
    const { data } = useSelector((state) => state.prices);

    // Igual que en BestPricesCard: el spinner es solo para la carga inicial, no
    // para cada refresco automatico.
    if (!data) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[16rem] w-full">
                <div className="w-5 h-5 border-[2px] border-[color:var(--border-color)] border-t-[color:var(--text-blue-600)] rounded-full animate-spin"></div>
                <span className="mt-4 text-[10px] uppercase tracking-widest font-semibold text-[color:var(--text-color)] opacity-40">
                    Actualizando proveedores...
                </span>
            </div>
        );
    }

    // El real por Pix tiene una sola punta: ahi ningun proveedor trae venta y
    // la linea de spread seria "N/A" repetido en todas las filas.
    const hasSpread = data.some((provider) => provider.bid > 0);

    // Filas con una raya fina, no tarjetas: es una lista para recorrer con la
    // vista, y en dos columnas entra entera sin scrollear tanto.
    return (
        <ul className="grid grid-cols-1 gap-x-10 lg:grid-cols-2">
            {data.map((provider, idx) => {
                const tags = [
                    provider.isBank && { text: "Banco" },
                    provider.slowChange && {
                        text: "Actualiza lento",
                        title: "Este proveedor actualiza su cotización con poca frecuencia: el precio puede estar desactualizado.",
                        warn: true,
                    },
                    provider.hasFees && {
                        text: "Comisión aparte",
                        title: "El precio no incluye las comisiones que cobra este proveedor.",
                        warn: true,
                    },
                ].filter(Boolean);
                return (
                    <li key={idx} className="border-b border-[color:var(--border-color)]">
                        <a
                            href={provider.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-4 py-3.5 transition-opacity duration-200 hover:opacity-70"
                        >
                            <span className="flex min-w-0 items-center gap-3">
                                <img
                                    src={provider.logoUrl || provider.logo || default_img}
                                    alt=""
                                    className="h-7 w-7 shrink-0 rounded-full bg-white object-cover"
                                    onError={(e) => {
                                        e.target.onerror = null;
                                        e.target.src = default_img;
                                    }}
                                />
                                <span className="min-w-0">
                                    <span className="block truncate text-base font-semibold text-[color:var(--text-color)]">
                                        {provider.prettyName}
                                    </span>
                                    {tags.length > 0 && (
                                        <span className="block truncate text-xs text-slate-500 dark:text-slate-400">
                                            {tags.map((tag, tIdx) => (
                                                <span key={tag.text} title={tag.title} className={tag.warn ? "text-amber-700 dark:text-amber-400" : undefined}>
                                                    {tIdx > 0 && " · "}
                                                    {tag.text}
                                                </span>
                                            ))}
                                        </span>
                                    )}
                                </span>
                            </span>
                            <span className="shrink-0 text-right tabular-nums">
                                <span className="block text-lg font-semibold text-[color:var(--text-color)]">
                                    {currencyFormatter.format(provider.ask)}
                                    {/* Sube es peor para quien compra: rojo; baja, verde. */}
                                    {provider.pct_variation > 0 ? (
                                        <span title="Subió" className="ml-1.5 text-xs text-rose-600 dark:text-rose-400">↑</span>
                                    ) : provider.pct_variation < 0 ? (
                                        <span title="Bajó" className="ml-1.5 text-xs text-emerald-600 dark:text-emerald-400">↓</span>
                                    ) : null}
                                </span>
                                {hasSpread && (
                                    <span className="block text-xs text-slate-500 dark:text-slate-400">
                                        Spread {provider.ask && provider.bid ? currencyFormatter.format(provider.ask - provider.bid) : "N/A"}
                                    </span>
                                )}
                            </span>
                        </a>
                    </li>
                );
            })}
        </ul>
    );
}
