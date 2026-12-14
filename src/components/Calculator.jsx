/* eslint-disable no-unused-vars */
// El disable es por `motion`: se usa como `motion.div` en el JSX, pero esta
// config de eslint no lo detecta. Mismo workaround que Card.jsx.
import { useEffect, useMemo, useRef, useState } from "react";
import { useSelector } from "react-redux";
import ConvertIcon from "@icons/ConvertIcon";
import default_img from "@assets/default_img.png";
import RollingNumber from "@components/RollingNumber";
import { motion, AnimatePresence } from "framer-motion";
import {
  arsFormatter,
  caretAfterDigits,
  decimalsFor,
  digitsBefore,
  formatAmountText,
  formatAsset,
  formatSigned,
  parseAmountText,
  parsePastedAmount,
  toAmountText,
} from "@lib/numberFormat";
import { countTiedAtBest, rankByAsk, yieldFor } from "@lib/bestPrice";

const OTHERS_SHOWN = 5;

const Calculator = () => {
  const { data, selectedCurrency } = useSelector((state) => state.prices);

  // El texto crudo vive local para poder borrar el campo y escribir a medias
  // sin que el store quede con un monto invalido en el medio.
  const [raw, setRaw] = useState("");
  const [inverted, setInverted] = useState(false);
  const inputRef = useRef(null);
  const caretRef = useRef(null);
  // Valor exacto arrastrado al invertir. El campo muestra el redondeado, pero la
  // cuenta usa este hasta que el usuario escriba: si no, 500.000 pesos dan
  // 331,79 dolares y al invertir vuelven 500.007,53, que parece un error.
  const exactRef = useRef(null);

  const ticker = selectedCurrency.label.match(/\(([^)]+)\)/)?.[1] ?? "";
  const assetDecimals = decimalsFor(selectedCurrency.name);
  // Lo que se tipea son pesos en modo directo y unidades del activo en invertido.
  const inputDecimals = inverted ? assetDecimals : 2;

  const typed = parseAmountText(raw);
  const amount = exactRef.current ?? typed;
  const ranking = useMemo(() => rankByAsk(data), [data]);
  const best = ranking[0] ?? null;
  const tied = countTiedAtBest(ranking);
  const others = ranking.slice(1, 1 + OTHERS_SHOWN);

  const bestYield = best && amount ? yieldFor(best, amount, inverted) : null;
  const showOthers = Boolean(amount) && others.length > 0;

  // La calculadora no toca el resto de la pagina. El podio y la lista muestran
  // siempre precios por unidad, que es lo que los hace comparables entre si;
  // multiplicarlos por el monto escalaba las tres tarjetas por la misma
  // constante sin agregar informacion, y dejaba cifras raras como un spread
  // multiplicado. La pregunta "cuanto me queda con X" vive solo aca.

  // Reformatear en cada tecla corre los puntos de miles y el cursor se va al
  // final. Se guarda cuantos digitos habia antes del cursor y se lo vuelve a
  // poner despues de esos mismos digitos.
  useEffect(() => {
    if (caretRef.current === null || !inputRef.current) return;
    const position = caretAfterDigits(raw, caretRef.current);
    inputRef.current.setSelectionRange(position, position);
    caretRef.current = null;
  }, [raw]);

  useEffect(() => {
    exactRef.current = null;
  }, [selectedCurrency.name]);

  const handleChange = (event) => {
    const { value, selectionStart } = event.target;
    exactRef.current = null;
    caretRef.current = digitsBefore(value, selectionStart);
    setRaw(formatAmountText(value, inputDecimals));
  };

  // El punto del teclado numerico se convierte en coma antes de entrar. Asi
  // todos los puntos del valor son del agrupador y no hay que adivinar despues
  // cual separador puso quien.
  const handleBeforeInput = (event) => {
    if (event.data !== "." && event.data !== ",") return;
    event.preventDefault();
    exactRef.current = null;
    if (raw.includes(",")) return;
    setRaw(`${raw || "0"},`);
  };

  const handlePaste = (event) => {
    event.preventDefault();
    exactRef.current = null;
    const pasted = parsePastedAmount(event.clipboardData.getData("text"));
    if (pasted !== null) setRaw(toAmountText(pasted, inputDecimals));
  };

  // Al invertir se conserva el valor, no el numero: si tenias 500.000 pesos que
  // daban 330 dolares, pasas a tener 330 dolares. Cambiar el modo y que el campo
  // diga "500.000 USD" no tendria ningun sentido.
  const invert = () => {
    const next = !inverted;
    if (amount && best) {
      const carried = yieldFor(best, amount, inverted);
      exactRef.current = carried;
      setRaw(toAmountText(carried, decimalsFor(next ? selectedCurrency.name : "usd")));
    } else {
      exactRef.current = null;
    }
    setInverted(next);
    inputRef.current?.focus();
  };

  const topLabel = inverted ? "Quiero" : "Tengo";
  const bottomLabel = inverted ? "Necesitás" : "Recibís";
  const inputUnit = inverted ? ticker : "ARS";
  const resultUnit = inverted ? "ARS" : ticker;

  // Sin monto el resultado es un cero apagado, igual que el campo de al lado:
  // los dos lados de la cuenta se ven del mismo modo.
  const resultText = bestYield === null
    ? "0"
    : inverted
      ? arsFormatter.format(bestYield)
      : formatAsset(bestYield, selectedCurrency.name);

  // Siempre a la vista y sin tarjeta: dos numeros grandes enfrentados, como
  // el resto del sitio. Antes vivia colapsada detras de un boton porque abierta
  // y vacia era una tarjeta enorme; en una linea no ocupa casi nada.
  // Los dos lados de la cuenta comparten alto y raya: tienen que leerse como
  // dos mitades de lo mismo.
  return (
    <section className="w-full">
      <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-[1fr_auto_1fr]">
        <div className="min-w-0">
          <label
            htmlFor="calc-amount"
            className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400"
          >
            {topLabel} <span className="text-blue-600 dark:text-blue-400">{inputUnit}</span>
          </label>
          <input
            ref={inputRef}
            id="calc-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={raw}
            onChange={handleChange}
            onBeforeInput={handleBeforeInput}
            onPaste={handlePaste}
            placeholder="0"
            aria-label={`Monto en ${inputUnit}`}
            className="font-display mt-2 block h-[calc(2.75rem+1px)] sm:h-[calc(3.5rem+1px)] w-full border-b border-[color:var(--border-color)] bg-transparent pb-2 text-4xl leading-none tabular-nums text-slate-900 outline-none transition-colors placeholder:text-slate-300 focus:border-blue-600 sm:text-5xl dark:text-white dark:placeholder:text-slate-700 dark:focus:border-blue-400"
          />
        </div>

        <button
          type="button"
          onClick={invert}
          title="Invertir"
          aria-label="Invertir la cuenta"
          className="flex h-10 w-10 cursor-pointer items-center justify-center justify-self-start self-center text-slate-400 transition-colors duration-200 hover:text-blue-600 lg:justify-self-center dark:hover:text-blue-400"
        >
          <ConvertIcon className="h-5 w-5" />
        </button>

        <div className="min-w-0">
          <span className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
            {bottomLabel} <span className="text-blue-600 dark:text-blue-400">{resultUnit}</span>
          </span>
          <div className="font-display mt-2 flex h-[calc(2.75rem+1px)] sm:h-[calc(3.5rem+1px)] items-end border-b border-[color:var(--border-color)] pb-2 text-4xl leading-none text-slate-900 sm:text-5xl dark:text-white">
            <RollingNumber value={resultText} className={bestYield === null ? "text-slate-300 dark:text-slate-700" : undefined} />
          </div>
          <p className="mt-3 min-h-[1.25rem] text-sm text-slate-500 dark:text-slate-400">
            {!data && "Buscando cotizaciones..."}
            {data && !best && "No hay cotizaciones disponibles para este activo."}
            {best && (
              <>
                Con{" "}
                <span className="font-semibold text-[color:var(--text-color)]">{best.prettyName}</span>
                {tied > 1 && ` y ${tied - 1} más`}, a {arsFormatter.format(best.ask)} por {ticker}
              </>
            )}
          </p>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {showOthers && (
          <motion.div
            key="otros"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="mt-6"
          >
            {/* Mismas columnas que las dos mitades de arriba, con el hueco del
                boton de invertir: la lista cae justo debajo de cada una. */}
            <p className="text-xs font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400">
              Con otros proveedores
            </p>
            <ul className="mt-2 grid gap-x-8 sm:grid-cols-2 lg:grid-cols-[1fr_2.5rem_1fr] lg:[&>li:nth-child(odd)]:col-start-1 lg:[&>li:nth-child(even)]:col-start-3">
              {others.map((provider) => {
                const value = yieldFor(provider, amount, inverted);
                const delta = value - bestYield;
                return (
                  <li key={provider.slug ?? provider.prettyName} className="border-b border-[color:var(--border-color)]">
                    <a
                      href={provider.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 py-2.5 transition-opacity hover:opacity-70"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <img
                          src={provider.logoUrl || provider.logo || default_img}
                          alt=""
                          className="h-5 w-5 shrink-0 rounded-full bg-white object-cover"
                          onError={(e) => {
                            e.target.onerror = null;
                            e.target.src = default_img;
                          }}
                        />
                        <span className="truncate text-sm text-[color:var(--text-color)]">
                          {provider.prettyName}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-baseline gap-3 tabular-nums">
                        <RollingNumber
                          className="text-sm font-semibold text-[color:var(--text-color)]"
                          value={inverted
                            ? arsFormatter.format(value)
                            : formatAsset(value, selectedCurrency.name)}
                        />
                        <span className="flex w-16 justify-end text-xs text-rose-600 dark:text-rose-400">
                          {delta === 0 ? "—" : (
                            <RollingNumber value={formatSigned(delta, inverted ? 2 : assetDecimals)} />
                          )}
                        </span>
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default Calculator;
