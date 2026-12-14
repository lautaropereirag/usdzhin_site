// Tramos de la pelicula de la portada, en progreso de scroll (0 a 1). Van en un
// modulo aparte, sin three, porque los usan la escena y los textos: si cada uno
// tuviera los suyos se desfasarian, y si el componente los importara de la
// escena arrastraria three al bundle principal.
export const TIMELINE = {
  // El billete se endereza y se acerca.
  settle: [0, 0.3],
  // Un brillo lo cruza de punta a punta.
  sweep: [0.2, 0.4],
  // La foto se vuelve caracteres, de izquierda a derecha.
  wave: [0.38, 0.62],
  // Los caracteres dejan el billete y arman el precio.
  fly: [0.64, 0.88],
  // El precio armado con caracteres le deja el lugar al texto real.
  resolve: [0.9, 0.96],
  // Sin precio que armar, el billete se deshace: termina justo cuando la
  // pantalla se suelta y sube la pagina.
  scatter: [0.64, 1],
};

// Donde descansa el scroll: portada, billete de frente y billete ya en
// caracteres. Entre dos no se queda: la pelicula sigue sola hasta la que viene.
// En cada una los textos tienen que estar enteros o no estar.
export const STOPS = [0, TIMELINE.wave[0], 0.63];

export const clamp01 = (value) => Math.min(1, Math.max(0, value));

export const span = (progress, [from, to]) => clamp01((progress - from) / (to - from));
