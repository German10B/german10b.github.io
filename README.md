# German10B — Web personal

**Sitio publicado: [german10b.github.io](https://german10b.github.io)**

Este repositorio es solo el código que sirve esa web. Todo lo interesante está en el enlace.

## Qué vas a encontrar

Cinco apartados, sin registro ni cookies:

- **Inicio** — presentación y accesos al resto de la web.
- **Arduino** — prácticas de electrónica con el kit de inicio: LED, LED RGB, entradas digitales, monitor serie, zumbador, sensor de inclinación… con el código comentado, los esquemas, fotos de los montajes y vídeos de cada práctica.
- **ASIR** — los trabajos del ciclo: proyectos intermodulares y tareas de módulo de redes y sistemas, cada uno con su memoria en PDF.
- **Extras** — certificaciones, el homelab (nube privada con acceso remoto) y proyectos personales.
- **Contacto** — GitHub, LinkedIn y correo.

## Cómo está hecha

HTML, CSS y JavaScript estáticos: sin frameworks, sin dependencias externas y sin proceso de build. Lo que hay en el repositorio es exactamente lo que sirve GitHub Pages.

Los efectos visuales de `js/` son adaptaciones propias a JavaScript puro (WebGL2 y Canvas 2D) de componentes de [React Bits](https://www.reactbits.dev), sin React ni librerías.

## Vista previa en local

```bash
python3 -m http.server 8000    # http://localhost:8000
```
