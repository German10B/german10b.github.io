/* ==========================================================================
   COLOR BENDS — bandas de color vibrante fluyendo con animación suave.
   Pensado como fondo de la página de ASIR.
   Port a JS vanilla del componente de ReactBits (reactbits.dev). El
   original usa Three.js solo como cascarón (cámara ortográfica + plano
   + uniforms): aquí ese cascarón se reemplaza por WebGL2 crudo con el
   MISMO shader, de modo que la web sigue sin una sola dependencia.

   Uso:
     window.colorBends(canvas, opciones) → { dispose() }

   El canvas debe ocupar el área a decorar (fijo a pantalla completa con
   la clase .bgfx). El cursor curva el flujo con un ligero paralaje.

   opciones (todas opcionales):
     colors []           array de colores (máx. 8); vacío = modo
                         arcoíris RGB por canal
     speed 0.2           velocidad del flujo
     rotation 90         orientación en grados
     autoRotate 0        grados por segundo de giro continuo
     scale 1             zoom del campo
     frequency 1         frecuencia de las ondulaciones
     warpStrength 1      fuerza de la torsión (0-1, >1 amplifica)
     mouseInfluence 1    cuánto curva el cursor el flujo
     parallax 0.5        desplazamiento con el cursor
     noise 0.15          grano
     iterations 1        nº de pasadas de deformación (1-5)
     intensity 1.5      brillo de las bandas
     bandWidth 6         ancho de cada banda
     transparent true    deja ver el fondo de la página debajo

   Nota: el original no gestiona prefers-reduced-motion; aquí se añade
   (regla de la web): con "reducir movimiento" activo el flujo se
   congela en un fotograma fijo. Se pausa si la pestaña pierde
   visibilidad. Requiere WebGL2 (acepta el shader ES 1.00 del original
   sin cambios); si no está disponible no hace nada.
   ========================================================================== */
