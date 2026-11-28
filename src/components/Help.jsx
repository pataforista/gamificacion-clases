import React from 'react';

// Guía de uso: una tarjeta por cada parte de la app, agrupada por
// categoría, con "para qué sirve", pasos y un consejo.
const GESTION = [
  {
    id: 'live',
    icon: '⚡',
    title: 'Clase en Vivo',
    tag: 'Panel principal',
    what: 'Tu tablero de mando durante la clase: reúne el semáforo, el sorteo de turnos, el temporizador y los dados rápidos en una sola pantalla.',
    steps: [
      'Toca Libre / Dudas / Silencio para marcar la fase de la clase (verás una barra de color arriba de la pantalla).',
      'Usa “Sortear ahora” para elegir al azar a quién le toca participar.',
      'Lanza un Temporizador rápido (15s, 30s, 60s o 2m) para actividades cronometradas.',
      'Tira los Dados rápidos (d20, 2d10, 1d6, d100) sin cambiar de pestaña.',
    ],
    tip: 'Es la pestaña ideal para dejar proyectada mientras das la clase.',
  },
  {
    id: 'progreso',
    icon: '🩺',
    title: 'Progreso RPG',
    tag: 'Motivación',
    what: 'Convierte la participación en un juego de rol con jerarquía de hospital (Interno → Residente → Jefe de Servicio).',
    steps: [
      'Suma XP con “+10 (Acierto)” o “+50 (Gran Logro)” cuando el grupo participa bien.',
      'Gestiona la Energía del Grupo: usa “Daño (Fallo)” por errores o falta de atención y “Recuperar (+10)” para reponerla.',
      'Toca las Insignias para desbloquear logros de la clase.',
      'Cambia entre modo Médico y General según tu materia.',
      'Usa “Exportar respaldo” para guardar el progreso y “Reiniciar progreso” para empezar de cero.',
    ],
    tip: 'Exporta un respaldo antes de cambiar de grupo para no perder el avance.',
  },
  {
    id: 'control',
    icon: '🚦',
    title: 'Control de Flujo',
    tag: 'Manejo del aula',
    what: 'Herramientas para bajar el ruido y marcar transiciones: el temporizador de “Código Rojo”, el semáforo y la asignación de un líder.',
    steps: [
      'Ajusta la duración con el deslizador e inicia el “Código Rojo” para recuperar el silencio.',
      'Cambia el Semáforo entre Verde (trabajo libre), Amarillo (dudas) y Rojo (explicación).',
      'Usa “Asignar líder” para elegir al responsable del grupo del día.',
      'Activa la música de fondo del Código Rojo si quieres reforzar la señal.',
    ],
    tip: 'Al activar el Código Rojo aparece un cronómetro gigante en toda la pantalla.',
  },
  {
    id: 'picker',
    icon: '🎟️',
    title: 'Sorteo',
    tag: 'Turnos justos',
    what: 'Rifa turnos o participaciones de forma equitativa: nadie vuelve a salir hasta que todos hayan salido al menos una vez.',
    steps: [
      'Escribe los nombres de los alumnos o equipos, uno por línea.',
      'Pulsa “Elegir alumno” para sacar un nombre al azar.',
      'Revisa el “Historial Reciente” para ver a quién ya le tocó.',
      'Usa “Cargar ejemplo” para probarlo o “Limpiar todo” para borrar la lista. En “Mis listas de clase” guardas varios grupos y los cambias con “Cargar”.',
    ],
    tip: 'La lista del Sorteo se comparte con Ruleta, Equipos y otras herramientas.',
  },
  {
    id: 'teams',
    icon: '👥',
    title: 'Equipos',
    tag: 'Agrupar',
    what: 'Divide automáticamente los nombres del Sorteo en grupos equilibrados.',
    steps: [
      'Primero carga los nombres en la pestaña Sorteo.',
      'Indica cuántos equipos quieres formar.',
      'Pulsa “Generar” para repartirlos; usa “Rehacer” para otra combinación.',
      'Toca “Limpiar” para borrar los equipos generados.',
    ],
    tip: 'El Examen grupal no usa estos equipos: toma como equipos los nombres de la lista del Sorteo (escribe ahí un equipo por línea).',
  },
  {
    id: 'mecanicas',
    icon: '🎯',
    title: 'Mecánicas',
    tag: 'Privado',
    what: 'Sortea, solo para ti, una dinámica que el grupo aplica a la diapositiva que ya está proyectada. No muestra nada al grupo: tú lees la consigna en voz alta.',
    steps: [
      'Elige el nivel (Pregrado o Posgrado) y pulsa “Sortear mecánica”.',
      'Lee la consigna en voz alta. En pregrado, añade la frase de arranque.',
      'Opcional: “¿Quién?” elige a un alumno de tu lista; “Iniciar tiempo” da una cuenta regresiva silenciosa (vibra en celular).',
      '“Otra mecánica” si no encaja con la lámina; “Siguiente lámina” repite la mecánica en la que sigue; “Hecho” o “Pasó” la registran.',
    ],
    tip: 'Ábrela en tu celular o en una ventana que no proyectes. No se repiten mecánicas hasta agotar todas.',
  },
];

