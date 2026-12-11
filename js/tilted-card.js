/* ==========================================================================
   TILTED CARD — inclinación 3D con física de muelle: la tarjeta se
   inclina siguiendo el cursor (rotación X/Y suavizada con un muelle
   críticamente amortiguado), crece al levantarse, brilla con un glare
   que sigue el ángulo y suelta un pequeño hundimiento al pulsar.
   Pensado para las tarjetas de trabajos de ASIR.
   Port a JS vanilla del componente de ReactBits (reactbits.dev),
   ADAPTADO para engancharse a tarjetas existentes: el motor envuelve
   el elemento en un contenedor con perspective y aplica la rotación
   sobre él mismo. Sin React, sin dependencias.

   Uso:
     window.tiltCard(elemento, opciones) → { dispose() }

   El elemento (aquí: cada <article class="work work--tilt"> de ASIR)
   no cambia por dentro: el motor solo lo envuelve (contenedor .tilt
   con perspective) y le añade tres capas decorativas (glare, filo,
   borde interior) que se pintan encima sin tocar el contenido.

   opciones (todas opcionales):
     rotateAmplitude 12   grados máximos de inclinación (0-60)
     scaleOnHover 1.05   escala al levantarse
     smoothness 0.6      respuesta del muelle (0-1)
     glare 0.5           intensidad del brillo (0-1)
     glareColor '#ffffff'
     parallax 1          cuánto se desplaza el --tc-px/--tc-py
     axis 'both' | 'horizontal' | 'vertical'
     reverse false       invierte la inclinación
     trackWindow false   inclinarse siguiendo el cursor en toda la ventana
     floating false      balanceo flotante cuando nadie interactúa
     gyroscope true      en móvil, inclinarse con el giroscopio
     intro true          entrada: la tarjeta se asienta al verse (escala
                         y opacidad desde un pequeño vuelco)
     introDelay 0        segundos de espera antes de la entrada

   Respeta prefers-reduced-motion (amplitud al 30 %, sin entrada).
   Se pausa si la tarjeta sale de pantalla. Sin Canvas ni WebGL: es
   pura transformación CSS dirigida por requestAnimationFrame.
   ========================================================================== */
