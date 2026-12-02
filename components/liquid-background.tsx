"use client"

import { useEffect, useRef } from "react"

import { FIGHTERS, type Fighter } from "@/lib/fighters"
import { onSpeakerChange } from "@/lib/stage"

/**
 * Fondo de metal líquido (WebGL) que cambia de color y de dirección según la
 * IA que tiene la palabra. Sin interacción con el ratón.
 *
 * Para respetar el neumorfismo, la paleta sale de las variables --neu-* (el
 * mismo "material" que la interfaz), teñida con el color de quien habla.
 *
 * La tarjeta principal ([data-liquid-card]) es parte del efecto: un cristal
 * grueso que refracta el metal de detrás, con sus cantos y sombras neumórficas.
 */

/** Hacia dónde fluye el metal: desde quien habla hacia el resto. */
const FLOW: Record<Fighter, number> = {
  openai: 0, // está a la izquierda: fluye hacia la derecha
  mistral: 180, // está a la derecha: fluye hacia la izquierda
  deepseek: -90, // está arriba, en el centro: cae hacia abajo
}
const IDLE_FLOW = 35 // nadie habla: deriva lenta en diagonal
const SPEED = { speaking: 0.09, idle: 0.04 }
/** Cuánto se tiñe el metal del color de quien habla (0-1). */
const TINT = 0.32
/** Cuánto se funde el metal con el fondo neumórfico (0-1): el chat es el protagonista. */
const SOFTEN = 0.42
/** Resolución interna (suficiente para que el borde de la tarjeta sea nítido) y FPS máximos. */
const RENDER_SCALE = 0.75
const MAX_FPS = 40

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`

const FRAGMENT = `
precision highp float;

uniform vec2 uRes;
uniform vec2 uOffset;   // desplazamiento acumulado del flujo
uniform vec2 uDir;      // dirección del flujo
uniform float uTime;
uniform vec3 uC0;       // paleta, de oscuro a claro
uniform vec3 uC1;
uniform vec3 uC2;
uniform vec3 uC3;
uniform vec3 uBg;       // --neu-bg
uniform vec3 uLight;    // --neu-light
uniform vec3 uDark;     // --neu-dark
uniform vec4 uCard;     // tarjeta: centro (x, y) y medio tamaño (w, h), en píxeles del canvas
uniform float uRadius;  // radio de sus esquinas, en píxeles del canvas
uniform float uPx;      // píxeles del canvas por píxel CSS
uniform float uSoften;  // fundido con el fondo (suaviza el contraste)

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 m = mat2(1.6, 1.2, -1.2, 1.6);
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = m * p;
    a *= 0.5;
  }
  return v;
}

// Superficie del metal: ruido deformado por sí mismo que avanza con el flujo.
float height(vec2 p) {
  float t = uTime * 0.03;
  vec2 q = vec2(
    fbm(p - uOffset + vec2(0.0, t)),
    fbm(p - uOffset * 0.8 + vec2(5.2, 1.3) - vec2(t, 0.0))
  );
  return fbm(p + 1.7 * q - uOffset * 0.5);
}

vec3 ramp(float k) {
  if (k < 0.33) return mix(uC0, uC1, k / 0.33);
  if (k < 0.66) return mix(uC1, uC2, (k - 0.33) / 0.33);
  return mix(uC2, uC3, (k - 0.66) / 0.34);
}

// Distancia con signo a un rectángulo redondeado (negativa dentro).
float roundedBox(vec2 p, vec2 halfSize, float r) {
  vec2 q = abs(p) - halfSize + r;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
}

float cardDist(vec2 p) {
  return roundedBox(p, uCard.zw, uRadius) / uPx; // en píxeles CSS
}

vec2 toUv(vec2 frag) {
  return (frag - 0.5 * uRes) / min(uRes.x, uRes.y);
}

// El metal líquido en un punto. "detailed" añade normales, reflejos y brillos.
vec3 metalAt(vec2 uv, bool detailed) {
  // Estira el metal a lo largo del flujo, como un líquido que corre.
  vec2 side = vec2(-uDir.y, uDir.x);
  vec2 p = (uDir * dot(uv, uDir) * 0.55 + side * dot(uv, side)) * 1.15;
  float h = height(p);
  if (!detailed) return mix(ramp(clamp(0.5 + (h - 0.45) * 0.9, 0.0, 1.0)), uBg, uSoften);

  float e = 0.006;
  float hx = height(p + vec2(e, 0.0)) - h;
  float hy = height(p + vec2(0.0, e)) - h;
  vec3 n = normalize(vec3(-hx / e * 0.35, -hy / e * 0.35, 1.0));

  // Reflejo de un "estudio": bandas de luz alargadas en la dirección del flujo.
  vec3 r = reflect(vec3(0.0, 0.0, -1.0), n);
  float bands = 0.5 + 0.5 * sin(dot(r.xy, side) * 3.5 + h * 4.5);
  vec3 col = ramp(clamp(0.2 + bands * 0.55 + (h - 0.35) * 0.6, 0.0, 1.0));

  // Brillos calientes en las crestas.
  float spec = pow(max(dot(n, normalize(vec3(-0.35, 0.45, 0.82))), 0.0), 28.0);
  col += spec * 0.1;
  // Contraste bajo: el metal se funde con el fondo para no competir con el chat.
  return mix(col, uBg, uSoften);
}

