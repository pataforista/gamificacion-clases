import React, { useEffect, useRef } from 'react';
import { ListChecks, VolumeX, Shuffle, ClipboardCheck, Save } from 'lucide-react';

export const WELCOME_KEY = 'bienvenida-vista';

// Bienvenida de una sola pantalla para quien abre la app por primera vez:
// qué hacer primero, qué herramienta usar según lo que se necesita y la
// tranquilidad de que no hay nada que configurar. Se vuelve a abrir desde Ayuda.
const NEEDS = [
  { tab: 'live', Icon: VolumeX, need: 'Pedir silencio o marcar la fase de la clase', tool: 'Clase en vivo' },
  { tab: 'picker', Icon: Shuffle, need: 'Elegir al azar quién participa', tool: 'Sorteo' },
  { tab: 'exam', Icon: ClipboardCheck, need: 'Hacer un repaso en forma de concurso', tool: 'Examen grupal' },
];

const Welcome = ({ onClose }) => {
  const primaryRef = useRef(null);

  useEffect(() => {
    primaryRef.current?.focus();
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="welcome" role="dialog" aria-modal="true" aria-labelledby="welcome-title">
      <div className="welcome-panel">
        <h2 id="welcome-title">Bienvenida</h2>
        <p className="welcome-lead">
          Herramientas para dar la clase con dinámicas de juego. No necesitas cuenta ni internet,
          y no tienes que configurar nada.
        </p>

        <div className="welcome-step">
          <span className="welcome-num" aria-hidden>1</span>
          <div>
            <strong><ListChecks size={18} aria-hidden /> Escribe la lista de tu grupo</strong>
            <p>En <em>Sorteo</em>, un nombre por línea. El sorteo, los equipos, la ruleta y el examen la usan.</p>
          </div>
        </div>

        <div className="welcome-step">
          <span className="welcome-num" aria-hidden>2</span>
          <div>
            <strong>Abre la herramienta según lo que necesites</strong>
            <div className="welcome-needs">
              {NEEDS.map(({ tab, Icon, need, tool }) => (
                <button key={tab} type="button" className="welcome-need" onClick={() => onClose(tab)}>
                  <Icon size={22} aria-hidden />
                  <span className="welcome-need-text">{need}</span>
                  <span className="welcome-need-tool">{tool} →</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="welcome-step">
          <span className="welcome-num" aria-hidden>3</span>
          <div>
            <strong><Save size={18} aria-hidden /> Todo se guarda solo</strong>
            <p>En este navegador. Para llevarlo a otro equipo, usa <em>Progreso RPG → Exportar respaldo</em>.</p>
          </div>
        </div>

        <div className="welcome-actions">
          <button ref={primaryRef} type="button" className="btn primary" onClick={() => onClose('picker')}>
            Escribir mi lista
          </button>
          <button type="button" className="btn" onClick={() => onClose()}>
            Explorar por mi cuenta
          </button>
        </div>
        <p className="welcome-foot">Puedes volver a ver esta guía en <em>Ayuda</em>.</p>
      </div>
    </div>
  );
};

export default Welcome;
