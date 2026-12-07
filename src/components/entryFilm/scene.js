import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Group,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  TextureLoader,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { TIMELINE, clamp01, span } from "./timeline";

// Las texturas salen de un escaneo plano a 1200 dpi de un billete Serie 1996
// (Wikimedia Commons, 100DOLLARSNOTES-SERIE1996-7065.jpg, CC0), recortado al
// borde del papel. Este es su aspecto.
const BILL_ASPECT = 4096 / 1719;
const HALF_W = BILL_ASPECT / 2;
const TEXTURES = { regular: "/film/bill-front-2048.webp", large: "/film/bill-front-4096.webp" };

// De menos a mas tinta. Es la misma rampa que usa el billete ASCII de siempre.
const RAMP = " .`':;-~+=*ox%O#@";
// El precio se arma con sus propios caracteres: el 1 esta hecho de unos.
const PRICE_CHARS = "0123456789$,";
const GLYPHS = RAMP + PRICE_CHARS;
const ATLAS_COLS = 8;
const ATLAS_ROWS = 4;
const GLYPH_W = 64;
const GLYPH_H = 112;

// Lente larga y camara lejos: casi sin deformacion, como una foto de producto.
const CAM_FOV = 18;
const CAM_DIST = 10;
const VIEW_H = 2 * CAM_DIST * Math.tan((CAM_FOV * Math.PI) / 360);

// La pagina es la mesa (z = 0) y la luz viene de arriba a la izquierda.
const LIGHT = new Vector3(-0.32, 0.46, 1).normalize();

// Como arranca el billete: apoyado casi plano, apenas girado y con el papel
// combado. `shift` lo corre a la derecha (en anchos de pantalla) para dejarle
// aire al titular, que va abajo a la izquierda.
const START_POSE = {
  desktop: { rx: -0.16, ry: 0.2, rz: -0.13, lift: 0.36, shift: 0.05 },
  mobile: { rx: -0.14, ry: 0.16, rz: -0.2, lift: 0.34, shift: 0 },
};
// Despues se endereza, pero no del todo: perfectamente de frente parece un
// escaneo pegado en la pagina y no un objeto.
const REST_POSE = { rx: -0.03, ry: 0.04, lift: 0.12, bend: 0.22 };

const THEMES = {
  light: { ink: "#1d4ed8", invert: 0, shadow: "#10203f", shadowOpacity: 0.36, gain: 1.4 },
  // En oscuro la tinta es clara sobre fondo oscuro, asi que la rampa se invierte:
  // mas caracter donde el billete es mas claro, y se lee en positivo.
  dark: { ink: "#60a5fa", invert: 1, shadow: "#000000", shadowOpacity: 0.62, gain: 1.15 },
};

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

// Comba del papel. La misma cuenta vive en GLSL (billBend) para los vertices y
// aca para las esquinas que proyectan la sombra.
const bendZ = (x, y, amount) => {
  const xn = x / HALF_W;
  const yn = y * 2;
  return amount * (0.07 * xn * xn - 0.02 * xn * yn + 0.012 * Math.sin(3.1 * xn + 1));
};

const SHARED_GLSL = /* glsl */ `
  float billBend(vec2 p, float halfW, float amount, out vec2 slope) {
    float xn = p.x / halfW;
    float yn = p.y * 2.0;
    float phase = 3.1 * xn + 1.0;
    slope = amount * vec2((0.14 * xn - 0.02 * yn + 0.0372 * cos(phase)) / halfW, -0.04 * xn);
    return amount * (0.07 * xn * xn - 0.02 * xn * yn + 0.012 * sin(phase));
  }

  float hash21(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  // Orden en que la onda toca cada celda: de izquierda a derecha, apenas
  // inclinada y con un poco de ruido para que el frente no sea una regla.
  float waveCoord(vec2 cell, vec2 grid) {
    vec2 c = (cell + 0.5) / grid;
    return c.x * 0.86 + (1.0 - c.y) * 0.14 + (hash21(cell) - 0.5) * 0.07;
  }

  float waveFront(float wave) {
    return mix(-0.15, 1.15, wave);
  }
`;

