import { useEffect, useRef } from "react";
import ReactGA from "react-ga4";
import Hero from "@components/Hero";
import EntryFilm from "@components/EntryFilm";
import Card from "@components/Card";
import Layout from "@components/Layout";
import SectionTitle from "@components/SectionTitle";
import SelectBox from "@components/SelectBox";
import InfoCard from "@components/InfoCard";
import { fetchUSDC } from "@store/usdcSlice";
import Calculator from "@components/Calculator";
import { fetchDollars } from "@store/dolarSlice";
import { fetchPrices } from "@store/pricesSlice";
import ProvidersList from "@components/ProvidersList";
import { useDispatch, useSelector } from "react-redux";
import BestPricesCard from "@components/BestPricesCard";
import { motion, AnimatePresence } from "framer-motion";

// El footer promete datos actualizados cada minuto: este es el intervalo que
// hace que sea cierto.
const refresh_ms = 60000;

const Band = ({ id, tinted = false, className = "", delay = 0, children }) => (
  <motion.section
    id={id}
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.6, delay }}
    className={`relative py-14 sm:py-20 ${tinted ? "bg-[color:var(--band-color)]" : ""} ${className}`}
  >
    <div className="container mx-auto px-4 sm:px-6 lg:px-20">{children}</div>
  </motion.section>
);

const App = () => {
  const dispatch = useDispatch();
  const { data: dollars, loading: loadingDollars } = useSelector(
    (state) => state.dollars
  );
  const { loading: loadingUSDC } = useSelector((state) => state.usdc);
  const { selectedCurrency, lastFetchedAt } = useSelector((state) => state.prices);

  // En un ref y no en las deps del efecto de abajo: si dependiera de el, cada
  // fetch exitoso reiniciaria el intervalo que lo acaba de disparar.
  const lastFetchedRef = useRef(lastFetchedAt);
  useEffect(() => {
    lastFetchedRef.current = lastFetchedAt;
  }, [lastFetchedAt]);

  useEffect(() => {
    dispatch(fetchDollars());
    dispatch(fetchUSDC());
    ReactGA.send({ hitType: "pageview", page: window.location.pathname });
  }, [dispatch]);

  // Refresco automatico. La pestaña en segundo plano no pide nada: no tiene
  // sentido gastar requests contra APIs publicas gratuitas para nadie.
  useEffect(() => {
    const refresh = () => {
      if (document.hidden) return;
      dispatch(fetchPrices(selectedCurrency.name));
      dispatch(fetchDollars());
    };

    const interval = setInterval(refresh, refresh_ms);

    // Al volver a la pestaña se refresca en el acto si el dato ya quedo viejo,
    // en vez de mostrar un precio rancio hasta el proximo tick.
    const handleVisibility = () => {
      const stale =
        !lastFetchedRef.current || Date.now() - lastFetchedRef.current >= refresh_ms;
      if (!document.hidden && stale) refresh();
    };

    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [dispatch, selectedCurrency.name]);

  // Carga inicial, no cualquier fetch: el refresco automatico vuelve a poner
  // loading en true cada minuto, y usar eso desmontaria la seccion de dolares
  // una vez por minuto.
  const isLoading = (loadingDollars || loadingUSDC) && (!dollars || dollars.length === 0);

  const filteredDollars = dollars
    ? dollars.filter((item) => item.casa !== "mayorista")
    : [];

  return (
    <Layout>
      {/* Fuera del container: la pelicula ocupa la pantalla de borde a borde.
          Donde no puede correr queda la portada de siempre, tal cual estaba. */}
      <EntryFilm
        fallback={
          <section className="container mx-auto px-4 sm:px-6 lg:px-20">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
            >
              <Hero />
            </motion.div>
          </section>
        }
      />
      {/* Cada seccion es una franja de borde a borde y se alternan dos fondos:
          asi se lee donde termina una y empieza la otra sin cajas ni divisores.
          relative: tienen que pintarse arriba de la pantalla fijada de la
          pelicula, que es la que deja subir encima al final. */}
      <AnimatePresence>
        {/* Primero lo que responde "donde conviene ahora", sin escribir nada.
            Las monedas van arriba de todo porque cambian la pagina entera: dentro
            de la calculadora parecian solo de ella. Aca aterriza la pelicula. */}
        <Band key="best-prices" id="cotizaciones" tinted delay={0.2}>
          <SectionTitle id="precios" aside={<SelectBox />}>Mejores precios</SectionTitle>
          <div className="mt-4">
            <BestPricesCard />
          </div>
        </Band>

        <Band key="calculadora" id="calculadora" delay={0.4}>
          <SectionTitle>Calculá cuánto te queda</SectionTitle>
          <p className="mt-3 max-w-xl text-sm text-slate-500 dark:text-slate-400">
            Poné un monto y te decimos cuánto recibís con el mejor proveedor, y cuánto con los que siguen.
          </p>
          <div className="mt-8">
            <Calculator />
          </div>
        </Band>

        <Band key="providers" tinted delay={0.4}>
          {/* Las filas no repiten "ARS" una por una: alcanza con decirlo
              una vez arriba de la lista que describe. */}
          <section id="proveedores">
            <SectionTitle aside="Valores en ARS">Todos los proveedores</SectionTitle>
            <div className="mt-4">
              <ProvidersList />
            </div>
          </section>
        </Band>

        {!isLoading && (
          <Band key="dollars" delay={0.6}>
            <SectionTitle id="dolares">Precio dólares</SectionTitle>
            <div className="mt-4 grid grid-cols-1 gap-x-10 lg:grid-cols-2">
              {filteredDollars.map((item, index) => (
                <Card
                  key={`${item.nombre}-${index}`}
                  title={item.nombre}
                  priceBuy={item.compra}
                  priceSell={item.venta}
                />
              ))}
            </div>
          </Band>
        )}

        {!isLoading && (
          <Band key="info" tinted delay={0.6}>
            <section id="info">
              <SectionTitle>Antes de operar</SectionTitle>
              <div className="mt-6">
                <InfoCard />
              </div>
            </section>
          </Band>
        )}

        {isLoading && (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="relative h-64 flex items-center justify-center"
          >
            <span className="text-[color:var(--text-blue-600)]">Cargando...</span>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
};

export default App;