const HERRAMIENTAS = [
  {
    id: 'dice',
    icon: '🎲',
    title: 'Dado',
    tag: 'Azar',
    what: 'Lanza dados virtuales para decidir puntos, retos o eventos, con soporte para fórmulas de rol.',
    steps: [
      'Elige el Tipo de dado, la Cantidad y un modificador (+/–).',
      'Pulsa “Tirar” para lanzar.',
      'O escribe una fórmula avanzada (por ejemplo 2d20kh1 + 5) y pulsa “Fórmula”.',
      'Usa “Dificultad (2d10)” para tiradas de reto rápidas.',
    ],
    tip: 'El panel “Récords y registro” guarda el historial de tus últimas tiradas.',
  },
  {
    id: 'exam',
    icon: '📋',
    title: 'Examen Grupal',
    tag: 'Concurso',
    what: 'Un “game show” por equipos con marcador en tiempo real, música, comodines y un tablero de avance con avatares.',
    steps: [
      'Sube un archivo JSON con las preguntas o créalas con el editor visual (“Diseñar Examen”).',
      'Ajusta el juego: temporizador, comodines (50/50, escudo, congelar), rebote y suspenso.',
      'Deja activado “Barajar Respuestas” para que la correcta cambie de lugar en cada pregunta.',
      'Los equipos son los nombres de la lista del Sorteo (uno por línea): cada uno elige su avatar y luego pulsas “Asignar turno”.',
      'Pulsa “Modo Proyector” para ocupar toda la pantalla, sin hacer scroll: reloj grande, pregunta y respuestas (la letra se ajusta sola al largo del texto), tablero y clasificación. Cuando un equipo avanza, el tablero se acerca para que todos vean el movimiento (toca o pulsa Enter para saltarlo).',
      'Sorpresas: algunas preguntas son doradas (XP x2), tres aciertos seguidos dan racha 🔥 y el tablero esconde casillas ❓ con cohetes, regalos, torbellinos y cáscaras de plátano.',
    ],
    tip: 'Usa “Copiar Plantilla” para ver el formato exacto del JSON de preguntas. Esc sale del modo proyector.',
  },
  {
    id: 'ruleta',
    icon: '🎡',
    title: 'Ruleta',
    tag: 'Azar',
    what: 'Una ruleta giratoria para elegir un tema, una actividad o un estudiante al azar de forma visual.',
    steps: [
      'Escribe las opciones en el panel de la derecha, una por línea.',
      'Pulsa “¡Girar!” y espera a que se detenga.',
      '“Usar lista del Sorteo” vuelve a traer los nombres de tu grupo actual.',
      '“Limpiar” cierra el aviso del ganador; para quitar opciones, bórralas del panel.',
    ],
    tip: 'Perfecta cuando quieres que la clase vea el resultado con emoción.',
  },
  {
    id: 'bingo',
    icon: '🔢',
    title: 'Bingo',
    tag: 'Dinámica',
    what: 'Un cantador de números al azar sin repeticiones para dinámicas de bingo en clase.',
    steps: [
      'Elige el rango de números (1–20, 1–30, 1–50, 1–75 o 1–90).',
      'Pulsa “Sacar número” cada vez que quieras cantar uno nuevo.',
      'Consulta los “Números Cantados” y el progreso en pantalla.',
      'Usa “Reiniciar” para empezar una partida nueva.',
    ],
    tip: 'Ningún número se repite hasta reiniciar la partida.',
  },
  {
    id: 'trivia',
    icon: '💡',
    title: 'Trivia Relámpago',
    tag: 'Preguntas',
    what: 'Un desafío de preguntas rápidas con temporizador para dinamizar la participación individual.',
    steps: [
      'Escribe tu banco de preguntas con el formato pregunta | respuesta, una por línea.',
      'Elige el tiempo por pregunta (15s a 60s).',
      'Pulsa “Nueva pregunta” para comenzar el reto.',
      'Registra aciertos y fallos con el marcador.',
    ],
    tip: 'La “Vista previa” te deja revisar todas las preguntas antes de jugar.',
  },
  {
    id: 'touch',
    icon: '✋',
    title: 'Orden por toque',
    tag: 'Táctil',
    what: 'Sortea turnos sin listas: cada participante apoya un dedo en la mesa táctil y la app decide. Tiene dos modos: “Orden completo” (reparte 1º, 2º, 3º…) y “Elegir a uno” (marca sólo a un elegido).',
    steps: [
      'Elige el modo: Orden completo o Elegir a uno.',
      'Cada participante apoya un dedo dentro de la mesa oscura; cada dedo nuevo reinicia la cuenta, así nadie se queda fuera.',
      'Sin mover los dedos, espera a que los anillos de color se completen (2.5 s desde el último dedo).',
      'Cada círculo muestra su número (o la estrella del elegido). Toca de nuevo, o pulsa “Otra ronda”, para repetir.',
    ],
    tip: 'Pulsa ⛶ para poner la mesa a pantalla completa: en tableta o pizarrón caben muchas más manos y los círculos se ven desde el fondo del aula.',
  },
];

