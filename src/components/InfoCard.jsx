// Texto corrido en dos columnas: a la izquierda lo que hay que saber de los
// precios, a la derecha las dos dudas que mas aparecen. Sin tarjetas ni vinetas.
const InfoCard = () => {
    const paragraph = "text-base leading-relaxed text-slate-600 dark:text-slate-400";
    const term = "text-xs font-semibold uppercase tracking-widest text-slate-900 dark:text-white";
    const definition = "mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400";
    return (
        <div className="grid gap-10 lg:grid-cols-[2fr_1fr] lg:gap-16">
            <div className="space-y-5">
                <p className={paragraph}>
                    Las cotizaciones son de referencia: salen de juntar datos de varias fuentes del
                    mercado financiero y cripto, y se actualizan cada minuto.
                </p>
                <p className={paragraph}>
                    El precio final puede ser distinto por spreads, comisiones, slippage y la liquidez
                    de cada plataforma. Antes de operar, verificalo en la que vayas a usar.
                </p>
                <p className="text-sm leading-relaxed text-slate-500 dark:text-slate-400">
                    No garantizamos que los datos sean exactos ni que estén al día, y no nos hacemos
                    responsables por decisiones tomadas en base a ellos. Usalos para comparar.
                </p>
            </div>

            <dl className="space-y-8">
                <div>
                    <dt className={term}>¿Qué es el spread?</dt>
                    <dd className={definition}>
                        La diferencia entre el precio de compra y el de venta. Es lo que cobra el
                        intermediario: cuanto más chico, mejor el cambio.
                    </dd>
                </div>
                <div>
                    <dt className={term}>¿Por qué solo 24 horas?</dt>
                    <dd className={definition}>
                        Los mejores precios comparan solo proveedores que operan a toda hora. En la lista
                        completa puede haber un banco más barato, pero solo sirve en horario bancario y,
                        en general, siendo cliente.
                    </dd>
                </div>
            </dl>
        </div>
    );
};

export default InfoCard;
