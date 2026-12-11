/* ==========================================================================
   APARICIÓN DESDE ABAJO — los bloques de contenido suben y se funden
   al entrar en pantalla (y al cargar la página, escalonados). Es el
   "fade-in-up" que recorre toda la web.
   Sin dependencias y progresivo: las clases de ocultación las añade
   ESTE script, así que sin JavaScript (o con "reducir movimiento"
   activo) todo el contenido es visible tal cual.

   Cómo decide qué animar: los hijos directos de cada .wrap del <main>
   (encabezados de sección, rejillas de tarjetas, párrafos, fichas...).
   Se excluyen los bloques que ya tienen su propia entrada:
   las rejillas con tarjetas work--tilt (ASIR/Certificaciones, cuyas
   tarjetas se asientan solas) y el canvas del nombre del hero.

   Cada bloque entra con translateY(26px) → 0 y opacidad 0 → 1 en
   0.7 s; los que están a la vista al cargar entran escalonados
   (90 ms entre ellos) y los demás, al hacer scroll.
   ========================================================================== */
(function () {
  'use strict';

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  /* Unidades a animar: hijos directos de cada .wrap dentro de <main>. */
  var units = [];
  var wraps = document.querySelectorAll('main .wrap');
  Array.prototype.forEach.call(wraps, function (wrap) {
    Array.prototype.forEach.call(wrap.children, function (child) {
      if (child.classList && child.classList.contains('tech-text')) return;
      if (child.querySelector && child.querySelector('.work--tilt')) return;
      units.push(child);
    });
  });
  if (!units.length) return;

  /* Marcar en el estado inicial (oculto) y forzar el layout para que
     la transición parta de ahí con garantías. */
  Array.prototype.forEach.call(units, function (unit) {
    unit.classList.add('reveal');
  });
  void document.documentElement.offsetHeight;

  var STEP = 90;      /* ms de desfase entre bloques de la misma tanda */
  var CAP = 360;      /* desfase máximo */

  var appear = function (unit, delay) {
    unit.style.transitionDelay = delay + 'ms';
    unit.classList.add('is-visible');
    unit.addEventListener('transitionend', function clean() {
      unit.removeEventListener('transitionend', clean);
      unit.style.transitionDelay = '';
    });
  };

  /* Los que ya están en pantalla entran ya, escalonados por orden. */
  var viewport = window.innerHeight;
  var pending = [];
  var count = 0;
  Array.prototype.forEach.call(units, function (unit) {
    var rect = unit.getBoundingClientRect();
    if (rect.top < viewport) {
      appear(unit, Math.min(count * STEP, CAP));
      count += 1;
    } else {
      pending.push(unit);
    }
  });

  if (!pending.length) return;

  /* El resto, al entrar en pantalla con el scroll. */
  var io = new IntersectionObserver(function (entries) {
    Array.prototype.forEach.call(entries, function (entry, index) {
      if (!entry.isIntersecting) return;
      io.unobserve(entry.target);
      appear(entry.target, Math.min(index * STEP, CAP));
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0 });
  Array.prototype.forEach.call(pending, function (unit) {
    io.observe(unit);
  });
})();
