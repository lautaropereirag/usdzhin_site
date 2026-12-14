import { useCallback, useEffect, useRef, useState } from "react";
import { useTheme } from "@context/ThemeContext";
import { STOPS, clamp01, span } from "./entryFilm/timeline";

// Cuanto puede quedar el scroll de una parada y seguir contando como parado en
// ella, en px: los navegadores redondean la posicion.
const STOP_SLACK = 2;
const IDLE_MS = 140;

const easeInOutSine = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);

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
    // Se va antes de la parada de 0.63: ahi el billete tiene que quedar solo.
    show(middleRef, span(progress, [0.3, 0.38]) * (1 - span(progress, [0.52, 0.59])));
    show(hintRef, 1 - span(progress, [0.01, 0.06]));
    show(skipRef, 1 - span(progress, [0.8, 0.86]));
  }, []);

  // Donde empieza la pelicula en el documento y cuanto scroll dura.
  const readTrack = useCallback(() => {
    const section = sectionRef.current;
    if (!section) return null;
    const rect = section.getBoundingClientRect();
    return { top: rect.top + window.scrollY, travel: rect.height - window.innerHeight };
  }, []);

  const readProgress = useCallback(() => {
    const track = readTrack();
    return track && track.travel > 0 ? clamp01((window.scrollY - track.top) / track.travel) : 0;
  }, [readTrack]);

  useEffect(() => {
    themeRef.current = theme;
    sceneRef.current?.setTheme(theme);
  }, [theme]);

  useEffect(() => {
    const stage = stageRef.current;
    const pin = pinRef.current;
    let disposed = false;
    let scene = null;

    // Paradas: el scroll no descansa a medio pasar. Cuando se queda quieto
    // entre dos, sigue solo hasta la que viene en el sentido en que se movio.
    // La ultima es la primera franja ya acomodada bajo el topbar; de ahi para
    // abajo el scroll es libre.
    let rest = window.scrollY;
    let idleId = 0;
    let glideId = 0;
    let glideDir = 0;
    // Donde dejo el scroll el ultimo cuadro del recorrido automatico.
    let glideY = 0;
    // Sentido a retomar si lo cortan y despues nadie mueve el scroll.
    let resume = 0;
    let touching = false;

    const readStops = () => {
      const track = readTrack();
      if (!track || track.travel <= 0) return null;
      const end = track.top + track.travel;
      const stops = STOPS.map((stop) => track.top + stop * track.travel);
      const content = document.getElementById("cotizaciones");
      if (!content) return { stops: [...stops, end], travel: track.travel };
      // El mismo margen que usan las anclas, para caer donde cae /#cotizaciones.
      const margin = parseFloat(getComputedStyle(content).scrollMarginTop) || 0;
      const anchor = content.getBoundingClientRect().top + window.scrollY - margin;
      // Con la pagina corta (sin datos) el ancla puede quedar donde el scroll
      // no llega: ahi el recorrido nunca terminaria y volveria a arrancar solo.
      const bottom = document.documentElement.scrollHeight - window.innerHeight;
      return { stops: [...stops, Math.min(Math.max(end, anchor), bottom)], travel: track.travel };
    };

    // Mientras sigue sola, girar la rueda en el mismo sentido no suma; en
    // contra, la corta.
    const onWheel = (event) => {
      if (!event.deltaY) return;
      if (Math.sign(event.deltaY) === glideDir) event.preventDefault();
      else stopGlide();
    };

    const endGlide = () => {
      cancelAnimationFrame(glideId);
      glideId = 0;
      window.removeEventListener("wheel", onWheel);
    };

    const settle = () => {
      window.clearTimeout(idleId);
      idleId = window.setTimeout(glide, IDLE_MS);
    };

    function stopGlide() {
      if (!glideId) return;
      endGlide();
      // Desde donde lo dejo el recorrido, no desde donde esta ahora: el que lo
      // corto pudo haber movido ya el scroll, y ese movimiento es el que dice
      // para que lado seguir.
      rest = glideY;
      resume = glideDir;
      settle();
    }

    function glide() {
      idleId = 0;
      if (touching || glideId) return;
      const found = readStops();
      if (!found) return;
      const { stops, travel } = found;
      const from = window.scrollY;
      const last = stops[stops.length - 1];
      if (from >= last - STOP_SLACK) {
        rest = last;
        resume = 0;
        return;
      }

      const heading = from > rest + STOP_SLACK ? 1 : from < rest - STOP_SLACK ? -1 : resume;
      resume = 0;
      let goal;
      if (heading > 0) goal = stops.find((stop) => stop >= from - STOP_SLACK);
      else if (heading < 0) goal = [...stops].reverse().find((stop) => stop <= from + STOP_SLACK);
      else goal = stops.reduce((a, b) => (Math.abs(b - from) < Math.abs(a - from) ? b : a));
      if (goal === undefined || Math.abs(goal - from) < 1) {
        rest = goal ?? from;
        return;
      }

      const duration = Math.min(2000, Math.max(700, (Math.abs(goal - from) / travel) * 4200));
      const start = performance.now();
      glideY = from;
      glideDir = Math.sign(goal - from);
      // No pasivo y solo mientras dura: asi la rueda no paga ese costo el resto
      // del tiempo.
      window.addEventListener("wheel", onWheel, { passive: false });

      const step = (now) => {
        // Si el scroll no esta donde lo dejo el cuadro anterior, lo movio otro
        // (un ancla, el logo, el teclado): manda ese.
        if (Math.abs(window.scrollY - glideY) > STOP_SLACK) {
          stopGlide();
          return;
        }
        const t = clamp01((now - start) / duration);
        glideY = from + (goal - from) * easeInOutSine(t);
        window.scrollTo({ top: glideY, behavior: "instant" });
        if (t < 1) {
          glideId = requestAnimationFrame(step);
        } else {
          endGlide();
          rest = goal;
        }
      };
      glideId = requestAnimationFrame(step);
    }

    const onTouchStart = () => {
      touching = true;
      stopGlide();
    };
    const onTouchEnd = (event) => {
      touching = event.touches.length > 0;
      settle();
    };

    const onScroll = () => {
      const progress = readProgress();
      if (scene) scene.setProgress(progress);
      else applyProgress(progress);
      if (!glideId) settle();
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
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
    onScroll();

    return () => {
      disposed = true;
      window.clearTimeout(idleId);
      endGlide();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
      observer.disconnect();
      visibility.disconnect();
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [applyProgress, readProgress, readTrack, onUnsupported]);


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
