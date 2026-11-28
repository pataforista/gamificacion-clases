import React, { useState, useRef, useCallback, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { RNG, cleanLines } from '../utils/rng';
import { useNotifications } from './NotificationContext';
import { useAudio } from './AudioContext';
import { usePersistence } from '../hooks/usePersistence';
import { sumarParticipacion } from '../utils/participacion';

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

  // El banco se guarda en el estado persistente: antes se perdía al cambiar
  // de pestaña o recargar.
  const [inputQA, setInputQA] = useState(() => (typeof state.triviaQA === 'string' ? state.triviaQA : DEFAULT_QA_TEXT));
  const [questions, setQuestions] = useState(() => parseQA(inputQA));
  const [seconds, setSeconds] = useState(DEFAULT_SECONDS);
  const [timeLeft, setTimeLeft] = useState(null);
  const [active, setActive] = useState(false);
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
      setActive(false);
      audio.playSFX('buzzer');
      if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
    } else if (timeLeft <= 4) {
      audio.playSFX('tick');
    }
  }, [timeLeft, stopTimer, audio]);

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
      return await alert('Sin preguntas', 'Agrega preguntas en el formato: pregunta|respuesta (una por línea).');
    }

    stopTimer();
    setShowAnswer(false);
    setActive(true);

    // Pick a question via balanced bag (no repeats until all seen)
    const qKey = RNG.keyFromItems('trivia-q', questions.map(q => q.q));
    const qIdx = RNG.pickBalancedIndex(questions.length, qKey);
    setCurrentQ(questions[qIdx]);

    // Pick a student via balanced bag too
    if (pickerItems.length > 0) {
      const sKey = RNG.keyFromItems('trivia-student', pickerItems);
      const sIdx = RNG.pickBalancedIndex(pickerItems.length, sKey);
      setStudent(pickerItems[sIdx]);
    } else {
      setStudent(null);
    }

    startTimer(seconds);
    audio.playSFX('click');
    if (navigator.vibrate) navigator.vibrate(80);
  };

  const handleCorrect = () => {
    stopTimer();
    setActive(false);
    setShowAnswer(true);
    setScore(s => ({ ...s, correct: s.correct + 1 }));
    if (student) updateState(prev => ({ participacion: sumarParticipacion(prev.participacion, student, 'aciertos') }));
    confetti({ particleCount: 80, spread: 50, origin: { x: 0.5, y: 0.4 } });
    if (navigator.vibrate) navigator.vibrate([60, 30, 60]);
    audio.playSFX('correct');
    notify(RNG.getFlavor('correct'), 'achievement', '✅');
  };

  const handleWrong = () => {
    stopTimer();
    setActive(false);
    setShowAnswer(true);
    setScore(s => ({ ...s, wrong: s.wrong + 1 }));
    if (student) updateState(prev => ({ participacion: sumarParticipacion(prev.participacion, student, 'fallos') }));
    if (navigator.vibrate) navigator.vibrate([200]);
    audio.playSFX('incorrect');
    notify(RNG.getFlavor('wrong'), 'xp', '❌');
  };

  const resetAll = () => {
    stopTimer();
    setActive(false);
    setCurrentQ(null);
    setStudent(null);
    setShowAnswer(false);
    setTimeLeft(null);
    setScore({ correct: 0, wrong: 0 });
  };

  const handleQAChange = (e) => {
    setInputQA(e.target.value);
    setQuestions(parseQA(e.target.value));
    updateState({ triviaQA: e.target.value });
  };

  const timerPct = timeLeft != null && seconds > 0 ? (timeLeft / seconds) * 100 : 100;
  const timerColor =
    timerPct > 50 ? 'var(--secondary)' :
    timerPct > 25 ? 'var(--warn)' :
    'var(--primary)';

  const total = score.correct + score.wrong;

  return (
    <div className="grid">
      {/* Left: active question */}
      <div className="card card-main" style={{ display: 'flex', flexDirection: 'column' }}>
        <h2>Trivia relámpago</h2>
        <p className="muted" style={{ marginBottom: '1rem' }}>Desafío de preguntas rápidas con temporizador para dinamizar la participación individual.</p>

        {/* Score bar */}
        <div className="row" style={{ marginBottom: '1rem', gap: '0.5rem' }}>
          <span className="pill" style={{ borderColor: 'var(--good)', color: 'var(--text)', background: 'transparent', fontWeight: 700 }}>
            ✓ {score.correct}
          </span>
          <span className="pill" style={{ borderColor: 'var(--primary)', color: 'var(--text)', background: 'transparent', fontWeight: 700 }}>
            ✗ {score.wrong}
          </span>
          {total > 0 && (
            <span className="muted" style={{ fontSize: '0.8rem' }}>
              {Math.round((score.correct / total) * 100)}% correctas
            </span>
          )}
        </div>

        {/* Timer bar */}
        {timeLeft != null && (
          <div style={{ marginBottom: '1rem' }}>
            <div className="health-container" style={{ borderColor: timerColor }}>
              <div
                className="health-bar"
                style={{
                  width: `${timerPct}%`,
                  background: `linear-gradient(90deg, ${timerColor}, ${timerColor})`,
                  boxShadow: `0 0 10px ${timerColor}`,
                  transition: 'width 0.9s linear, background 0.5s ease',
                }}
              />
              <div className="health-text" style={{ color: timerPct < 30 ? '#000' : 'white' }}>
                {timeLeft}s
              </div>
            </div>
          </div>
        )}

        {/* Question display */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {currentQ ? (
            <>
              {student && (
                <div
                  className="pill"
                  style={{
                    display: 'inline-block',
                    alignSelf: 'flex-start',
                    borderColor: 'var(--warn)',
                    color: 'var(--text)',
                    background: 'transparent',
                    fontSize: '0.9rem',
                    padding: '0.3rem 0.8rem',
                    fontWeight: 700,
                  }}
                >
                  👤 {student}
                </div>
              )}

              <div className="exam-question">
                {currentQ.q}
              </div>

              {showAnswer ? (
                <div
                  className="smallout correct"
                  style={{
                    fontSize: '1.1rem',
                    textAlign: 'center',
                    padding: '1rem',
                  }}
                >
                  ✅ {currentQ.a}
                </div>
              ) : active ? (
                <div className="row" style={{ justifyContent: 'center' }}>
                  <button className="btn good" onClick={handleCorrect} style={{ flex: 1, padding: '0.8rem' }}>
                    ✓ Correcto
                  </button>
                  <button className="btn danger" onClick={handleWrong} style={{ flex: 1, padding: '0.8rem' }}>
                    ✗ Incorrecto
                  </button>
                  <button className="btn" onClick={() => { setShowAnswer(true); stopTimer(); setActive(false); }}>
                    Ver respuesta
                  </button>
                </div>
              ) : (
                <div className="row" style={{ justifyContent: 'center' }}>
                  <button className="btn good" onClick={handleCorrect} style={{ flex: 1 }}>
                    ✓ Correcto
                  </button>
                  <button className="btn danger" onClick={handleWrong} style={{ flex: 1 }}>
                    ✗ Incorrecto
                  </button>
                </div>
              )}
            </>
          ) : (
            <div
              className="smallout"
              style={{ textAlign: 'center', padding: '2rem', fontSize: '1rem' }}
            >
              Pulsa "Nueva pregunta" para comenzar
            </div>
          )}
        </div>

        <div className="divider" />

        <div className="row" style={{ justifyContent: 'center' }}>
          <button
            className="btn primary"
            onClick={pickQuestion}
            style={{ flex: 1, padding: '0.8rem' }}
          >
            Nueva pregunta
          </button>
          <button className="btn" onClick={resetAll}>Reiniciar</button>
        </div>

        {/* Timer setting */}
        <div className="row" style={{ marginTop: '0.75rem', alignItems: 'center' }}>
          <span className="muted" style={{ fontSize: '0.8rem' }}>Tiempo:</span>
          {[15, 30, 45, 60].map(s => (
            <button
              key={s}
              className={`btn${seconds === s ? ' primary' : ''}`}
              style={{ padding: '0.3rem 0.6rem', fontSize: '0.8rem' }}
              onClick={() => setSeconds(s)}
            >
              {s}s
            </button>
          ))}
        </div>
      </div>

      {/* Right: question bank editor */}
      <div className="card card-quiet">
        <h2>Banco de preguntas ({questions.length})</h2>
        <p className="muted" style={{ marginBottom: '1rem' }}>Gestiona el contenido del juego editando la lista de preguntas y respuestas.</p>
        <div className="smallout" style={{ marginBottom: '0.75rem' }}>
          Formato: <code style={{ color: 'var(--text)', fontWeight: 700 }}>pregunta|respuesta</code> (una por línea)
        </div>
        <textarea
          aria-label="Banco de preguntas"
          value={inputQA}
          onChange={handleQAChange}
          rows={14}
          style={{ width: '100%', fontFamily: 'monospace', fontSize: '0.8rem' }}
          placeholder="¿Cuál es el hueso más largo?|Fémur&#10;¿Cuántos pares craneales hay?|12"
        />

        {questions.length > 0 && (
          <>
            <div className="divider" />
            <h2>Vista previa</h2>
            <div
              role="region"
              aria-label="Vista previa de preguntas"
              tabIndex={0}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', maxHeight: '200px', overflowY: 'auto' }}
            >
              {questions.map((q, i) => (
                <div key={i} className="smallout" style={{ display: 'flex', gap: '0.5rem' }}>
                  <span style={{ color: 'var(--muted)', minWidth: '1.5rem' }}>{i + 1}.</span>
                  <div>
                    <div style={{ color: 'var(--text)', fontSize: '0.8rem' }}>{q.q}</div>
                    <div style={{ color: 'var(--good)', fontSize: '0.75rem' }}>→ {q.a}</div>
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
