# Impacto Modas — sitio

## Reglas de trabajo

- Para llevar cualquier cambio a `master` (código, estilos, textos, assets o datos), abre siempre una rama y luego un **Pull Request** a `master`.
- El PR debe pasar `node --test js/app.test.js` y la página debe abrirse en el navegador sin errores de consola.
- Mantén la convención: **interfaz en portugués, código en inglés**.
- Los datos de la tienda (teléfono, horarios, redes) solo se tocan en `js/data.js`.
- No escribas comentarios ni docstrings inútiles en el código: si el propio código ya lo explica al leerlo, no hace falta comentarlo.

## Stack

HTML + vanilla JS (módulos ES), sin build ni dependencias.