// Metal fuera de la tarjeta, con las sombras neumórficas que ella proyecta
// (las mismas que neu-raised: 10px de desplazamiento, 22px de blur; la luz
// viene de arriba a la izquierda).
vec3 outsideAt(vec2 frag, vec2 local, float d, bool detailed) {
  vec3 col = metalAt(toUv(frag), detailed);
  col = mix(col, uBg, (1.0 - smoothstep(0.0, 110.0, d)) * 0.55);
  float shDark = 1.0 - smoothstep(-8.0, 24.0, cardDist(local - vec2(10.0, -10.0) * uPx));
  float shLight = 1.0 - smoothstep(-8.0, 24.0, cardDist(local - vec2(-10.0, 10.0) * uPx));
  col = mix(col, uDark, shDark * 0.85);
  return mix(col, uLight, shLight * 0.7 * (1.0 - shDark));
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  bool hasCard = uCard.z > 0.0;
  vec2 local = frag - uCard.xy;
  float d = hasCard ? cardDist(local) : 1e5;

  if (!hasCard) {
    gl_FragColor = vec4(metalAt(toUv(frag), true), 1.0);
    return;
  }
  if (d > 0.0) {
    gl_FragColor = vec4(outsideAt(frag, local, d, true), 1.0);
    return;
  }

  // ---- La tarjeta: un cristal grueso con los cantos redondeados ----
  vec2 grad = vec2(
    cardDist(local + vec2(uPx, 0.0)) - cardDist(local - vec2(uPx, 0.0)),
    cardDist(local + vec2(0.0, uPx)) - cardDist(local - vec2(0.0, uPx))
  );
  vec2 outward = normalize(grad + 1e-5);

  // Perfil del canto: plano en el centro, cada vez más curvo hacia el borde.
  float t = clamp(-d / 42.0, 0.0, 1.0);
  float slope = (1.0 - t) * (1.0 - t);

  // Refracción: el centro amplía un poco lo de detrás (lente) y el canto lo
  // curva con fuerza, como un cristal grueso.
  vec2 lens = local * 0.86;
  vec2 bend = -outward * slope * 80.0 * uPx;
  vec2 base = uCard.xy + lens + bend;

  vec3 col = metalAt(toUv(base), true);
  if (slope > 0.0) {
    // En el canto, aberración cromática: el rojo y el azul se doblan algo
    // distinto. Crece de forma continua hacia el borde (sin cortes) y se
    // calcula con el mismo detalle en los tres canales (sin tintes falsos).
    vec2 ca = outward * slope * 5.0 * uPx;
    col.r = metalAt(toUv(base - ca), true).r;
    col.b = metalAt(toUv(base + ca), true).b;
  }

  // Cristal esmerilado, teñido del material neumórfico para que se lea el texto.
  col = mix(col, uBg, 0.45);

  // Canto neumórfico: brilla donde mira a la luz y se oscurece en el opuesto.
  float facing = dot(outward, normalize(vec2(-1.0, 1.0)));
  float rim = pow(slope, 1.3);
  col = mix(col, facing > 0.0 ? uLight : uDark, rim * abs(facing) * 0.55);

  // Filo de luz muy fino a lo largo del borde.
  float edge = 1.0 - smoothstep(0.0, 2.5, -d);
  col = mix(col, uLight, edge * (0.25 + 0.3 * max(facing, 0.0)));

  // Borde suavizado contra el exterior.
  if (d > -1.0) {
    col = mix(outsideAt(frag, local, 0.0, false), col, smoothstep(0.0, -1.0, d));
  }

  gl_FragColor = vec4(col, 1.0);
}
`

type RGB = [number, number, number]

function hexToRgb(hex: string): RGB {
  const h = hex.trim().replace("#", "")
  const full = h.length === 3 ? [...h].map((c) => c + c).join("") : h
  const n = parseInt(full, 16)
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

const mixRgb = (a: RGB, b: RGB, t: number): RGB => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
]

type Theme = { bg: RGB; light: RGB; dark: RGB }

function readTheme(): Theme {
  const css = getComputedStyle(document.documentElement)
  const read = (name: string, fallback: string) =>
    hexToRgb(css.getPropertyValue(name) || fallback)
  return {
    bg: read("--neu-bg", "#e6e9ef"),
    light: read("--neu-light", "#ffffff"),
    dark: read("--neu-dark", "#b8bec9"),
  }
}

/** Paleta de oscuro a claro: el material neumórfico teñido del color de quien habla. */
function palette(theme: Theme, speaker: Fighter | null): RGB[] {
  const accent = speaker ? hexToRgb(FIGHTERS[speaker].color) : theme.dark
  const tint = speaker ? TINT : 0
  return [
    mixRgb(mixRgb(theme.dark, [0, 0, 0], 0.15), accent, tint),
    mixRgb(theme.dark, accent, tint * 0.8),
    mixRgb(theme.bg, accent, tint * 0.35),
    theme.light,
  ]
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "Error de shader")
  }
  return shader
}

export function LiquidBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext("webgl", { antialias: false, alpha: false })
    if (!canvas || !gl) return // sin WebGL: queda el fondo liso de siempre

    /**
     * Prepara shaders, búfer y uniforms. Se repite si el navegador pierde el
     * contexto WebGL y luego lo recupera. El contexto no se destruye nunca a
     * mano: en desarrollo React monta el componente dos veces sobre el mismo
     * canvas, y un contexto destruido haría fallar el segundo montaje.
     */
    function setupGpu(gl: WebGLRenderingContext) {
      if (gl.isContextLost()) return null
      const program = gl.createProgram()!
      const shaders = [
        compile(gl, gl.VERTEX_SHADER, VERTEX),
        compile(gl, gl.FRAGMENT_SHADER, FRAGMENT),
      ]
      for (const shader of shaders) gl.attachShader(program, shader)
      gl.linkProgram(program)
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? "Error de programa")
      }
      gl.useProgram(program)

      // Un triángulo que cubre toda la pantalla.
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      )
      const aPos = gl.getAttribLocation(program, "aPos")
      gl.enableVertexAttribArray(aPos)
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)

      const u = (name: string) => gl.getUniformLocation(program, name)
      const dispose = () => {
        for (const shader of shaders) gl.deleteShader(shader)
        gl.deleteBuffer(buffer)
        gl.deleteProgram(program)
      }
      return {
        uRes: u("uRes"),
        uOffset: u("uOffset"),
        uDir: u("uDir"),
        uTime: u("uTime"),
        uColors: [u("uC0"), u("uC1"), u("uC2"), u("uC3")],
        uBg: u("uBg"),
        uLight: u("uLight"),
        uDark: u("uDark"),
        uCard: u("uCard"),
        uRadius: u("uRadius"),
        uPx: u("uPx"),
        uSoften: u("uSoften"),
        dispose,
      }
    }

    let gpu: ReturnType<typeof setupGpu> = null
    const initGpu = () => {
      try {
        gpu = setupGpu(gl)
      } catch (err) {
        gpu = null
        console.error("Fondo animado desactivado:", err)
      }
    }
    initGpu()

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)")

    // Estado actual (se mueve suavemente hacia el objetivo).
    let theme = readTheme()
    let speaker: Fighter | null = null
    let colors = palette(theme, null)
    let target = colors
    let angle = IDLE_FLOW
    let targetAngle = IDLE_FLOW
    let speed = SPEED.idle
    const offset = [0, 0]

    const retarget = () => {
      target = palette(theme, speaker)
      targetAngle = speaker ? FLOW[speaker] : IDLE_FLOW
    }

    // La tarjeta ([data-liquid-card]) la dibuja el shader: se mide su posición
    // y su radio en píxeles del canvas (con el eje Y hacia arriba, como en GL).
    let card: { x: number; y: number; w: number; h: number; r: number } | null =
      null
    let pxPerCss = 1
    const cardEl = document.querySelector<HTMLElement>("[data-liquid-card]")
    const measureCard = () => {
      const view = canvas.getBoundingClientRect()
      pxPerCss = canvas.width / Math.max(1, view.width)
      if (!cardEl) return
      const box = cardEl.getBoundingClientRect()
      const radius = parseFloat(getComputedStyle(cardEl).borderTopLeftRadius)
      card = {
        x: (box.left - view.left + box.width / 2) * pxPerCss,
        y: canvas.height - (box.top - view.top + box.height / 2) * pxPerCss,
        w: (box.width / 2) * pxPerCss,
        h: (box.height / 2) * pxPerCss,
        r: Math.min(radius || 0, box.width / 2, box.height / 2) * pxPerCss,
      }
    }

    const resize = () => {
      const scale = Math.min(window.devicePixelRatio, 1.5) * RENDER_SCALE
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * scale))
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * scale))
      gl.viewport(0, 0, canvas.width, canvas.height)
      measureCard()
      if (reduceMotion.matches) draw(0)
    }
    const sizeObserver = new ResizeObserver(resize)
    sizeObserver.observe(canvas)
    if (cardEl) sizeObserver.observe(cardEl)

    // Mientras el shader dibuja la tarjeta, la versión CSS se oculta
    // (ver globals.css). Sin WebGL, queda la tarjeta CSS de siempre.
    const root = document.documentElement
    const setLiquidCard = (on: boolean) => {
      if (on) root.dataset.liquid = "on"
      else delete root.dataset.liquid
    }

    let time = 0
    function draw(dt: number) {
      // Transición suave de color, dirección y velocidad (~1,5 s).
      const ease = reduceMotion.matches ? 1 : 1 - Math.exp(-dt * 2)
      colors = colors.map((c, i) => mixRgb(c, target[i], ease))
      const delta = ((targetAngle - angle + 540) % 360) - 180 // por el camino corto
      angle += delta * ease
      speed += ((speaker ? SPEED.speaking : SPEED.idle) - speed) * ease

      const rad = (angle * Math.PI) / 180
      const dir = [Math.cos(rad), Math.sin(rad)]
      // El desplazamiento se acumula: cambiar de dirección no hace saltar el dibujo.
      offset[0] += dir[0] * speed * dt
      offset[1] += dir[1] * speed * dt
      time += dt

      if (!gpu || !gl || gl.isContextLost()) return
      gl.uniform2f(gpu.uRes, canvas!.width, canvas!.height)
      gl.uniform2f(gpu.uOffset, offset[0], offset[1])
      gl.uniform2f(gpu.uDir, dir[0], dir[1])
      gl.uniform1f(gpu.uTime, time)
      colors.forEach((c, i) => gl.uniform3f(gpu!.uColors[i], c[0], c[1], c[2]))
      gl.uniform3f(gpu.uBg, theme.bg[0], theme.bg[1], theme.bg[2])
      gl.uniform3f(gpu.uLight, ...theme.light)
      gl.uniform3f(gpu.uDark, ...theme.dark)
      if (card) gl.uniform4f(gpu.uCard, card.x, card.y, card.w, card.h)
      else gl.uniform4f(gpu.uCard, 0, 0, 0, 0)
      gl.uniform1f(gpu.uRadius, card?.r ?? 0)
      gl.uniform1f(gpu.uPx, pxPerCss)
      gl.uniform1f(gpu.uSoften, SOFTEN)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // Ya hay tarjeta dibujada por el shader: se oculta la de CSS.
      if (card && !root.dataset.liquid) setLiquidCard(true)
    }

    let frame = 0
    let last = performance.now()
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      const dt = (now - last) / 1000
      if (dt < 1 / MAX_FPS) return
      last = now
      draw(Math.min(dt, 0.1))
    }

    const start = () => {
      cancelAnimationFrame(frame)
      if (reduceMotion.matches) draw(0)
      else frame = requestAnimationFrame(loop)
    }

    const unsubscribe = onSpeakerChange((next) => {
      speaker = next
      retarget()
      if (reduceMotion.matches) draw(0)
    })

    // Cambio de tema claro/oscuro (next-themes cambia la clase de <html>).
    const themeObserver = new MutationObserver(() => {
      theme = readTheme()
      retarget()
      if (reduceMotion.matches) draw(0)
    })
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "style"],
    })

    // Si el navegador pierde el contexto (p. ej. al reiniciarse la GPU), se
    // pide recuperarlo y, al volver, se rehace todo.
    const onContextLost = (event: Event) => {
      event.preventDefault()
      cancelAnimationFrame(frame)
      gpu = null
      setLiquidCard(false)
    }
    const onContextRestored = () => {
      initGpu()
      resize()
      start()
    }

    canvas.addEventListener("webglcontextlost", onContextLost)
    canvas.addEventListener("webglcontextrestored", onContextRestored)
    reduceMotion.addEventListener("change", start)
    resize()
    start()

    return () => {
      cancelAnimationFrame(frame)
      unsubscribe()
      themeObserver.disconnect()
      canvas.removeEventListener("webglcontextlost", onContextLost)
      canvas.removeEventListener("webglcontextrestored", onContextRestored)
      sizeObserver.disconnect()
      reduceMotion.removeEventListener("change", start)
      setLiquidCard(false)
      // Se liberan los recursos propios, pero no el contexto (ver setupGpu).
      if (!gl.isContextLost()) gpu?.dispose()
      gpu = null
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  )
}
