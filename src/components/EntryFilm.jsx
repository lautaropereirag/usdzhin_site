import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "@context/ThemeContext";
import { clamp01, span } from "./entryFilm/timeline";

// La pelicula necesita WebGL 2 y es puro movimiento atado al scroll: sin
// soporte, o con movimiento reducido, se muestra la portada de reemplazo.
const canPlayFilm = () =>
  typeof window !== "undefined" &&
  "WebGL2RenderingContext" in window &&
  !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const Film = ({ onUnsupported }) => {
  const { theme } = useTheme();

  const sectionRef = useRef(null);
  const pinRef = useRef(null);
  const stageRef = useRef(null);
  const sceneRef = useRef(null);
  const introRef = useRef(null);
  const middleRef = useRef(null);
  const hintRef = useRef(null);
  const skipRef = useRef(null);
  const themeRef = useRef(theme);

  // Los textos siguen al scroll cuadro a cuadro, asi que se mueven por estilo
  // directo y no por estado: un render de React por cuadro seria un desperdicio.
  const applyProgress = useCallback((progress) => {
    const show = (ref, opacity, shift = 0) => {
      const el = ref.current;
      if (!el) return;
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = shift ? `translate3d(0, ${shift.toFixed(1)}px, 0)` : "";
      // Invisible no alcanza: un boton transparente se sigue pudiendo clickear.
      el.style.visibility = opacity < 0.01 ? "hidden" : "visible";
    };
    const leaving = span(progress, [0.14, 0.24]);
    show(introRef, 1 - leaving, -24 * leaving);
    show(middleRef, span(progress, [0.3, 0.38]) * (1 - span(progress, [0.56, 0.63])));
    show(hintRef, 1 - span(progress, [0.01, 0.06]));
    show(skipRef, 1 - span(progress, [0.8, 0.86]));
  }, []);

  const readProgress = useCallback(() => {
    const section = sectionRef.current;
    if (!section) return 0;
    const rect = section.getBoundingClientRect();
    const travel = rect.height - window.innerHeight;
    return travel > 0 ? clamp01(-rect.top / travel) : 0;
  }, []);

  useEffect(() => {
    themeRef.current = theme;
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    const stage = stageRef.current;
    const pin = pinRef.current;
    let disposed = false;
    let scene = null;

    const onScroll = () => {
      const progress = readProgress();
      if (scene) scene.setProgress(progress);
      else applyProgress(progress);
    };

    // Fuera de pantalla el billete no sigue al mouse: seria dibujar para nadie.
    let onScreen = true;
    const visibility = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
    });
    visibility.observe(pin);

    const onPointer = (event) => {
      if (event.pointerType !== "mouse" || !scene || !onScreen) return;
      scene.setPointer((event.clientX / window.innerWidth) * 2 - 1, (event.clientY / window.innerHeight) * 2 - 1);
    };

    const observer = new ResizeObserver(() => {
      if (!scene) return;
      scene.resize(pin.clientWidth, pin.clientHeight);
      onScroll();
    });

    // three va en un chunk aparte: pesa mas que todo el resto del sitio junto y
    // la portada de siempre no lo necesita.
    import("./entryFilm/scene.js")
      .then(({ createEntryScene }) => {
        if (disposed) return;
        scene = createEntryScene({
          container: stage,
          theme: themeRef.current,
          onFrame: applyProgress,
          onError: onUnsupported,
        });
        sceneRef.current = scene;
        observer.observe(pin);
        onScroll();
      })
      .catch((error) => {
        console.error("No se pudo iniciar la portada animada:", error);
        if (!disposed) onUnsupported();
      });

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pointermove", onPointer, { passive: true });
    onScroll();

    return () => {
      disposed = true;
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      observer.disconnect();
      visibility.disconnect();
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [applyProgress, readProgress, onUnsupported]);


  const caption = "absolute inset-x-5 bottom-[13svh] text-left sm:inset-x-auto sm:left-[6vw] sm:bottom-[11svh]";
  const headline = "font-display text-3xl leading-[0.95] text-slate-900 dark:text-white sm:text-4xl";

  return (
    // Seccion alta con la pantalla fijada adentro: lo que se recorre con el
    // scroll es la pelicula, no la pagina. El margen negativo cancela el
    // padding que el Layout deja para el topbar, que aca flota sobre la escena.
    // El margen de abajo hace que la pagina suba mientras el billete todavia se
    // esta deshaciendo: sin el, entre la pelicula y el contenido quedaria una
    // pantalla vacia entera.
    <section ref={sectionRef} aria-label="Portada" className="relative -mt-24 -mb-[60svh] h-[400svh] sm:-mt-28">
      <div ref={pinRef} className="sticky top-0 h-[100svh] w-full overflow-hidden">
        <div ref={stageRef} aria-hidden="true" className="absolute inset-0" />

        <div ref={introRef} className={`${caption} sm:max-w-md`}>
          <h1 className={headline}>
            <span className="text-blue-600 dark:text-blue-500">El dólar,</span> comparado en serio.
          </h1>
          <p className="mt-4 max-w-sm text-sm text-[color:var(--text-color)] opacity-70 sm:text-base">
            Comparamos todos los proveedores por lo que realmente te queda después de
            comisiones, no por el número de la pantalla.
          </p>
        </div>

        <div ref={middleRef} className={`${caption} sm:max-w-xl`} style={{ opacity: 0, visibility: "hidden" }}>
          <p className={headline}>
            <span className="block">En todos los proveedores,</span>
            <span className="block">actualizado al minuto.</span>
          </p>
        </div>

        <p
          ref={hintRef}
          aria-hidden="true"
          className="absolute bottom-6 left-5 text-[11px] font-semibold uppercase tracking-widest text-[color:var(--text-color)]/45 sm:left-1/2 sm:-translate-x-1/2"
        >
          Deslizá ↓
        </p>

        {/* Quien viene todos los dias a ver el numero no tiene por que mirar la
            pelicula entera cada vez. */}
        <a
          ref={skipRef}
          href="#precios"
          className="absolute bottom-6 right-5 text-[11px] font-semibold uppercase tracking-widest text-[color:var(--text-color)]/50 transition-colors hover:text-[color:var(--text-color)] sm:right-[6vw]"
        >
          Ir a los precios
        </a>
      </div>
    </section>
  );
};

const EntryFilm = ({ fallback }) => {
  const [playable, setPlayable] = useState(canPlayFilm);
  const fallBack = useCallback(() => setPlayable(false), []);
  return playable ? <Film onUnsupported={fallBack} /> : fallback;
};

export default EntryFilm;