const BILL_VERTEX = /* glsl */ `
  uniform float uBend;
  uniform float uHalfW;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  ${SHARED_GLSL}

  void main() {
    vUv = uv;
    vec2 slope;
    vec3 p = position;
    p.z += billBend(p.xy, uHalfW, uBend, slope);
    vNormal = normalize(normalMatrix * normalize(vec3(-slope, 1.0)));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vViewPos = mv.xyz;
    gl_Position = projectionMatrix * mv;
  }
`;

const BILL_FRAGMENT = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec2 uGrid;
  uniform vec3 uInk;
  uniform vec3 uLight;
  uniform float uWave;
  uniform float uSweep;
  uniform float uOpacity;
  uniform float uAspect;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewPos;
  ${SHARED_GLSL}

  void main() {
    // Sesgo negativo: el grabado es puro detalle fino y el mipmap por defecto
    // lo empasta cuando el billete se ve chico.
    vec3 paper = texture2D(uMap, vUv, -0.4).rgb;

    vec3 n = normalize(vNormal);
    float diffuse = max(dot(n, uLight), 0.0);
    vec3 halfway = normalize(uLight + normalize(-vViewPos));
    float sheen = pow(max(dot(n, halfway), 0.0), 28.0);
    vec3 color = paper * (0.5 + 0.57 * diffuse) + sheen * 0.05;

    float across = vUv.x + (vUv.y - 0.5) * 0.35;
    float glint = exp(-pow((across - uSweep) / 0.1, 2.0));
    color += glint * 0.09 * (0.35 + 0.65 * paper);

    // Justo antes de volverse caracteres, la foto se va a la tinta del sitio.
    vec2 cell = floor(vUv * uGrid);
    float order = waveCoord(cell, uGrid);
    float front = waveFront(uWave);
    float photo = smoothstep(front - 0.02, front + 0.03, order);
    float closeness = 1.0 - smoothstep(front, front + 0.16, order);
    float luma = dot(color, vec3(0.299, 0.587, 0.114));
    vec3 duotone = mix(uInk, vec3(1.0), smoothstep(0.08, 0.8, luma));
    color = mix(color, duotone, closeness * 0.85);

    // Borde suavizado y esquinas apenas gastadas, como las de un billete usado.
    vec2 q = abs(vUv - 0.5) * vec2(uAspect, 1.0);
    vec2 d = q - (vec2(uAspect, 1.0) * 0.5 - 0.012);
    float dist = length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - 0.012;
    float edge = 1.0 - smoothstep(-fwidth(dist), fwidth(dist), dist);

    gl_FragColor = vec4(color, edge * photo * uOpacity);
    #include <colorspace_fragment>
  }
`;

const SHADOW_VERTEX = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SHADOW_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec2 uSoft;
  uniform float uOpacity;
  uniform float uWave;
  varying vec2 vUv;

  void main() {
    float ax = smoothstep(0.0, uSoft.x, vUv.x) * smoothstep(0.0, uSoft.x, 1.0 - vUv.x);
    float ay = smoothstep(0.0, uSoft.y, vUv.y) * smoothstep(0.0, uSoft.y, 1.0 - vUv.y);
    // Los caracteres no hacen sombra: se va junto con el papel.
    float front = mix(-0.15, 1.15, uWave);
    float kept = smoothstep(front - 0.05, front + 0.12, vUv.x);
    gl_FragColor = vec4(uColor, ax * ay * kept * uOpacity);
    #include <colorspace_fragment>
  }
`;