(function () {
  'use strict';

  const FLIP_THRESHOLD = 6;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  const parseColor = value => {
    const text = String(value || '').trim();
    const hex = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
    if (hex) {
      const full = hex[1].length === 3 ? hex[1].replace(/./g, digit => digit + digit) : hex[1];
      return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16));
    }
    const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d]+)/i.exec(text);
    if (rgb) return [rgb[1], rgb[2], rgb[3]].map(channel => clamp(Math.round(parseFloat(channel)), 0, 255));
    return null;
  };

  const smoother = t => {
    const x = clamp(t, 0, 1);
    return x * x * x * (x * (x * 6 - 15) + 10);
  };

  /* Muelle de segundo orden integrado por sub-pasos: cada propiedad
     (rx, ry, lift, press...) persigue su objetivo sin oscilar. */
  const step = (state, key, target, omega, zeta, dt) => {
    const velocity = `v${key}`;
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    for (let index = 0; index < steps; index++) {
      state[velocity] += (omega * omega * (target - state[key]) - 2 * zeta * omega * state[velocity]) * h;
      state[key] += state[velocity] * h;
    }
    const settled = Math.abs(target - state[key]) < 0.001 && Math.abs(state[velocity]) < 0.01;
    if (settled) {
      state[key] = target;
      state[velocity] = 0;
    }
    return !settled;
  };

  const buildSettings = options => {
    const o = options || {};
    return {
      amplitude: clamp(o.rotateAmplitude ?? 12, 0, 60),
      scale: Math.max(0.5, o.scaleOnHover ?? 1.05),
      smoothness: clamp(o.smoothness ?? 0.6, 0, 1),
      glare: clamp(o.glare ?? 0.5, 0, 1),
      glareColor: o.glareColor ?? '#ffffff',
      parallax: Math.max(0, o.parallax ?? 1),
      axis: o.axis ?? 'both',
      reverse: !!o.reverse,
      trackWindow: !!o.trackWindow,
      floating: !!o.floating,
      gyroscope: o.gyroscope !== undefined ? !!o.gyroscope : true,
      intro: o.intro !== undefined ? !!o.intro : true,
      introDelay: Math.max(0, o.introDelay ?? 0),
      /* Esta adaptación no voltea tarjetas (no hay "back") ni muestra
         tooltip: solo inclinación + brillo. interactive activa el
         pequeño hundimiento al pulsar. */
      interactive: o.interactive !== undefined ? !!o.interactive : true
    };
  };

  /* ---- motor (equivale al useEffect del componente) ---- */
  const runEngine = article => {
    const settings = buildSettings(article.__tiltOptions);

    /* Envoltorio con la perspectiva: sustituye al <figure> del
       original. La tarjeta pasa a vivir dentro. */
    const figure = document.createElement('div');
    figure.className = 'tilt';
    article.parentNode.insertBefore(figure, article);
    figure.appendChild(article);

    /* Capas decorativas (glare + filo luminoso + borde interior) que el
       componente pintaba en su "face"; aquí van dentro de la propia
       tarjeta, que ya es position:relative con overflow:hidden. */
    const glareSpan = document.createElement('span');
    glareSpan.className = 'tilted-card__glare';
    glareSpan.setAttribute('aria-hidden', 'true');
    const rimSpan = document.createElement('span');
    rimSpan.className = 'tilted-card__rim';
    rimSpan.setAttribute('aria-hidden', 'true');
    const edgeSpan = document.createElement('span');
    edgeSpan.className = 'tilted-card__edge';
    edgeSpan.setAttribute('aria-hidden', 'true');
    article.append(glareSpan, rimSpan, edgeSpan);
    article.style.setProperty('--tc-glare-rgb', (parseColor(settings.glareColor) || [255, 255, 255]).join(', '));

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
    const state = {
      rx: 0,
      vrx: 0,
      ry: 0,
      vry: 0,
      lift: 0,
      vlift: 0,
      ty: 0,
      vty: 0,
      press: 0,
      vpress: 0,
      tx: 0,
      tyy: 0
    };
    const pointer = { nx: 0, ny: 0, x: 0, y: 0, inside: false, mouse: false, seen: false, vx: 0, last: 0 };
    const press = { active: false, x: 0, y: 0, moved: false };
    const tilt = { gamma: 0, beta: 0, baseGamma: 0, baseBeta: 0, calibrated: false, live: false, asked: false };
    let opacity = 1;
    let entered = true;
    let introAt = -1;
    let time = Math.random() * 10;
    let focused = false;
    let raf = 0;
    let last = 0;
    let visible = true;

    if (settings.intro && !reduced) {
      entered = false;
      opacity = 0;
      state.rx = 16;
      state.ty = 22;
      article.style.opacity = '0';
    }

    const frame = now => {
      raf = 0;
      const s = settings;
      const dt = clamp((now - last) / 1000 || 0, 0, 0.05);
      last = Math.max(last, now);
      time += dt;
      let busy = false;

      const amplitude = s.amplitude * (reduced ? 0.3 : 1);
      const hovering = pointer.inside && pointer.mouse;
      const touching = press.active && !pointer.mouse;
      const following = hovering || touching || (s.trackWindow && pointer.seen && !coarse);
      let inputX = 0;
      let inputY = 0;
      if (following) {
        inputX = pointer.nx;
        inputY = pointer.ny;
      } else if (tilt.live && s.gyroscope) {
        inputX = clamp((tilt.gamma - tilt.baseGamma) / 22, -1, 1);
        inputY = clamp((tilt.beta - tilt.baseBeta) / 22, -1, 1);
        tilt.baseGamma += (tilt.gamma - tilt.baseGamma) * (1 - Math.exp(-dt / 4));
        tilt.baseBeta += (tilt.beta - tilt.baseBeta) * (1 - Math.exp(-dt / 4));
        busy = true;
      } else if (s.floating && !reduced && visible) {
        inputX = 0.32 * Math.sin(time * 0.62) + 0.12 * Math.sin(time * 1.31 + 0.7);
        inputY = 0.26 * Math.sin(time * 0.83 + 1.9) + 0.1 * Math.sin(time * 1.57);
        busy = true;
      }
      if (s.axis === 'horizontal') inputY = 0;
      if (s.axis === 'vertical') inputX = 0;
      const sign = s.reverse ? -1 : 1;

      const omega = 20 * Math.pow(0.2, s.smoothness);
      const zeta = 1 - 0.3 * s.smoothness;
      const lifted = hovering || touching || focused ? 1 : 0;

      if (!entered && introAt >= 0 && now >= introAt) entered = true;
      const settle = entered || !s.intro || reduced;
      busy = step(state, 'rx', settle ? -inputY * amplitude * sign : state.rx, omega, zeta, dt) || busy;
      busy = step(state, 'ry', settle ? inputX * amplitude * sign : state.ry, omega, zeta, dt) || busy;
      busy =
        step(
          state,
          'ty',
          settle ? (s.floating && !following && !reduced ? -4 * Math.sin(time * 0.9) : 0) : state.ty,
          omega * 0.8,
          0.9,
          dt
        ) || busy;
      busy = step(state, 'lift', lifted, omega, Math.max(zeta, 0.85), dt) || busy;
      busy = step(state, 'press', press.active && !press.moved && s.interactive ? 1 : 0, 26, 0.8, dt) || busy;
      if (settle && opacity < 1) {
        opacity = Math.min(1, opacity + dt / 0.45);
        busy = true;
      }

      const active = lifted > 0 || state.lift > 0.01;
      if (active !== figure.hasAttribute('data-active')) figure.toggleAttribute('data-active', active);
      const scale = 1 + (s.scale - 1) * state.lift - 0.02 * state.press;
      const rx = state.rx;
      const ry = state.ry;
      const radiansX = (rx * Math.PI) / 180;
      const radiansY = (ry * Math.PI) / 180;
      article.style.transform = `translate3d(0, ${state.ty.toFixed(2)}px, 0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) scale(${scale.toFixed(4)})`;
      article.style.opacity = opacity < 1 ? smoother(opacity).toFixed(3) : '';
      article.style.setProperty('--tc-px', (Math.sin(radiansY) * s.parallax).toFixed(4));
      article.style.setProperty('--tc-py', (-Math.sin(radiansX) * s.parallax).toFixed(4));
      const reach = Math.max(amplitude, 1);
      article.style.setProperty('--tc-gx', `${(50 + (ry / reach) * 46).toFixed(2)}%`);
      article.style.setProperty('--tc-gy', `${(50 - (rx / reach) * 46).toFixed(2)}%`);
      const energy = Math.min(1, Math.hypot(rx, ry) / reach);
      article.style.setProperty(
        '--tc-glare',
        (s.glare * Math.max(state.lift, energy) * (opacity < 1 ? smoother(opacity) : 1)).toFixed(3)
      );

      if ((busy || (!settle && s.intro)) && visible) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf || !visible) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };

    const locate = event => {
      const rect = figure.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height)
      };
    };

    const track = event => {
      const spot = locate(event);
      const now = performance.now();
      const elapsed = Math.max(8, now - (pointer.last || now - 16)) / 1000;
      const dx = spot.x - pointer.x;
      pointer.vx += (dx / elapsed - pointer.vx) * 0.5;
      pointer.last = now;
      pointer.x = spot.x;
      pointer.y = spot.y;
      pointer.nx = clamp((spot.x - spot.width / 2) / (spot.width / 2), -1, 1);
      pointer.ny = clamp((spot.y - spot.height / 2) / (spot.height / 2), -1, 1);
    };

    const onEnter = event => {
      pointer.inside = true;
      pointer.mouse = event.pointerType === 'mouse' || event.pointerType === 'pen';
      const spot = locate(event);
      pointer.x = spot.x;
      pointer.y = spot.y;
      pointer.vx = 0;
      track(event);
      wake();
    };
    const onMove = event => {
      pointer.mouse = event.pointerType === 'mouse' || event.pointerType === 'pen';
      if (!pointer.inside && pointer.mouse) {
        pointer.inside = true;
        const spot = locate(event);
        pointer.x = spot.x;
        pointer.y = spot.y;
        pointer.vx = 0;
      }
      track(event);
      if (press.active && Math.hypot(event.clientX - press.x, event.clientY - press.y) > FLIP_THRESHOLD)
        press.moved = true;
      wake();
    };
    const onLeave = () => {
      pointer.inside = false;
      pointer.vx = 0;
      wake();
    };
    const onWindowMove = event => {
      if (pointer.inside && pointer.mouse && !figure.contains(event.target)) onLeave();
      if (!settings.trackWindow || pointer.inside) return;
      const rect = figure.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      pointer.seen = true;
      pointer.nx = clamp((event.clientX - cx) / Math.max(1, window.innerWidth / 2), -1, 1);
      pointer.ny = clamp((event.clientY - cy) / Math.max(1, window.innerHeight / 2), -1, 1);
      wake();
    };
    const onWindowLeave = () => {
      pointer.seen = false;
      wake();
    };

    const askMotion = () => {
      if (!settings.gyroscope || !coarse || tilt.asked) return;
      tilt.asked = true;
      const request = window.DeviceOrientationEvent?.requestPermission;
      if (typeof request === 'function') request.call(window.DeviceOrientationEvent).catch(() => {});
    };

    const onDown = event => {
      press.active = true;
      press.moved = false;
      press.x = event.clientX;
      press.y = event.clientY;
      pointer.mouse = event.pointerType === 'mouse' || event.pointerType === 'pen';
      if (!pointer.mouse) {
        pointer.inside = true;
        track(event);
      }
      askMotion();
      wake();
    };
    const onUp = event => {
      if (!press.active) return;
      press.active = false;
      if (event.pointerType !== 'mouse' && event.pointerType !== 'pen') pointer.inside = false;
      wake();
    };
    const onCancel = () => {
      press.active = false;
      press.moved = true;
      pointer.inside = false;
      wake();
    };

    const onOrientation = event => {
      if (event.gamma == null || event.beta == null) return;
      tilt.gamma = event.gamma;
      tilt.beta = event.beta;
      if (!tilt.calibrated) {
        tilt.baseGamma = event.gamma;
        tilt.baseBeta = event.beta;
        tilt.calibrated = true;
      }
      tilt.live = coarse;
      wake();
    };

    const onFocus = () => {
      focused = figure.matches(':focus-within') && figure.querySelector(':focus-visible') !== null;
      wake();
    };
    const onBlur = () => {
      focused = false;
      wake();
    };

    figure.addEventListener('pointerenter', onEnter);
    figure.addEventListener('pointermove', onMove);
    figure.addEventListener('pointerleave', onLeave);
    figure.addEventListener('pointerdown', onDown);
    figure.addEventListener('focusin', onFocus);
    figure.addEventListener('focusout', onBlur);
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onCancel, { passive: true });
    window.addEventListener('pointermove', onWindowMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onWindowLeave);
    window.addEventListener('deviceorientation', onOrientation);

    const observer = new IntersectionObserver(entries => {
      visible = entries.some(entry => entry.isIntersecting);
      if (visible && !entered && introAt < 0) introAt = performance.now() + settings.introDelay;
      wake();
    });
    observer.observe(figure);

    wake();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      figure.removeEventListener('pointerenter', onEnter);
      figure.removeEventListener('pointermove', onMove);
      figure.removeEventListener('pointerleave', onLeave);
      figure.removeEventListener('pointerdown', onDown);
      figure.removeEventListener('focusin', onFocus);
      figure.removeEventListener('focusout', onBlur);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('pointermove', onWindowMove);
      document.documentElement.removeEventListener('pointerleave', onWindowLeave);
      window.removeEventListener('deviceorientation', onOrientation);
      glareSpan.remove();
      rimSpan.remove();
      edgeSpan.remove();
      article.style.transform = '';
      article.style.opacity = '';
      /* devuelve la tarjeta a su sitio y retira el envoltorio */
      figure.replaceWith(article);
    };
  };

  /* ---- API pública ---- */
  const tiltCard = (article, options) => {
    article.__tiltOptions = options || {};
    const dispose = runEngine(article);
    return { dispose };
  };

  window.tiltCard = tiltCard;

  /* ---- Arranque automático para esta web: las tarjetas de trabajos
     de ASIR (<article class="work work--tilt">). Entrada escalonada
     según la posición en la rejilla, para que no se asienten todas
     a la vez. ---- */
  var cards = document.querySelectorAll('.work--tilt');
  Array.prototype.forEach.call(cards, function (card, index) {
    window.tiltCard(card, {
      rotateAmplitude: 12,
      scaleOnHover: 1.05,
      glare: 0.5,
      glareColor: '#ffffff',
      intro: true,
      introDelay: Math.min(0.9, index * 0.07)
    });
  });
})();
