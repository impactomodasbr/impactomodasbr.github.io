# Impacto Modas — sitio

## Reglas de trabajo

- Nunca hagas commit directo en `master`.
- Para llevar cualquier cambio a `master` (código, estilos, textos, assets o datos), abre siempre una rama y luego un **Pull Request** a `master`.
- No escribas comentarios en código que el propio código ya explica (AI Slop).
- El PR debe pasar `node --test js/app.test.js` y la página debe abrirse en el navegador sin errores de consola.
- Mantén la convención: **interfaz en portugués, código en inglés**.
- Los datos de la tienda (teléfono, horarios, redes) solo se tocan en `js/data.js`.

## Stack

HTML + vanilla JS (módulos ES), sin build ni dependencias.
