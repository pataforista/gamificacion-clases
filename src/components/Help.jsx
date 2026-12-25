import React from 'react';
import { ArrowRight } from 'lucide-react';

// Guía de uso, en el mismo orden que el menú: para qué sirve cada herramienta,
// cómo se usa y un consejo.
const GRUPOS = [
  {
    titulo: 'Preparar', icon: '📋',
    items: [
      {
        id: 'grupo', icon: '🧑‍🎓', title: 'Mi grupo', tag: 'Empieza aquí',
        what: 'Tu lista de alumnos. La usan Sorteo, Equipos, Clase en vivo, Mecánicas, Trivia, Ruleta y el Examen.',
        steps: [
          'Escribe o pega los nombres, uno por línea.',
          'Toca en “¿Quién no vino hoy?” a los que faltaron: no saldrán en ninguna herramienta.',
          '¿Varios grupos? Ponle nombre y pulsa “Guardar lista”; después cambias de grupo con “Usar”.',
          'En “Participación” ves cuántas veces le ha tocado a cada quien y puedes descargarlo en CSV.',
        ],
        tip: 'Las ausencias se borran solas al día siguiente.',
      },
      {
        id: 'teams', icon: '👥', title: 'Equipos', tag: 'Repartir',
        what: 'Reparte a los presentes en equipos parejos, al azar.',
        steps: [
          'Elige si repartes por número de equipos o por personas en cada uno.',
          'Pulsa “Formar equipos”. Si no te convence, “Repartir otra vez”.',
          'Haz clic en el nombre de un equipo para cambiarlo.',
          'Pulsa “Jugar el examen con estos equipos” para llevarlos al concurso.',
        ],
        tip: 'Los equipos quedan guardados aunque cierres la app.',
      },
    ],
  },
  {
    titulo: 'En clase', icon: '🏫',
    items: [
      {
        id: 'live', icon: '⚡', title: 'Clase en vivo', tag: 'Panel principal',
        what: 'Lo esencial para conducir la clase en una sola pantalla: semáforo, silencio, turno y dados.',
        steps: [
          'Toca Libre, Dudas o Silencio para marcar la fase de la clase. El color se ve también arriba de la pantalla.',
          'En “Pedir silencio” elige un tiempo: aparece una cuenta regresiva a pantalla completa.',
          'Pulsa “Sortear ahora” para elegir a quién le toca, o “Asignar líder” para nombrar al responsable del día.',
          'Tira un dado rápido sin cambiar de herramienta.',
        ],
        tip: 'Es la pantalla ideal para dejar proyectada.',
      },
      {
        id: 'picker', icon: '🎟️', title: 'Sorteo', tag: 'Turnos justos',
        what: 'Elige al azar quién participa. Nadie repite hasta que pasen todos los presentes.',
        steps: [
          'Pulsa “Elegir alumno”.',
          'Debajo ves cuántos faltan por pasar en esta ronda.',
          '“Empezar ronda nueva” vuelve a meter a todos.',
          '“Proyector” muestra el nombre a pantalla completa.',
        ],
        tip: 'La ronda se comparte con Clase en vivo, Trivia y Mecánicas: a quien ya pasó en una no le toca enseguida en otra.',
      },
      {
        id: 'mecanicas', icon: '🎯', title: 'Mecánicas', tag: 'Solo para ti',
        what: 'Sugiere una dinámica para la diapositiva que ya estás proyectando. Tú lees la consigna en voz alta.',
        steps: [
          'Elige el nivel (Pregrado o Posgrado) y pulsa “Sortear mecánica”.',
          'Lee la consigna. En pregrado, añade la frase de arranque.',
          'Si la necesitas: “¿Quién participa?” elige a un alumno e “Iniciar tiempo” da una cuenta regresiva silenciosa.',
          '“Otra mecánica” si no encaja; “Siguiente lámina” la repite en la que sigue; “Hecho” o “No se usó” la registran.',
        ],
        tip: 'Ábrela en tu celular o en una ventana que no proyectes. No se repiten hasta agotar todas.',
      },
    ],
  },
  {
    titulo: 'Juegos', icon: '🎲',
    items: [
      {
        id: 'exam', icon: '🏆', title: 'Examen grupal', tag: 'Concurso',
        what: 'Concurso por equipos con marcador, comodines y un tablero que avanza con cada acierto.',
        steps: [
          'Revisa quién juega: los equipos que formaste o cada alumno por su cuenta.',
          'Si quieres, cambia los ajustes: tiempo, rebote, comodines y suspenso.',
          'Elige las preguntas: un examen guardado, escribirlas, pegarlas como texto o subir un archivo.',
          'Cada equipo elige avatar. Luego pulsa “Asignar turno” y toca la respuesta que digan.',
          '“Modo Proyector” ocupa toda la pantalla; Esc lo cierra.',
        ],
        tip: 'Hay preguntas doradas (XP x2), rachas 🔥 y casillas sorpresa ❓ en el tablero. En la última pregunta los equipos apuestan sus puntos.',
      },
      {
        id: 'trivia', icon: '💡', title: 'Trivia', tag: 'Preguntas rápidas',
        what: 'Una pregunta con tiempo para un alumno elegido al azar.',
        steps: [
          'Escribe el banco con el formato pregunta | respuesta, una por línea.',
          'Elige el tiempo y pulsa “Nueva pregunta”.',
          '“Ver respuesta” la muestra sin calificar todavía.',
          'Marca “Correcto” o “Incorrecto”: queda anotado en la participación del alumno.',
        ],
        tip: '“Así se leen” te deja revisar las preguntas antes de jugar.',
      },
      {
        id: 'ruleta', icon: '🎡', title: 'Ruleta', tag: 'Azar a la vista',
        what: 'Gira frente al grupo para elegir tema, actividad o alumno.',
        steps: [
          'Escribe las opciones, una por línea, o pulsa “Usar mi grupo”.',
          'Pulsa “¡Girar!” y espera a que se detenga.',
          '“Quitar de la ruleta” saca al ganador para que no vuelva a salir.',
        ],
        tip: 'Todas las opciones tienen la misma probabilidad.',
      },
      {
        id: 'bingo', icon: '🔢', title: 'Bingo', tag: 'Cantador',
        what: 'Saca números al azar sin repetir.',
        steps: [
          'Elige el rango de números.',
          'Pulsa “Sacar número” cada vez que quieras cantar uno.',
          'El tablero marca los que ya salieron.',
          '“Reiniciar” empieza otra partida.',
        ],
        tip: 'La partida se conserva aunque recargues la página.',
      },
      {
        id: 'dice', icon: '🎲', title: 'Dados', tag: 'Azar',
        what: 'Dados de 4 a 100 caras para puntos, retos o decisiones.',
        steps: [
          'Elige el dado, la cantidad y, si quieres, cuánto sumar o restar.',
          'Pulsa “Tirar”.',
          'En “Más opciones” hay ventaja, desventaja, estilos y fórmulas como 2d20kh1+5.',
        ],
        tip: '“Últimas tiradas” guarda las diez más recientes.',
      },
      {
        id: 'touch', icon: '✋', title: 'Orden por toque', tag: 'Pantalla táctil',
        what: 'Sortea turnos sin lista: cada quien apoya un dedo y la app decide.',
        steps: [
          'Elige “Orden completo” (1º, 2º, 3º…) o “Elegir a uno”.',
          'Cada participante apoya un dedo en la mesa oscura y lo deja quieto.',
          'A los 2.5 segundos del último dedo sale el resultado.',
          'Toca de nuevo o pulsa “Otra ronda” para repetir.',
        ],
        tip: 'A pantalla completa caben más manos y los círculos se ven desde el fondo del aula.',
      },
    ],
  },
  {
    titulo: 'Seguimiento', icon: '📈',
    items: [
      {
        id: 'progreso', icon: '🩺', title: 'Progreso RPG', tag: 'Motivación',
        what: 'La participación del grupo como juego de rol: suman XP, suben de rango y ganan insignias.',
        steps: [
          'Da XP cuando el grupo participa bien. Si te equivocaste, “Corregir −10”.',
          'La energía baja con “Quitar 10” y sube con “Recuperar 10”.',
          'Toca una insignia para entregarla.',
          'Lleva un progreso distinto por cada grupo y cambia entre ellos arriba.',
        ],
        tip: '“Reiniciar progreso” solo afecta al grupo abierto; tus listas y preguntas no se tocan.',
      },
      {
        id: 'respaldo', icon: '💾', title: 'Respaldo', tag: 'Tus datos',
        what: 'Guarda todo en un archivo o pásalo a otra computadora.',
        steps: [
          '“Exportar respaldo” descarga un archivo con todos tus datos.',
          'En la otra computadora, “Importar respaldo” y elige ese archivo.',
        ],
        tip: 'Tus datos viven solo en este navegador. Exporta uno de vez en cuando.',
      },
    ],
  },
];