(function () {
  'use strict';

  const MAX_COLORS = 8;

  /* ---- Shader del original, tal cual (ES 1.00: WebGL2 lo acepta).
     Nota: el preámbulo "precision highp float;" es lo que Three.js le
     inyectaba automáticamente al original; sin él, el fragment shader
     no compila en GLSL (la precisión no tiene valor por defecto). ---- */

  const frag = `
precision highp float;
#define MAX_COLORS ${MAX_COLORS}
uniform vec2 uCanvas;
uniform float uTime;
uniform float uSpeed;
uniform vec2 uRot;
uniform int uColorCount;
uniform vec3 uColors[MAX_COLORS];
uniform int uTransparent;
uniform float uScale;
uniform float uFrequency;
uniform float uWarpStrength;
uniform vec2 uPointer; // in NDC [-1,1]
uniform float uMouseInfluence;
uniform float uParallax;
uniform float uNoise;
uniform int uIterations;
uniform float uIntensity;
uniform float uBandWidth;
varying vec2 vUv;

void main() {
  float t = uTime * uSpeed;
  vec2 p = vUv * 2.0 - 1.0;
  p += uPointer * uParallax * 0.1;
  vec2 rp = vec2(p.x * uRot.x - p.y * uRot.y, p.x * uRot.y + p.y * uRot.x);
  vec2 q = vec2(rp.x * (uCanvas.x / uCanvas.y), rp.y);
  q /= max(uScale, 0.0001);
  q /= 0.5 + 0.2 * dot(q, q);
  q += 0.2 * cos(t) - 7.56;
  vec2 shift = vec2(0.2 * cos(t) - 7.56);
  vec2 toward = (uPointer - rp);
  q += toward * uMouseInfluence * 0.2;

    for (int j = 0; j < 5; j++) {
      if (j >= uIterations - 1) break;
      vec2 rr = sin(1.5 * (q.yx * uFrequency) + 2.0 * cos(q * uFrequency));
      q += (rr - q) * 0.15;
      shift *= 0.85;
    }

    vec3 col = vec3(0.0);
    float a = 1.0;

    if (uColorCount > 0) {
      vec2 s = q;
      vec3 sumCol = vec3(0.0);
      float cover = 0.0;
      for (int i = 0; i < MAX_COLORS; ++i) {
            if (i >= uColorCount) break;
            s -= 0.01;
            vec2 r = sin(1.5 * (s.yx * uFrequency) + 2.0 * cos(s * uFrequency));
            float m0 = length(r + sin(5.0 * r.y * uFrequency - 3.0 * t + float(i)) / 4.0);
            float kBelow = clamp(uWarpStrength, 0.0, 1.0);
            float kMix = pow(kBelow, 0.3); // strong response across 0..1
            float gain = 1.0 + max(uWarpStrength - 1.0, 0.0); // allow >1 to amplify displacement
            vec2 disp = (r - s) * kBelow;
            vec2 warped = s + disp * gain;
            float spare = 1.0 - kBelow * gain;
            if (spare != 0.0) warped -= shift * spare;
            float m1 = length(warped + sin(5.0 * warped.y * uFrequency - 3.0 * t + float(i)) / 4.0);
            float m = mix(m0, m1, kMix);
            float w = 1.0 - exp(-uBandWidth / exp(uBandWidth * m));
            sumCol += uColors[i] * w;
            cover = max(cover, w);
      }
      col = clamp(sumCol, 0.0, 1.0);
      a = uTransparent > 0 ? cover : 1.0;
    } else {
        vec2 s = q;
        for (int k = 0; k < 3; ++k) {
            s -= 0.01;
            vec2 r = sin(1.5 * (s.yx * uFrequency) + 2.0 * cos(s * uFrequency));
            float m0 = length(r + sin(5.0 * r.y * uFrequency - 3.0 * t + float(k)) / 4.0);
            float kBelow = clamp(uWarpStrength, 0.0, 1.0);
            float kMix = pow(kBelow, 0.3);
            float gain = 1.0 + max(uWarpStrength - 1.0, 0.0);
            vec2 disp = (r - s) * kBelow;
            vec2 warped = s + disp * gain;
            float spare = 1.0 - kBelow * gain;
            if (spare != 0.0) warped -= shift * spare;
            float m1 = length(warped + sin(5.0 * warped.y * uFrequency - 3.0 * t + float(k)) / 4.0);
            float m = mix(m0, m1, kMix);
            col[k] = 1.0 - exp(-uBandWidth / exp(uBandWidth * m));
        }
        a = uTransparent > 0 ? max(max(col.r, col.g), col.b) : 1.0;
    }

    col *= uIntensity;

    if (uNoise > 0.0001) {
      float n = fract(sin(dot(gl_FragCoord.xy + vec2(uTime), vec2(12.9898, 78.233))) * 43758.5453123);
      col += (n - 0.5) * uNoise;
      col = clamp(col, 0.0, 1.0);
    }

    vec3 rgb = (uTransparent > 0) ? col * a : col;
    gl_FragColor = vec4(rgb, a);
}
`;

  /* El vertex del original usa los atributos que Three.js declara en
     automático (position, uv); aquí se declaran a mano igual. */
  const vert = `
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position, 1.0);
}
`;

  /* ---- utilidades ---- */

  const toRgb = hex => {
    const h = String(hex).replace('#', '').trim();
    const v =
      h.length === 3
        ? [parseInt(h[0] + h[0], 16), parseInt(h[1] + h[1], 16), parseInt(h[2] + h[2], 16)]
        : [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    return [v[0] / 255, v[1] / 255, v[2] / 255];
  };

  const compile = (gl, type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      gl.deleteShader(shader);
      return null;
    }
    return shader;
  };

  const buildSettings = options => {
    const o = options || {};
    return {
      speed: o.speed ?? 0.2,
      scale: o.scale ?? 1,
      frequency: o.frequency ?? 1,
      warpStrength: o.warpStrength ?? 1,
      mouseInfluence: o.mouseInfluence ?? 1,
      parallax: o.parallax ?? 0.5,
      noise: o.noise ?? 0.15,
      iterations: o.iterations ?? 1,
      intensity: o.intensity ?? 1.5,
      bandWidth: o.bandWidth ?? 6,
      transparent: o.transparent !== undefined ? !!o.transparent : true,
      rotation: o.rotation ?? 90,
      autoRotate: o.autoRotate ?? 0,
      colors: Array.isArray(o.colors) ? o.colors.filter(Boolean).slice(0, MAX_COLORS) : []
    };
  };

  /* ---- motor: quad a pantalla completa + uniforms (lo que en el
     original hacía Three.js) ---- */
  const runEngine = canvas => {
    const settings = buildSettings(canvas.__bendsOptions);
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      powerPreference: 'high-performance'
    });
    const noop = () => {};
    if (!gl) return noop;

    const program = gl.createProgram();
    const vertex = compile(gl, gl.VERTEX_SHADER, vert);
    const fragment = compile(gl, gl.FRAGMENT_SHADER, frag);
    if (!vertex || !fragment) {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
      return noop;
    }
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return noop;
    }
    const u = {};
    [
      'uCanvas', 'uTime', 'uSpeed', 'uRot', 'uColorCount', 'uColors',
      'uTransparent', 'uScale', 'uFrequency', 'uWarpStrength', 'uPointer',
      'uMouseInfluence', 'uParallax', 'uNoise', 'uIterations', 'uIntensity',
      'uBandWidth'
    ].forEach(name => {
      u[name] = gl.getUniformLocation(program, name);
    });

    /* Quad: 4 vértices en TRIANGLE_STRIP con posición (vec3) + uv (vec2) */
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([
        -1, -1, 0, 0, 0,
        1, -1, 0, 1, 0,
        -1, 1, 0, 0, 1,
        1, 1, 0, 1, 1
      ]),
      gl.STATIC_DRAW
    );
    const position = gl.getAttribLocation(program, 'position');
    const uv = gl.getAttribLocation(program, 'uv');

    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const colors = new Float32Array(MAX_COLORS * 3);
    settings.colors.forEach((hex, i) => colors.set(toRgb(hex), i * 3));
    const pointer = { tx: 0, ty: 0, x: 0, y: 0 };
    let elapsed = 0;
    let raf = 0;
    let last = 0;
    let visible = true;

    const draw = () => {
      const rad = (((settings.rotation % 360) + settings.autoRotate * elapsed) * Math.PI) / 180;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, settings.transparent ? 0 : 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(program);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(uv);
      gl.vertexAttribPointer(uv, 2, gl.FLOAT, false, 20, 12);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform2f(u.uCanvas, Math.max(1, canvas.clientWidth), Math.max(1, canvas.clientHeight));
      gl.uniform1f(u.uTime, elapsed);
      gl.uniform1f(u.uSpeed, settings.speed);
      gl.uniform2f(u.uRot, Math.cos(rad), Math.sin(rad));
      gl.uniform1i(u.uColorCount, settings.colors.length);
      gl.uniform3fv(u.uColors, colors);
      gl.uniform1i(u.uTransparent, settings.transparent ? 1 : 0);
      gl.uniform1f(u.uScale, settings.scale);
      gl.uniform1f(u.uFrequency, settings.frequency);
      gl.uniform1f(u.uWarpStrength, settings.warpStrength);
      gl.uniform2f(u.uPointer, pointer.x, pointer.y);
      gl.uniform1f(u.uMouseInfluence, settings.mouseInfluence);
      gl.uniform1f(u.uParallax, settings.parallax);
      gl.uniform1f(u.uNoise, settings.noise);
      gl.uniform1i(u.uIterations, settings.iterations);
      gl.uniform1f(u.uIntensity, settings.intensity);
      gl.uniform1f(u.uBandWidth, settings.bandWidth);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const width = Math.max(1, Math.round(Math.max(1, canvas.clientWidth) * ratio));
      const height = Math.max(1, Math.round(Math.max(1, canvas.clientHeight) * ratio));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      draw();
    };

    const frame = now => {
      raf = 0;
      if (!visible || document.hidden) return;
      /* dt=0 en el primer fotograma tras una pausa: el original salta
         un delta al reanudar para evitar un salto de tiempo. */
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (!reduce) elapsed += dt;
      /* el cursor persigue suavemente el puntero (lerp del original) */
      const amt = Math.min(1, dt * 8);
      pointer.x += (pointer.tx - pointer.x) * amt;
      pointer.y += (pointer.ty - pointer.y) * amt;
      draw();
      const moving = !reduce && (settings.speed > 0 || settings.autoRotate !== 0 || amt < 1);
      if (moving) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (!raf && visible && !document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    const onPointerMove = event => {
      const rect = canvas.getBoundingClientRect();
      pointer.tx = ((event.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      pointer.ty = -(((event.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1);
      wake();
    };

    const onVisibility = () => wake();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    const resizeObserver = new ResizeObserver(() => {
      resize();
      wake();
    });
    resizeObserver.observe(canvas);

    const intersection = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      wake();
    });
    intersection.observe(canvas);

    resize();
    wake();

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibility);
      resizeObserver.disconnect();
      intersection.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    };
  };

  /* ---- API pública ---- */
  const colorBends = (canvas, options) => {
    canvas.__bendsOptions = options || {};
    const dispose = runEngine(canvas);
    return { dispose };
  };

  window.colorBends = colorBends;
})();
