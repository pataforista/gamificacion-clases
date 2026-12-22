# Herramientas didácticas

Aplicación web (PWA) para gamificar la clase: semáforo y temporizador de silencio, sorteo justo de turnos, equipos, mecánicas didácticas privadas, progreso RPG, examen grupal tipo concurso con tablero, trivia, ruleta, bingo, dados y orden por toque.

Funciona **sin internet** después de la primera carga y guarda todo **en el propio navegador** (no hay servidor ni cuentas).

## Uso rápido en el aula

La primera vez que se abre, una pantalla de bienvenida explica lo esencial en tres pasos (se puede volver a ver desde *Ayuda*). Cada herramienta muestra bajo su título una frase con para qué sirve, y el Examen grupal trae un examen de ejemplo con personajes al azar para probarlo en un minuto.

El menú sigue el orden de una clase: **Preparar** (Mi grupo, Equipos) → **En clase** (Clase en vivo, Sorteo, Mecánicas) → **Juegos** (Examen grupal, Trivia, Ruleta, Bingo, Dados, Orden por toque) → **Seguimiento** (Progreso RPG, Respaldo).

1. Escribe tu lista en **Mi grupo** (un nombre por línea). La usan todas las herramientas que eligen alumnos.
2. Para el **Examen grupal**, reparte al grupo en **Equipos** y pulsa «Jugar el examen con estos equipos». Sin equipos formados, cada nombre de la lista juega por su cuenta. Elige las preguntas, los avatares y pulsa «Asignar turno».
3. En **Respaldo**, «Exportar respaldo» descarga un `.json` con listas, equipos, participación, progreso, trivia, exámenes, títulos y tema; «Importar respaldo» lo restaura en otra computadora.
4. **Ayuda** explica cada herramienta paso a paso y la abre con un clic.

### Atajos de teclado

| Tecla | Acción |
|---|---|
| `1` `2` `3` | Semáforo verde / amarillo / rojo (fuera del Examen grupal) |
| `R` | Abre o cierra el temporizador de silencio (30 s) |
| `1`–`9` | En el Examen grupal, responde la opción |
| `Enter` / `Espacio` | En el Examen grupal, continúa tras la respuesta |
| `Esc` | Cierra diálogos y el modo proyector |

### Ausentes, ronda y participación

En **Mi grupo**, marca con un clic a quien no vino hoy: no sale en ninguna herramienta y la marca se borra sola al día siguiente. La ronda de turnos es una sola para Sorteo, Clase en vivo, Trivia y Mecánicas: nadie repite hasta que pasen todos. Cada sorteo, respuesta de trivia y turno de Clase en vivo queda anotado en la tabla *Participación*, que se descarga en CSV.

### Progreso por grupo

En **Progreso RPG**, el selector *Grupo* guarda XP, energía e insignias por separado para cada grupo (por ejemplo 2° A y 2° B). *Crear grupo* agrega uno nuevo.

### Examen sin JSON

En el Examen grupal puedes **pegar las preguntas como texto**: una pregunta, sus opciones con letra y `*` en la correcta, y una línea en blanco entre preguntas. Luego se revisan en el editor.

### Formato del examen (JSON)

```json
{
  "questions": [
    {
      "text": "¿Cuál es el órgano más grande del cuerpo humano?",
      "image": "https://ejemplo.com/piel.png",
      "options": ["El corazón", "El hígado", "La piel", "Los pulmones"],
      "correctIndex": 2,
      "explanation": "La piel cubre toda la superficie externa."
    }
  ]
}
```

`correctIndex` empieza en 0. `image` y `explanation` son opcionales; una imagen añadida desde el editor queda incrustada y funciona sin conexión.

## Desarrollo

Requiere Node.js 20 o superior.

```bash
npm ci              # instala dependencias
npm run dev         # servidor local con recarga (http://localhost:5173)
npm run lint        # revisión estática
npm run build       # genera dist/ (con service worker para uso offline)
npm run preview     # sirve dist/ para probar la versión final
npm run test:e2e    # pruebas de punta a punta con Playwright (Chromium)
```

La primera vez en una máquina nueva: `npx playwright install chromium`. Si ya tienes un Chromium instalado de otra versión, puedes indicarlo con `PW_CHROMIUM_PATH=/ruta/a/chrome npm run test:e2e`.

## Publicación

Está preparada para **Cloudflare Pages** (`wrangler.toml`, `public/_headers`, `public/_redirects`): comando de build `npm run build`, carpeta de salida `dist`. Cualquier hosting estático sirve, siempre que redirija las rutas a `index.html`.

## Estructura

- `src/App.jsx`: barra lateral, temas, atajos y montaje de módulos (los ya abiertos se conservan al cambiar de pestaña).
- `src/components/`: un componente por herramienta.
- `src/hooks/usePersistence.jsx`: estado guardado en `localStorage`, saneado al cargar o importar.
- `src/utils/`: azar criptográfico con rondas sin repetición (`rng.js`), biblioteca de exámenes en IndexedDB (`examStore.js`), barajado y sorpresas del examen.
- `public/sounds`, `public/personajes`: audio y avatares locales (se precachean para uso offline).
- `tests/e2e/`: pruebas de Playwright.
