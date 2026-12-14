import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import ThemeToggle from "./ThemeToggle";
// import ArrowTelegram from "@icons/ArrowTelegram"; // vuelve con el boton de Telegram

// Hasta donde llega el topbar. Tiene que coincidir con el scroll-margin-top de
// index.css, que es el que deja las anclas debajo de el.
const TOP_OFFSET = 112;

const easeInOutCubic = (t) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Solo la marca y el tema, sueltos: sin caja ni links. Es una sola pagina que
// se recorre scrolleando, y una barra de navegacion encima de la pelicula le
// competia a la escena.
const Topbar = () => {
  // Sobre la pelicula no hay fondo; sobre el contenido, un degradado del color
  // de la pagina para que la marca no se mezcle con las tarjetas que pasan
  // por debajo.
  const [overFilm, setOverFilm] = useState(true);
  const tweenRef = useRef(0);

  // Volver arriba con scroll propio: el ancla nativa reescribe la URL a /#top.
  const scrollToTop = (event) => {
    event.preventDefault();
    const from = window.scrollY;
    cancelAnimationFrame(tweenRef.current);
    if (from < 2) return;
    if (prefersReducedMotion()) {
      window.scrollTo(0, 0);
      return;
    }

    const duration = Math.min(1000, Math.max(420, from * 0.55));
    const start = performance.now();
    // Si el usuario mueve la rueda a mitad de camino, manda el usuario.
    const abort = () => cancelAnimationFrame(tweenRef.current);
    window.addEventListener("wheel", abort, { passive: true, once: true });
    window.addEventListener("touchstart", abort, { passive: true, once: true });

    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      window.scrollTo(0, from * (1 - easeInOutCubic(t)));
      if (t < 1) {
        tweenRef.current = requestAnimationFrame(step);
      } else {
        window.removeEventListener("wheel", abort);
        window.removeEventListener("touchstart", abort);
      }
    };
    tweenRef.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    let queued = false;

    const read = () => {
      queued = false;
      // Sin pelicula (portada de reemplazo) siempre hay contenido debajo.
      const film = document.querySelector('section[aria-label="Portada"]');
      const content = document.getElementById("cotizaciones");
      setOverFilm(Boolean(film && content && content.getBoundingClientRect().top > TOP_OFFSET));
    };

    // El handler de scroll no lee layout en cada evento: lo agenda para el
    // proximo frame y listo.
    const onScroll = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(read);
    };

    read();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(tweenRef.current);
    };
  }, []);

  return (
    <motion.header
      initial={{ opacity: 0, y: -16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none fixed inset-x-0 top-0 z-50"
    >
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-[color:var(--background-color)] from-60% to-transparent transition-opacity duration-300
          ${overFilm ? "opacity-0" : "opacity-100"}`}
      />
      <nav className="relative mx-auto flex max-w-6xl items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
        <motion.a
          href="#top"
          onClick={scrollToTop}
          whileHover="hover"
          whileTap={{ scale: 0.97 }}
          className="pointer-events-auto flex items-center gap-2 text-lg font-extrabold tracking-tighter text-[color:var(--text-color)]"
        >
          <motion.span
            variants={{ hover: { rotate: -8, scale: 1.08 } }}
            transition={{ type: "spring", stiffness: 400, damping: 14 }}
            className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-blue-800 text-base font-extrabold text-white shadow-sm dark:from-blue-400 dark:to-blue-600"
          >
            $
          </motion.span>
          <span>
            USD<span className="text-blue-600 dark:text-blue-400">zhin</span>
          </span>
        </motion.a>

        <div className="pointer-events-auto flex items-center gap-2">
          <ThemeToggle />
          {/* Boton de Telegram fuera por ahora: el bot todavia no esta listo y
              apuntaba al repo, no a un bot usable.
          <motion.a
            href="https://github.com/lautaropereirag/usdzhinbot"
            target="_blank"
            rel="noopener noreferrer"
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.96 }}
            transition={{ type: "spring", stiffness: 400, damping: 22 }}
            className="flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-blue-700 dark:bg-blue-500 dark:hover:bg-blue-400"
          >
            <ArrowTelegram />
            <span className="hidden sm:inline">Telegram</span>
          </motion.a>
          */}
        </div>
      </nav>
    </motion.header>
  );
};

export default Topbar;