const GLYPH_VERTEX = /* glsl */ `
  attribute vec2 aCell;
  attribute vec2 aCellId;
  attribute float aLum;
  attribute vec4 aRand;
  attribute vec4 aTarget;
  attribute float aPriceGlyph;
  uniform mat4 uBillMatrix;
  uniform vec2 uGrid;
  uniform vec2 uCell;
  uniform vec2 uTargetCell;
  uniform float uBend;
  uniform float uHalfW;
  uniform float uWave;
  uniform float uFly;
  uniform float uInvert;
  uniform float uRampMax;
  uniform float uOpacity;
  uniform float uStay;
  varying vec2 vUv;
  varying float vGlyph;
  varying float vAlpha;
  ${SHARED_GLSL}

  void main() {
    vUv = uv;

    float order = waveCoord(aCellId, uGrid);
    float front = waveFront(uWave);
    float shown = 1.0 - smoothstep(front - 0.07, front + 0.005, order);

    // Apoyado sobre el billete, con su misma comba y su misma pose.
    vec2 slope;
    vec2 local = aCell + position.xy * uCell;
    vec3 onBill = (uBillMatrix * vec4(local, billBend(local, uHalfW, uBend, slope), 1.0)).xyz;

    // Salen escalonados, de izquierda a derecha, y cada uno tarda la mitad del tramo.
    float delay = 0.5 * (0.55 * aRand.x + 0.45 * (aCell.x / (2.0 * uHalfW) + 0.5));
    float t = clamp((uFly - delay) / 0.5, 0.0, 1.0);
    float e = t * t * (3.0 - 2.0 * t);

    // aTarget.w: 1 se queda en el precio, 0.5 llega y se apaga (varios comparten
    // celda y apilados engordarian el trazo), 0 no tiene destino: sube como
    // polvo y se apaga.
    float bound = step(0.25, aTarget.w);
    float keeper = step(0.75, aTarget.w);
    vec3 dest = aTarget.xyz + vec3(position.xy * uTargetCell, 0.0);
    vec3 arc = sin(3.14159265 * e) * vec3((aRand.yz - 0.5) * 0.22, 0.3 + 0.45 * aRand.w);
    vec3 adrift = onBill + vec3((aRand.y - 0.5) * 0.9, 0.5 + 0.9 * aRand.z, 0.3 + 0.5 * aRand.w);
    vec3 world = mix(onBill, mix(adrift, dest, bound), e) + arc * bound;

    float density = mix(1.0 - aLum, aLum, uInvert);
    density = density * density * (3.0 - 2.0 * density);
    float glyph = floor(density * uRampMax + 0.5);
    // En el aire el caracter baraja, y al llegar ya es el digito que le toca.
    if (e > 0.2 && bound > 0.5) glyph = 1.0 + floor(fract(aRand.w * 7.0 + floor(e * 9.0) * 0.37) * uRampMax);
    if (e > 0.78 && bound > 0.5) glyph = aPriceGlyph;
    vGlyph = glyph;

    // Sobre el billete la tinta tambien acompaña al tono: a este tamaño la forma
    // del caracter sola no alcanza para separar la cara del fondo.
    float tone = mix(mix(0.3, 1.0, density), 1.0, smoothstep(0.0, 0.3, e) * bound);
    float landed = mix(1.0 - smoothstep(0.72, 1.0, e), 1.0, keeper);
    float gone = 1.0 - smoothstep(0.15, 0.9, e);
    vAlpha = shown * tone * mix(gone * uStay, landed * uOpacity, bound);

    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  }
`;

const GLYPH_FRAGMENT = /* glsl */ `
  uniform sampler2D uAtlas;
  uniform vec3 uInk;
  uniform vec2 uAtlasGrid;
  uniform float uGain;
  varying vec2 vUv;
  varying float vGlyph;
  varying float vAlpha;

  void main() {
    if (vAlpha < 0.004) discard;
    float glyph = floor(vGlyph + 0.5);
    vec2 slot = vec2(mod(glyph, uAtlasGrid.x), floor(glyph / uAtlasGrid.x));
    // Un margen adentro de la celda: sin el, los mipmaps mezclan vecinos.
    vec2 inner = mix(vec2(0.03), vec2(0.97), vUv);
    vec2 uv = vec2((slot.x + inner.x) / uAtlasGrid.x, 1.0 - (slot.y + 1.0 - inner.y) / uAtlasGrid.y);
    float coverage = clamp(texture2D(uAtlas, uv).a * uGain, 0.0, 1.0);
    gl_FragColor = vec4(uInk, coverage * vAlpha);
    #include <colorspace_fragment>
  }
`;

const glyphIndex = (char) => {
  if (char === ".") return RAMP.indexOf(".");
  const extra = PRICE_CHARS.indexOf(char);
  return extra >= 0 ? RAMP.length + extra : RAMP.length - 1;
};