const EXTRAS = [
  {
    icon: '⌨️',
    title: 'Atajos de teclado',
    body: '1, 2 y 3 cambian el semáforo. R abre o cierra el temporizador de silencio (30 segundos). En el Examen grupal, los números responden y Enter avanza.',
  },
  {
    icon: '🔊',
    title: 'Sonido',
    body: 'El botón “Sonido”, al pie del menú (en celular, dentro de “Más”), silencia o activa toda la app.',
  },
  {
    icon: '🎨',
    title: 'Colores',
    body: 'Con “Tema”, al pie del menú (en celular, dentro de “Más”), eliges la combinación que mejor se vea en tu proyector.',
  },
  {
    icon: '✏️',
    title: 'Tu materia en el encabezado',
    body: 'Haz clic en el nombre de la materia o en el subtítulo para escribir los tuyos.',
  },
];

const abrir = (id) => window.dispatchEvent(new CustomEvent('abrir-pestana', { detail: id }));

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
      <button type="button" className="btn btn-sm help-open" onClick={() => abrir(item.id)}>
        Abrir {item.title} <ArrowRight size={14} aria-hidden />
      </button>
    </div>
  );

  return (
    <div className="help-guide">
      <div className="card help-hero">
        <h2>¿Qué necesitas hacer?</h2>
        <p>Toca una herramienta para ver cómo se usa. Si es tu primera vez, empieza por Mi grupo.</p>
        <div className="help-index">
          {GRUPOS.flatMap(g => g.items).map((it) => (
            <button key={it.id} className="help-index-chip" onClick={() => goTo(it.id)}>
              <span aria-hidden>{it.icon}</span> {it.title}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="btn compartido-6"
          onClick={() => window.dispatchEvent(new Event('abrir-bienvenida'))}
        >
          Ver la bienvenida otra vez
        </button>
      </div>

      {GRUPOS.map(g => (
        <React.Fragment key={g.titulo}>
          <h2 className="help-group-title"><span aria-hidden>{g.icon}</span> {g.titulo}</h2>
          <div className="help-list">{g.items.map(renderItem)}</div>
        </React.Fragment>
      ))}

      <h2 className="help-group-title"><span aria-hidden>✨</span> Trucos</h2>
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
    </div>
  );
};

export default Help;