const EXTRAS = [
  {
    icon: '⌨️',
    title: 'Atajos de teclado',
    body: 'Pulsa 1, 2 o 3 para cambiar el semáforo (verde, amarillo, rojo) y R para activar o desactivar el Código Rojo, sin importar en qué pestaña estés. En el Examen grupal, 1-9 responden la pregunta y Enter avanza.',
  },
  {
    icon: '🎨',
    title: 'Temas visuales',
    body: 'Con el selector “Tema” al pie de la barra lateral cambia entre Prado, Lila, Kraft, Neza, Noche y Kawaii para adaptar los colores a tu gusto o al proyector.',
  },
  {
    icon: '✏️',
    title: 'Personaliza el encabezado',
    body: 'Haz clic sobre el título y el subtítulo de la app para editarlos con el nombre de tu materia o curso.',
  },
  {
    icon: '💾',
    title: 'Tus datos se guardan solos',
    body: 'Toda la información se guarda localmente en este navegador. Usa “Exportar respaldo” en Progreso RPG para respaldarla o llevarla a otro equipo.',
  },
];

const Help = () => {
  const goTo = (id) => {
    const el = document.getElementById(`help-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const renderItem = (item) => (
    <div key={item.id} id={`help-${item.id}`} className="help-item">
      <div className="help-item-head">
        <span className="help-item-icon" aria-hidden>{item.icon}</span>
        <h3>{item.title}</h3>
        <span className="help-item-tag">{item.tag}</span>
      </div>
      <p className="help-item-what">{item.what}</p>
      <ol className="help-steps">
        {item.steps.map((s, i) => <li key={i}>{s}</li>)}
      </ol>
      <p className="help-tip"><span aria-hidden>💡</span> {item.tip}</p>
    </div>
  );

  return (
    <div className="help-guide">
      <div className="card help-hero">
        <div className="help-hero-emoji" aria-hidden>📖</div>
        <h2>Guía de uso de Herramientas didácticas</h2>
        <p>
          Aquí encontrarás, paso a paso, para qué sirve y cómo usar cada parte de la app.
          Toca cualquier herramienta del índice para saltar directo a su explicación.
        </p>
        <button
          type="button"
          className="btn"
          style={{ marginBottom: '1rem' }}
          onClick={() => window.dispatchEvent(new Event('abrir-bienvenida'))}
        >
          Ver la bienvenida otra vez
        </button>
        <div className="help-index">
          {[...GESTION, ...HERRAMIENTAS].map((it) => (
            <button key={it.id} className="help-index-chip" onClick={() => goTo(it.id)}>
              <span aria-hidden>{it.icon}</span> {it.title}
            </button>
          ))}
        </div>
      </div>

      <div className="help-group-title"><span aria-hidden>🏫</span> Gestión de Clase</div>
      <div className="help-list">{GESTION.map(renderItem)}</div>

      <div className="help-group-title"><span aria-hidden>🧰</span> Herramientas</div>
      <div className="help-list">{HERRAMIENTAS.map(renderItem)}</div>

      <div className="help-group-title"><span aria-hidden>✨</span> Trucos y extras</div>
      <div className="card help-extras">
        {EXTRAS.map((e) => (
          <div key={e.title} className="help-extra">
            <span className="help-extra-icon" aria-hidden>{e.icon}</span>
            <div>
              <strong>{e.title}</strong>
              <p>{e.body}</p>
            </div>
          </div>
        ))}
      </div>

      <p className="smallout help-foot">
        ¿Lista para empezar? Vuelve a <strong>Clase en Vivo</strong> y proyecta la app en tu aula.
      </p>
    </div>
  );
};

export default Help;
