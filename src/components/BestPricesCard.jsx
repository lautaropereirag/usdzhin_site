import { useSelector } from "react-redux";
import SkeletonBestPriceCard from "./SkeletonBestPriceCard";
import { motion } from "framer-motion";
import default_img from "@assets/default_img.png";

const currencyFormatter = new Intl.NumberFormat("es-AR", {
    style: "currency",
    currency: "ARS",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const percentFormatter = new Intl.NumberFormat("es-AR", {
    style: "percent",
    maximumFractionDigits: 1,
});

// Con montos grandes el total no entra en una tarjeta de un tercio de ancho,
// asi que la tipografia baja por tramos en vez de desbordar.
const priceSizeClass = (value) => {
    const len = currencyFormatter.format(value).length;
    if (len > 16) return "text-xl sm:text-3xl";
    if (len > 12) return "text-2xl sm:text-4xl";
    return "text-3xl sm:text-5xl";
};

export default function BestPricesCard() {
    const {
        data,
        bestBuy,
        bestSell,
        bestSpread,
        podiumIs24x7,
        references,
        selectedCurrency,
        loading,
    } = useSelector((state) => state.prices);

    // Solo en la carga inicial. Con el refresco automatico cada minuto, mostrar
    // el spinner en cada fetch haria parpadear la seccion entera sin motivo:
    // mientras se revalida se sigue viendo el ultimo dato bueno.
    if (loading && !data) {
        // Ocupa todo el espacio entre el titulo y el final de la franja (los
        // margenes negativos cancelan el aire bajo el titulo y el padding de la
        // franja): el ojo mide el centro contra la franja, no contra la caja. El
        // alto se parece al del podio para que la pagina casi no salte.
        return (
            <div className="-mb-14 -mt-4 flex w-full min-h-[24.5rem] flex-col items-center justify-center sm:-mb-20 sm:min-h-[19rem]">
                <div className="w-5 h-5 border-[2px] border-[color:var(--border-color)] border-t-[color:var(--text-blue-600)] rounded-full animate-spin"></div>
                <span className="mt-4 text-[10px] uppercase tracking-widest font-semibold text-[color:var(--text-color)] opacity-40">
                    Calculando mejores precios...
                </span>
            </div>
        );
    }

    const ticker = selectedCurrency.label.match(/\(([^)]+)\)/)?.[1] ?? "";
    const isPix = selectedCurrency.name === "brl";

    // El real trae ademas lo que sale pagar con tarjeta. No compite en el podio,
    // pero es contra lo que alguien que viaja decide si le conviene el Pix, asi
    // que cada una dice cuanto se aleja del mejor Pix, para el lado que sea.
    // Sin un Pix contra el cual medir no se muestran: solas parecerian el podio.
    const bestPix = bestBuy && bestBuy.length > 0 ? bestBuy[0].ask : null;
    const referenceCards = bestPix === null ? [] : references.map((reference) => {
        const diff = reference.ask - bestPix;
        return {
            providers: [{
                prettyName: "Ver cotización",
                logoUrl: reference.logo || default_img,
                url: reference.url || "#",
            }],
            unitPrice: reference.ask,
            title: reference.prettyName,
            note: diff > 0
                ? `Con el mejor PIX ahorrás ${currencyFormatter.format(diff)} por ${ticker} (${percentFormatter.format(diff / reference.ask)})`
                : diff < 0
                    ? `Sale ${currencyFormatter.format(-diff)} menos por ${ticker} que el mejor PIX`
                    : null,
            noteIsSaving: diff > 0,
            type: "reference",
        };
    });

    const toProviders = (list) => list.map(p => ({
        prettyName: p.prettyName,
        logoUrl: p.logoUrl || p.logo || default_img,
        url: p.url || "#",
        is24x7: p.is24x7,
    }));

    const cards = [
        bestBuy && bestBuy.length > 0 && {
            providers: toProviders(bestBuy),
            unitPrice: bestBuy[0].ask,
            title: isPix ? "Mejor PIX" : "Mejor Compra",
            type: "buy",
        },
        bestSell && bestSell.length > 0 && {
            providers: toProviders(bestSell),
            unitPrice: bestSell[0].bid,
            title: "Mejor Venta",
            type: "sell",
        },
        bestSpread && bestSpread.length > 0 && {
            providers: toProviders(bestSpread),
            unitPrice: bestSpread[0].ask - bestSpread[0].bid,
            title: "Menor Spread",
            type: "spread",
        },
        ...referenceCards,
    ].filter(Boolean);

    if (cards.length === 0) return null;

    return (
        // Sin cajas, iconos ni pastillas: cada columna es una etiqueta, un numero
        // y una linea de texto, separadas por una raya fina. Lo que se mira es el
        // numero; lo demas acompana en chico.
        <div className="w-full mb-10">
            {/* El podio compara solo proveedores que operan a toda hora: se dice
                una vez para las tres, no en cada una. Un banco de la lista de
                abajo puede tener mejor precio y sin esto no cerraba. */}
            {podiumIs24x7 && (
                <p className="mb-5 text-xs text-slate-500 dark:text-slate-400">
                    Entre proveedores que operan las 24 horas. Un banco puede tener mejor precio en horario bancario.
                </p>
            )}
            {/* En escritorio la raya es una sola, de borde a borde, sobre las tres
                columnas: una por columna, cortada por el espacio entre ellas, se
                leia como tres pedazos sueltos. */}
            <div className="grid grid-cols-1 gap-x-10 border-[color:var(--border-color)] lg:grid-cols-3 lg:border-t">
                {cards.map((card, idx) => (
                    // Hasta escritorio cada cifra es una fila (etiqueta y proveedor
                    // a la izquierda, numero a la derecha): apiladas, las tres
                    // ocupaban una pantalla entera, y de a dos quedaba una suelta.
                    <motion.div
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.4, delay: idx * 0.1 }}
                        key={idx}
                        className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 border-t border-[color:var(--border-color)] pt-4 pb-5 text-left lg:flex lg:flex-col lg:border-t-0 lg:pt-5 lg:pb-8"
                    >
                        <h3 className="col-start-1 row-start-1 text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
                            {card.title}
                        </h3>

                        {/* El "$" solo es ambiguo justamente aca: en un sitio de
                            cotizaciones puede leerse como dolares. El sufijo va al
                            lado del numero grande, que es donde cae el ojo. */}
                        <p className="col-start-2 row-start-1 row-span-2 flex items-baseline justify-end gap-x-1.5 self-center sm:gap-x-2 lg:mt-3 lg:self-start lg:flex-wrap lg:justify-start">
                            <span className={`font-display leading-none text-slate-900 dark:text-white tabular-nums ${priceSizeClass(card.unitPrice)}`}>
                                {currencyFormatter.format(card.unitPrice)}
                            </span>
                            <span className="text-xs font-semibold text-slate-400 dark:text-slate-500 tracking-wide">
                                ARS
                            </span>
                        </p>

                        <p className="col-start-1 mt-1 text-sm text-[color:var(--text-color)] opacity-80 lg:mt-4">
                            {card.type !== "reference" && "En "}
                            {card.providers.map((provider, pIdx) => (
                                <span key={pIdx}>
                                    {pIdx > 0 && (pIdx === card.providers.length - 1 ? " y " : ", ")}
                                    <a
                                        href={provider.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-baseline gap-1.5 font-semibold underline decoration-[color:var(--border-color)] underline-offset-4 transition-colors hover:decoration-current"
                                    >
                                        <img
                                            src={provider.logoUrl}
                                            alt=""
                                            className="h-4 w-4 self-center rounded-full object-cover bg-white"
                                            onError={(e) => {
                                                e.target.onerror = null;
                                                e.target.src = default_img;
                                            }}
                                        />
                                        {provider.prettyName}
                                    </a>
                                </span>
                            ))}
                        </p>

                        {card.note && (
                            <p className={`col-span-2 mt-1.5 text-sm tabular-nums ${card.noteIsSaving
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-slate-500 dark:text-slate-400"}`}>
                                {card.note}
                            </p>
                        )}
                    </motion.div>
                ))}
            </div>
        </div>
    );
}
