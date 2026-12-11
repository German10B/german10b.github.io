/* ==========================================================================
   FONDOS DE PÁGINA — arranca el fondo animado que corresponde a cada
   página. Inspirado en reactbits.dev; ports en js/.

     · Inicio (index.html)      → Ghost Fibers (cintas de fibras)
     · Arduino (arduino.html)   → Lightning (relámpagos azules, lentos)
     · ASIR (asir.html)         → Color Bends (bandas de color fluidas)
     · Extras (extras.html)     → Light Rays (rayos de luz morados, suaves)
     · Contacto (contacto.html) → Galaxy (estrellas, velocidad baja)

   El canvas se crea aquí y va detrás de todo (clase .bgfx en el CSS:
   fijo, z-index -1, pointer-events none). Colores: paleta de la web
   (--blue #5b7cfa y --purple #a855f7).
   ========================================================================== */
(function () {
  'use strict';

  var path = location.pathname;
  var isIndex = /\/(index\.html)?$/i.test(path);
  var isArduino = /arduino\.html?$/i.test(path);
  var isAsir = /asir\.html?$/i.test(path);
  var isExtras = /extras\.html?$/i.test(path);
  var isContacto = /contacto\.html?$/i.test(path);

  var makeCanvas = function () {
    var canvas = document.createElement('canvas');
    canvas.className = 'bgfx';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);
    return canvas;
  };

  if (isIndex && typeof window.ghostFibers === 'function') {
    var canvas = makeCanvas();
    window.ghostFibers(canvas, {
      glowColor: '#a855f7',
      secondaryColor: '#5b7cfa',
      /* Entrada lenta: las fibras se materializan en ~6 s (original 2.6)
         para que se aprecie bien la animación de carga. */
      introDuration: 6
    });
  } else if (isArduino && typeof window.lightning === 'function') {
    var canvas = makeCanvas();
    window.lightning(canvas, {
      /* Azul de marca y tormenta MUY lenta (original 1 → 0.1): el rayo
         ambiental deriva perezoso por el fondo; al hacer clic, cae un
         rayo adicional justo donde pulses. */
      color: '#5b7cfa',
      speed: 0.1
    });
  } else if (isAsir && typeof window.colorBends === 'function') {
    var canvas = makeCanvas();
    window.colorBends(canvas, {
      /* Las cuatro tonalidades de la web como bandas; brillo muy
         suave (original 1.5 → 0.25). */
      colors: ['#5b7cfa', '#a855f7', '#8fa7ff', '#c98af7'],
      intensity: 0.50
    });
  } else if (isExtras && typeof window.lightRays === 'function') {
    var canvas = makeCanvas();
    window.lightRays(canvas, {
      /* Rayos en el morado de la web; luminosidad un poco más baja
         (1 → 0.8), como se pidió. */
      raysColor: '#a855f7',
      intensity: 0.8
    });
  } else if (isContacto && typeof window.galaxy === 'function') {
    var canvas = makeCanvas();
    window.galaxy(canvas, {
      starColors: ['#5b7cfa', '#a855f7', '#8fa7ff', '#c98af7'],
      transparent: true,
      /* Velocidad de crucero rebajada: viaje de profundidad a mitad
         de ritmo que el original (speed 1 → 0.5). */
      speed: 0.5
    });
  }
})();
