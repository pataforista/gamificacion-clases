import React, { useState, useRef, useCallback, useEffect, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { Play, Eye, RotateCcw } from 'lucide-react';
import { RNG, RONDA_TURNOS, cleanLines } from '../utils/rng';
import { useNotifications } from './NotificationContext';
import { useAudio } from './AudioContext';
import { usePersistence } from '../hooks/usePersistence';
import { anotar } from '../utils/participacion';

const DEFAULT_QUESTIONS = [
  { q: '¿Cuál es el hueso más largo del cuerpo humano?', a: 'Fémur' },
  { q: '¿Cuántos pares de nervios craneales existen?', a: '12' },
  { q: '¿Qué estructura conecta el músculo al hueso?', a: 'Tendón' },
  { q: '¿Cuál es el valor normal de presión arterial sistólica?', a: '120 mmHg' },
  { q: '¿Qué enzima digiere las proteínas en el estómago?', a: 'Pepsina' },
];

const DEFAULT_SECONDS = 30;
const DEFAULT_QA_TEXT = DEFAULT_QUESTIONS.map(q => `${q.q}|${q.a}`).join('\n');

const parseQA = (text) => cleanLines(text)
  .map(line => {
    const sep = line.indexOf('|');
    if (sep === -1) return null;
    const q = line.slice(0, sep).trim();
    const a = line.slice(sep + 1).trim();
    return q && a ? { q, a } : null;
  })
  .filter(Boolean);

const Trivia = ({ pickerItems = [], isActive = true }) => {
  const { alert, notify } = useNotifications();
  const audio = useAudio();
  const { state, updateState } = usePersistence();
  const { playSFX } = audio;

  // El banco vive en el estado persistente (así un respaldo importado se ve al
  // momento); null significa «las preguntas de ejemplo».
  const inputQA = state.triviaQA ?? DEFAULT_QA_TEXT;
  const questions = useMemo(() => parseQA(inputQA), [inputQA]);
  const ignoradas = cleanLines(inputQA).length - questions.length;
  const [seconds, setSeconds] = useState(DEFAULT_SECONDS);
  const [timeLeft, setTimeLeft] = useState(null);
  const [roundSecs, setRoundSecs] = useState(DEFAULT_SECONDS); // tiempo de la pregunta en curso
  const [graded, setGraded] = useState(null); // null | 'ok' | 'mal'
  const [currentQ, setCurrentQ] = useState(null);
  const [student, setStudent] = useState(null);
  const [showAnswer, setShowAnswer] = useState(false);
  const [score, setScore] = useState({ correct: 0, wrong: 0 });

  const timerRef = useRef(null);

  const stopTimer = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;
  }, []);

  const startTimer = useCallback((secs) => {
    stopTimer();
    setTimeLeft(secs);
    timerRef.current = setInterval(() => {
      setTimeLeft(prev => Math.max(0, prev - 1));
    }, 1000);
  }, [stopTimer]);

  // Efectos del temporizador fuera del updater (los updaters deben ser puros;
  // en StrictMode se ejecutan dos veces y el buzzer sonaba doble).
  useEffect(() => {
    if (timeLeft == null || !timerRef.current) return;
    if (timeLeft === 0) {
      stopTimer();
      playSFX('buzzer');
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } else if (timeLeft <= 4) {
      playSFX('tick');
    }
  }, [timeLeft, stopTimer, playSFX]);

  useEffect(() => () => stopTimer(), [stopTimer]);

  // El módulo sigue montado al cambiar de pestaña: el reloj se pausa mientras
  // no se ve (para que no suene el zumbido en otra pantalla) y sigue al volver.
  const pausedRef = useRef(false);
  useEffect(() => {
    if (!isActive && timerRef.current) {
      stopTimer();
      pausedRef.current = true;
    } else if (isActive && pausedRef.current) {
      pausedRef.current = false;
      timerRef.current = setInterval(() => {
        setTimeLeft(prev => Math.max(0, prev - 1));
      }, 1000);
    }
  }, [isActive, stopTimer]);

  const pickQuestion = async () => {
    if (questions.length === 0) {
      return await alert('Sin preguntas', 'Agrega preguntas en el banco: pregunta | respuesta, una por línea.');
    }

    stopTimer();
    setShowAnswer(false);
    setGraded(null);

    // Pick a question via balanced bag (no repeats until all seen)
    const qKey = RNG.keyFromItems('trivia-q', questions.map(q => q.q));
    const qIdx = RNG.pickBalancedIndex(questions.length, qKey);
    setCurrentQ(questions[qIdx]);

    // El alumno sale de la misma ronda que Sorteo y Clase en vivo.
    const alumno = RNG.pickFair(pickerItems, RONDA_TURNOS);
    setStudent(alumno);
    updateState(anotar(alumno, 'salidas'));

    setRoundSecs(seconds);
    startTimer(seconds);
    playSFX('click');
    if (navigator.vibrate) navigator.vibrate(80);
  };

  const calificar = (bien) => {
    stopTimer();
    setShowAnswer(true);
    setGraded(bien ? 'ok' : 'mal');
    setScore(s => (bien ? { ...s, correct: s.correct + 1 } : { ...s, wrong: s.wrong + 1 }));
    updateState(anotar(student, bien ? 'aciertos' : 'fallos'));
    playSFX(bien ? 'correct' : 'incorrect');
    if (navigator.vibrate) navigator.vibrate(bien ? [60, 30, 60] : [200]);
    if (bien) confetti({ particleCount: 80, spread: 50, origin: { x: 0.5, y: 0.4 } });
    notify(RNG.getFlavor(bien ? 'correct' : 'wrong'), 'result', bien ? '✅' : '❌');
  };

  const verRespuesta = () => {
    stopTimer();
    setShowAnswer(true);
  };

  const resetAll = () => {
    stopTimer();
    setCurrentQ(null);
    setStudent(null);
    setShowAnswer(false);
    setTimeLeft(null);
    setGraded(null);
    setScore({ correct: 0, wrong: 0 });
  };

  const timerPct = timeLeft != null ? Math.min(100, (timeLeft / roundSecs) * 100) : 100;
  const nivel = timerPct > 50 ? 'hi' : timerPct > 25 ? 'mid' : 'lo';
  const total = score.correct + score.wrong;

  return (
    <div className="grid">
      {/* Left: active question */}
      <div className="card card-main compartido-3">
        <div className="card-head">
          <h2>Pregunta en juego</h2>
          <div className="row trivia-score" aria-label="Marcador">
            <span className="pill trivia-2">✓ {score.correct}</span>
            <span className="pill trivia-3">✗ {score.wrong}</span>
            {total > 0 && <span className="muted">{Math.round((score.correct / total) * 100)}% correctas</span>}
          </div>
        </div>

        {timeLeft != null && !graded && (
          <div className={`health-container compartido-6 tier-${nivel}`}>
            <div className={`health-bar w-${Math.round(timerPct)}`} />
            <div className="health-text"><span className="health-value">{timeLeft === 0 ? '¡Tiempo!' : `${timeLeft} s`}</span></div>
          </div>
        )}

        <div className="trivia-4">
          {currentQ ? (
            <>
              {student && <div className="trivia-student">Responde: <strong>{student}</strong></div>}
              <div className="trivia-question">{currentQ.q}</div>
              {showAnswer && <div className="smallout correct trivia-6">{currentQ.a}</div>}
              {!graded && (
                <div className="row compartido-7">
                  {!showAnswer && (
                    <button className="btn compartido-8" onClick={verRespuesta}><Eye size={16} aria-hidden /> Ver respuesta</button>
                  )}
                  <button className="btn good compartido-8" onClick={() => calificar(true)}>✓ Correcto</button>
                  <button className="btn danger compartido-8" onClick={() => calificar(false)}>✗ Incorrecto</button>
                </div>
              )}
            </>
          ) : (
            <div className="smallout trivia-7">Elige el tiempo y pulsa «Nueva pregunta».</div>
          )}
        </div>

        <div className="divider" />

        <div className="row">
          <span className="muted">Tiempo por pregunta:</span>
          <div className="seg" role="group" aria-label="Tiempo por pregunta">
            {[15, 30, 45, 60].map(s => (
              <button key={s} type="button" aria-pressed={seconds === s} onClick={() => setSeconds(s)}>{s} s</button>
            ))}
          </div>
        </div>
        <div className="row card-actions">
          <button className={`btn compartido-8${currentQ && !graded ? '' : ' primary'}`} onClick={pickQuestion}>
            <Play size={16} aria-hidden /> Nueva pregunta
          </button>
          <button className="btn" onClick={resetAll} disabled={!currentQ && total === 0}><RotateCcw size={16} aria-hidden /> Reiniciar marcador</button>
        </div>
      </div>

      {/* Right: question bank editor */}
      <div className="card card-quiet">
        <h2>Banco de preguntas ({questions.length})</h2>
        <label htmlFor="trivia-banco">Una por línea: <code className="compartido-9">pregunta | respuesta</code></label>
        <textarea
          id="trivia-banco"
          aria-label="Banco de preguntas"
          value={inputQA}
          onChange={(e) => updateState({ triviaQA: e.target.value })}
          rows={14}
          className="trivia-9"
          placeholder={'¿Cuál es el hueso más largo? | Fémur\n¿Cuántos pares craneales hay? | 12'}
        />
        {ignoradas > 0 && (
          <p className="field-warn" role="status">
            {ignoradas} línea(s) no se usan: les falta el «|» entre pregunta y respuesta.
          </p>
        )}

        {questions.length > 0 && (
          <>
            <div className="divider" />
            <h3>Así se leen</h3>
            <div
              role="region"
              aria-label="Vista previa de preguntas"
              tabIndex={0} className="trivia-10" 
            >
              {questions.map((q, i) => (
                <div key={i} className="smallout trivia-11" >
                  <span className="trivia-12" >{i + 1}.</span>
                  <div>
                    <div className="trivia-13" >{q.q}</div>
                    <div className="trivia-14" >→ {q.a}</div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Trivia;