const makeAtlas = () => {
  const canvas = document.createElement("canvas");
  canvas.width = ATLAS_COLS * GLYPH_W;
  canvas.height = ATLAS_ROWS * GLYPH_H;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = `700 ${Math.round(GLYPH_H * 0.74)}px ui-monospace, "SFMono-Regular", Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;
  for (let i = 0; i < GLYPHS.length; i++) {
    const x = (i % ATLAS_COLS) * GLYPH_W + GLYPH_W / 2;
    const y = Math.floor(i / ATLAS_COLS) * GLYPH_H + GLYPH_H * 0.76;
    ctx.fillText(GLYPHS[i], x, y);
  }
  const texture = new CanvasTexture(canvas);
  texture.minFilter = LinearMipmapLinearFilter;
  texture.magFilter = LinearFilter;
  return texture;
};

// Luminancia del billete por celda, con autocontraste: el papel crema y la
// tinta gris ocupan una franja angosta, y sin estirarla la rampa usaria tres
// caracteres de los diecisiete.
const sampleLuminance = (image, cols, rows) => {
  const k = 4;
  const canvas = document.createElement("canvas");
  canvas.width = cols * k;
  canvas.height = rows * k;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

  const lum = new Float32Array(cols * rows);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      let sum = 0;
      for (let y = 0; y < k; y++) {
        for (let x = 0; x < k; x++) {
          const at = ((row * k + y) * canvas.width + col * k + x) * 4;
          sum += 0.299 * data[at] + 0.587 * data[at + 1] + 0.114 * data[at + 2];
        }
      }
      lum[row * cols + col] = sum / (k * k * 255);
    }
  }

  const sorted = Float32Array.from(lum).sort();
  const low = sorted[Math.floor(sorted.length * 0.03)];
  const high = sorted[Math.floor(sorted.length * 0.97)];
  const range = high - low || 1;
  for (let i = 0; i < lum.length; i++) lum[i] = clamp01((lum[i] - low) / range);
  return lum;
};

// Celdas que ocupa el precio, medidas sobre el mismo texto que muestra el DOM
// (misma fuente, tamaño y caja) para que al final uno reemplace al otro sin salto.
const priceCells = ({ text, font, fontSize, left, top, width, height }, mobile) => {
  // Con line-height 1 los numeros de Anton se salen de la caja por arriba y abajo.
  const pad = Math.ceil(fontSize * 0.5);
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(width) + 2;
  canvas.height = Math.ceil(height) + pad * 2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.font = font;
  ctx.fillStyle = "#fff";
  ctx.textBaseline = "alphabetic";
  const metrics = ctx.measureText(text);
  const ascent = metrics.fontBoundingBoxAscent;
  const descent = metrics.fontBoundingBoxDescent;
  ctx.fillText(text, 0, pad + (height - (ascent + descent)) / 2 + ascent);

  const starts = [];
  for (let i = 0; i < text.length; i++) starts.push(ctx.measureText(text.slice(0, i)).width);

  const cellW = clamp(fontSize * 0.034, mobile ? 3.4 : 5.2, 11);
  const cellH = cellW * (GLYPH_H / GLYPH_W);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const alphaAt = (x, y) => {
    const xi = clamp(Math.round(x), 0, canvas.width - 1);
    const yi = clamp(Math.round(y), 0, canvas.height - 1);
    return data[(yi * canvas.width + xi) * 4 + 3];
  };

  const cells = [];
  for (let y = cellH / 2; y < canvas.height; y += cellH) {
    for (let x = cellW / 2; x < canvas.width; x += cellW) {
      const dx = cellW * 0.3;
      const dy = cellH * 0.3;
      const cover =
        (alphaAt(x, y) * 2 + alphaAt(x - dx, y - dy) + alphaAt(x + dx, y - dy) + alphaAt(x - dx, y + dy) + alphaAt(x + dx, y + dy)) / 6;
      if (cover < 128) continue;
      let char = 0;
      while (char + 1 < text.length && starts[char + 1] <= x) char++;
      cells.push({ x: left + x, y: top - pad + y, glyph: glyphIndex(text[char]), key: x + Math.random() * cellW * 6 });
    }
  }
  cells.sort((a, b) => a.key - b.key);
  return { cells, cellW, cellH };
};

export const createEntryScene = ({ container, theme, onFrame, onError }) => {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "display:block;width:100%;height:100%";
  container.appendChild(canvas);

  let renderer;
  try {
    renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance" });
  } catch (error) {
    canvas.remove();
    throw error;
  }
  renderer.setClearColor(0x000000, 0);

  const size = { w: Math.max(1, container.clientWidth), h: Math.max(1, container.clientHeight) };
  const scene = new Scene();
  const camera = new PerspectiveCamera(CAM_FOV, size.w / size.h, 0.1, 50);
  camera.position.set(0, 0, CAM_DIST);

  let themeConfig = THEMES[theme] ?? THEMES.light;
  const ink = new Color(themeConfig.ink);
  const shadowColor = new Color(themeConfig.shadow);
  const grid = new Vector2(1, 1);

  // --- sombra sobre la mesa ---
  const shadowGeometry = new BufferGeometry();
  const shadowPositions = new BufferAttribute(new Float32Array(12), 3);
  shadowGeometry.setAttribute("position", shadowPositions);
  shadowGeometry.setAttribute("uv", new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
  shadowGeometry.setIndex([0, 1, 2, 2, 1, 3]);
  const shadowMaterial = new ShaderMaterial({
    vertexShader: SHADOW_VERTEX,
    fragmentShader: SHADOW_FRAGMENT,
    uniforms: {
      uColor: { value: shadowColor },
      uSoft: { value: new Vector2(0.1, 0.1) },
      uOpacity: { value: 0 },
      uWave: { value: 0 },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.frustumCulled = false;
  shadow.renderOrder = 0;
  scene.add(shadow);

  // --- billete ---
  const billMaterial = new ShaderMaterial({
    vertexShader: BILL_VERTEX,
    fragmentShader: BILL_FRAGMENT,
    uniforms: {
      uMap: { value: null },
      uGrid: { value: grid },
      uInk: { value: ink },
      uLight: { value: LIGHT },
      uBend: { value: 1 },
      uHalfW: { value: HALF_W },
      uWave: { value: 0 },
      uSweep: { value: -1 },
      uOpacity: { value: 0 },
      uAspect: { value: BILL_ASPECT },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const billMesh = new Mesh(new PlaneGeometry(BILL_ASPECT, 1, 96, 40), billMaterial);
  billMesh.frustumCulled = false;
  billMesh.renderOrder = 1;
  const bill = new Group();
  bill.add(billMesh);
  scene.add(bill);

  // --- caracteres ---
  const atlas = makeAtlas();
  const glyphMaterial = new ShaderMaterial({
    vertexShader: GLYPH_VERTEX,
    fragmentShader: GLYPH_FRAGMENT,
    uniforms: {
      uAtlas: { value: atlas },
      uAtlasGrid: { value: new Vector2(ATLAS_COLS, ATLAS_ROWS) },
      uInk: { value: ink },
      uBillMatrix: { value: new Matrix4() },
      uGrid: { value: grid },
      uCell: { value: new Vector2(1, 1) },
      uTargetCell: { value: new Vector2(1, 1) },
      uBend: { value: 1 },
      uHalfW: { value: HALF_W },
      uWave: { value: 0 },
      uFly: { value: 0 },
      uInvert: { value: themeConfig.invert },
      uRampMax: { value: RAMP.length - 1 },
      uOpacity: { value: 0 },
      uStay: { value: 0 },
      uGain: { value: themeConfig.gain },
    },
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const glyphs = new Mesh(new BufferGeometry(), glyphMaterial);
  glyphs.frustumCulled = false;
  glyphs.renderOrder = 2;
  glyphs.visible = false;
  scene.add(glyphs);

  let texture = null;
  let cells = null;
  let priceLayout = null;
  let hasTargets = false;
  let boost = 1;
  let disposed = false;
  let frameId = 0;
  let lastTime = 0;
  let target = 0;
  let current = 0;
  let intro = 0;
  const pointer = { x: 0, y: 0 };
  const parallax = { x: 0, y: 0 };
  const corners = [new Vector3(), new Vector3(), new Vector3(), new Vector3()];
  const axisX = new Vector3();
  const axisY = new Vector3();

  // Cuanto del ancho de la pantalla ocupa el billete al empezar y de frente.
  const framing = () => {
    const mobile = size.w < 640;
    const viewW = (VIEW_H * size.w) / size.h;
    // En pantallas bajas manda el alto: el billete no pasa del 54%, que es lo
    // que deja lugar al texto de abajo.
    const byHeight = (0.54 * VIEW_H * BILL_ASPECT) / viewW;
    const front = Math.min(mobile ? 0.92 : 0.72, byHeight);
    // En celular arranca mas grande que la pantalla: entero quedaria una tira.
    const start = mobile ? Math.min(1.16, byHeight * 1.5) : Math.min(0.54, byHeight * 0.75);
    return { mobile, viewW, start, front };
  };

  const rebuildTargets = () => {
    if (!cells) return;
    const { targets, priceGlyphs, order, count } = cells;
    targets.array.fill(0);
    hasTargets = false;

    if (priceLayout) {
      const { mobile } = framing();
      const price = priceCells(priceLayout, mobile);
      if (price.cells.length > 0) {
        const unit = VIEW_H / size.h;
        const taken = new Uint8Array(price.cells.length);
        // Viajan unos pocos por celda del precio, repartidos parejo por todo el
        // billete; el resto se apaga en el lugar. Todos volando eran una nube.
        const stride = Math.max(1, Math.floor(count / (price.cells.length * 4)));
        const travelers = Math.ceil(count / stride);
        for (let rank = 0; rank < count; rank += stride) {
          const instance = order[rank];
          const at = Math.min(
            price.cells.length - 1,
            Math.floor(((rank / stride + 0.5) * price.cells.length) / travelers)
          );
          const cell = price.cells[at];
          targets.array[instance * 4] = (cell.x - size.w / 2) * unit;
          targets.array[instance * 4 + 1] = (size.h / 2 - cell.y) * unit;
          targets.array[instance * 4 + 2] = 0;
          targets.array[instance * 4 + 3] = taken[at] ? 0.5 : 1;
          taken[at] = 1;
          priceGlyphs.array[instance] = cell.glyph;
        }
        glyphMaterial.uniforms.uTargetCell.value.set(price.cellW * unit, price.cellH * unit);
        hasTargets = true;
      }
    }

    targets.needsUpdate = true;
    priceGlyphs.needsUpdate = true;
  };

  const rebuildCells = () => {
    if (!texture) return;
    const { mobile, front } = framing();
    // Caracteres chicos a proposito: a este tamaño no se leen uno por uno, se
    // leen como trama, y recien asi la cara de Franklin tiene filas suficientes.
    const cols = Math.round(clamp((front * size.w) / (mobile ? 3.1 : 4.6), 64, 260));
    const rows = Math.max(12, Math.round((cols / BILL_ASPECT) * (GLYPH_W / GLYPH_H)));
    if (cells && cells.cols === cols && cells.rows === rows) return;
    // Cuanto mas chico el caracter, mas lo diluye el mipmap del atlas: se le
    // devuelve tinta en proporcion para que la trama no se lave.
    const glyphPx = ((front * size.w) / cols) * renderer.getPixelRatio();
    boost = clamp(6.5 / glyphPx, 1, 1.8);
    glyphMaterial.uniforms.uGain.value = themeConfig.gain * boost;

    const lum = sampleLuminance(texture.image, cols, rows);
    const count = cols * rows;
    const cell = new Float32Array(count * 2);
    const cellId = new Float32Array(count * 2);
    const rand = new Float32Array(count * 4);
    const keys = new Float32Array(count);
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const i = row * cols + col;
        cell[i * 2] = ((col + 0.5) / cols - 0.5) * BILL_ASPECT;
        cell[i * 2 + 1] = 0.5 - (row + 0.5) / rows;
        // La fila se cuenta desde abajo, como el uv del billete: es lo que hace
        // que la onda toque al caracter y a su pedazo de foto en el mismo momento.
        cellId[i * 2] = col;
        cellId[i * 2 + 1] = rows - 1 - row;
        for (let r = 0; r < 4; r++) rand[i * 4 + r] = Math.random();
        keys[i] = col / cols + Math.random() * 0.12;
      }
    }
    // Emparejar por orden horizontal: lo de la izquierda del billete va a la
    // izquierda del precio y las trayectorias casi no se cruzan.
    const order = Uint32Array.from({ length: count }, (_, i) => i).sort((a, b) => keys[a] - keys[b]);

    const base = new PlaneGeometry(1, 1);
    const geometry = new InstancedBufferGeometry().copy(base);
    base.dispose();
    const targets = new InstancedBufferAttribute(new Float32Array(count * 4), 4);
    const priceGlyphs = new InstancedBufferAttribute(new Float32Array(count), 1);
    geometry.setAttribute("aCell", new InstancedBufferAttribute(cell, 2));
    geometry.setAttribute("aCellId", new InstancedBufferAttribute(cellId, 2));
    geometry.setAttribute("aLum", new InstancedBufferAttribute(lum, 1));
    geometry.setAttribute("aRand", new InstancedBufferAttribute(rand, 4));
    geometry.setAttribute("aTarget", targets);
    geometry.setAttribute("aPriceGlyph", priceGlyphs);
    geometry.instanceCount = count;

    glyphs.geometry.dispose();
    glyphs.geometry = geometry;
    glyphs.visible = true;
    grid.set(cols, rows);
    glyphMaterial.uniforms.uCell.value.set(BILL_ASPECT / cols, 1 / rows);
    cells = { cols, rows, count, order, targets, priceGlyphs };
    rebuildTargets();
  };

  const update = (progress) => {
    const { mobile, viewW, start, front } = framing();
    const pose = mobile ? START_POSE.mobile : START_POSE.desktop;
    const settle = easeInOut(span(progress, TIMELINE.settle));
    const wave = span(progress, TIMELINE.wave);
    const fly = span(progress, hasTargets ? TIMELINE.fly : TIMELINE.scatter);
    // Con el precio armado el billete queda de fondo y se mueve menos, pero no
    // se congela: quieto del todo pareceria una imagen pegada.
    const calm = 1 - 0.6 * fly;
    const visible = easeInOut(intro);

    // Se despega de la mesa a mitad de camino y vuelve a quedar cerca.
    const lift = lerp(pose.lift, REST_POSE.lift, settle) + Math.sin(Math.PI * settle) * 0.28;
    const bend = lerp(1, REST_POSE.bend, settle);
    // Lo que sube hacia la camara se agranda: se compensa para que el ancho en
    // pantalla sea el que pide el encuadre.
    const scale = ((lerp(start, front, settle) * viewW) / BILL_ASPECT) * ((CAM_DIST - lift) / CAM_DIST);

    bill.scale.setScalar(scale);
    bill.position.set(viewW * pose.shift * (1 - settle), VIEW_H * (mobile ? 0.07 : 0.05), lift);
    bill.rotation.set(
      lerp(pose.rx, REST_POSE.rx, settle) - parallax.y * 0.035 * calm,
      lerp(pose.ry, REST_POSE.ry, settle) + parallax.x * 0.05 * calm,
      lerp(pose.rz, 0, settle)
    );
    bill.updateMatrixWorld(true);

    billMaterial.uniforms.uBend.value = bend;
    billMaterial.uniforms.uWave.value = wave;
    billMaterial.uniforms.uSweep.value = lerp(-0.4, 1.4, span(progress, TIMELINE.sweep));
    billMaterial.uniforms.uOpacity.value = visible;

    glyphMaterial.uniforms.uBillMatrix.value.copy(bill.matrixWorld);
    glyphMaterial.uniforms.uBend.value = bend;
    glyphMaterial.uniforms.uWave.value = wave;
    glyphMaterial.uniforms.uFly.value = fly;
    glyphMaterial.uniforms.uOpacity.value = visible * (1 - span(progress, TIMELINE.resolve));
    glyphMaterial.uniforms.uStay.value = visible;

    // Sombra: las cuatro esquinas proyectadas sobre la mesa en la direccion de
    // la luz. Cuanto mas alto esta el billete, mas lejos cae y mas se difumina.
    let height = 0;
    for (let i = 0; i < 4; i++) {
      const x = i % 2 ? HALF_W : -HALF_W;
      const y = i < 2 ? -0.5 : 0.5;
      const corner = corners[i].set(x, y, bendZ(x, y, bend)).applyMatrix4(bill.matrixWorld);
      height += corner.z / 4;
      corner.x -= (LIGHT.x / LIGHT.z) * corner.z;
      corner.y -= (LIGHT.y / LIGHT.z) * corner.z;
      corner.z = 0;
    }
    height = Math.max(0, height);
    const blur = 0.03 + 0.17 * height;
    axisX.subVectors(corners[1], corners[0]).normalize().multiplyScalar(blur);
    axisY.subVectors(corners[2], corners[0]).normalize().multiplyScalar(blur);
    for (let i = 0; i < 4; i++) {
      const sx = i % 2 ? 1 : -1;
      const sy = i < 2 ? -1 : 1;
      shadowPositions.setXYZ(
        i,
        corners[i].x + axisX.x * sx + axisY.x * sy,
        corners[i].y + axisX.y * sx + axisY.y * sy,
        0
      );
    }
    shadowPositions.needsUpdate = true;
    shadowMaterial.uniforms.uSoft.value.set(
      (2 * blur) / (BILL_ASPECT * scale + 2 * blur),
      (2 * blur) / (scale + 2 * blur)
    );
    shadowMaterial.uniforms.uOpacity.value = (themeConfig.shadowOpacity * visible) / (1 + 1.3 * height);
    shadowMaterial.uniforms.uWave.value = wave;
  };

  const invalidate = () => {
    if (!frameId && !disposed) frameId = requestAnimationFrame(frame);
  };

  // Se dibuja solo cuando algo cambia: quieto no gasta bateria ni se mueve solo.
  function frame(now) {
    frameId = 0;
    const dt = Math.min(0.05, (now - lastTime) / 1000 || 0.016);
    lastTime = now;

    current += (target - current) * (1 - Math.exp(-dt * 10));
    if (Math.abs(target - current) < 0.0004) current = target;
    const follow = 1 - Math.exp(-dt * 5);
    parallax.x += (pointer.x - parallax.x) * follow;
    parallax.y += (pointer.y - parallax.y) * follow;
    if (texture && intro < 1) intro = Math.min(1, intro + dt / 0.7);

    update(current);
    renderer.render(scene, camera);
    onFrame?.(current);

    const moving =
      current !== target ||
      (texture && intro < 1) ||
      Math.abs(pointer.x - parallax.x) + Math.abs(pointer.y - parallax.y) > 0.002;
    if (moving) invalidate();
  }

  const resize = (width, height) => {
    size.w = Math.max(1, width);
    size.h = Math.max(1, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(size.w, size.h, false);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    rebuildCells();
    invalidate();
  };
  resize(size.w, size.h);

  // La textura grande solo si la pantalla la aprovecha: pesa casi el triple.
  const pixelsAcross = size.w * Math.min(window.devicePixelRatio || 1, 2) * framing().front;
  const wantsLarge = pixelsAcross > 2200 && renderer.capabilities.maxTextureSize >= 4096;
  new TextureLoader().load(
    wantsLarge ? TEXTURES.large : TEXTURES.regular,
    (loaded) => {
      if (disposed) {
        loaded.dispose();
        return;
      }
      loaded.colorSpace = SRGBColorSpace;
      loaded.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      texture = loaded;
      billMaterial.uniforms.uMap.value = texture;
      rebuildCells();
      invalidate();
    },
    undefined,
    // Sin textura no hay pelicula: que quien la monto muestre otra portada.
    () => {
      if (!disposed) onError?.();
    }
  );

  return {
    setProgress(progress) {
      const next = clamp01(progress);
      // El resto de la pagina tambien scrollea: con la pelicula ya terminada no
      // hay nada nuevo que dibujar.
      if (next === target) return;
      target = next;
      invalidate();
    },
    setTheme(name) {
      themeConfig = THEMES[name] ?? THEMES.light;
      ink.set(themeConfig.ink);
      shadowColor.set(themeConfig.shadow);
      glyphMaterial.uniforms.uInvert.value = themeConfig.invert;
      glyphMaterial.uniforms.uGain.value = themeConfig.gain * boost;
      invalidate();
    },
    // layout: el texto del precio y la caja que ocupa en el DOM, en px del canvas.
    setPrice(layout) {
      priceLayout = layout;
      rebuildTargets();
      invalidate();
    },
    setPointer(x, y) {
      pointer.x = x;
      pointer.y = y;
      invalidate();
    },
    resize,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      shadowGeometry.dispose();
      shadowMaterial.dispose();
      billMesh.geometry.dispose();
      billMaterial.dispose();
      glyphs.geometry.dispose();
      glyphMaterial.dispose();
      atlas.dispose();
      texture?.dispose();
      renderer.dispose();
      // El canvas es propio de esta instancia: en StrictMode el efecto monta dos
      // veces, y reusar uno con el contexto perdido dejaria la portada en blanco.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
};
