import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { fetchPrices, setSelectedCurrency } from "@store/pricesSlice";

// El label completo es el que usa el resto del sitio (de ahi sale el ticker);
// en las pestanas alcanza con el nombre corto.
const options = [
    { icon: "$", label: "US Dolar (USD)", name: "usd", short: "USD" },
    { icon: "◎", label: "USD Coin (USDC)", name: "usdc", short: "USDC" },
    { icon: "◈", label: "Tether (USDT)", name: "usdt", short: "USDT" },
    { icon: "₿", label: "Bitcoin (BTC)", name: "btc", short: "BTC" },
    { icon: "Ξ", label: "Ethereum (ETH)", name: "eth", short: "ETH" },
    { icon: "R$", label: "PIX (BRL)", name: "brl", short: "PIX" },
];

// Pestanas de texto en vez de un desplegable: son seis y entran a la vista,
// asi que cambiar de moneda es un toque y no dos.
const SelectBox = () => {
    const dispatch = useDispatch();
    const selected = useSelector((state) => state.prices.selectedCurrency);

    useEffect(() => {
        dispatch(fetchPrices(selected.name));
    }, [dispatch, selected.name]);

    return (
        <div role="group" aria-label="Moneda" className="-mb-2 flex max-w-full overflow-x-auto">
            {options.map((opt) => {
                const isSelected = opt.name === selected.name;
                return (
                    <button
                        key={opt.name}
                        type="button"
                        aria-pressed={isSelected}
                        title={opt.label}
                        onClick={() => dispatch(setSelectedCurrency(opt))}
                        className={`shrink-0 cursor-pointer border-b-2 px-3 pb-2 pt-1 text-sm font-semibold tracking-wide transition-colors duration-200 sm:px-4
                            ${isSelected
                                ? "border-blue-600 text-slate-900 dark:border-blue-400 dark:text-white"
                                : "border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"}`}
                    >
                        {opt.short}
                    </button>
                );
            })}
        </div>
    );
};

export default SelectBox;
