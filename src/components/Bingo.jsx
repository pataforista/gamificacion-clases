import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { RNG } from '../utils/rng';
import { useAudio } from './AudioContext';
import { useFullscreen } from '../hooks/useFullscreen';
import { usePersistence, RANGOS_BINGO } from '../hooks/usePersistence';
import { useNotifications } from './NotificationContext';

const Bingo = () => {
  const { playSFX } = useAudio();
  const { confirm } = useNotifications();
  const { state, updateState } = usePersistence();
  // La partida se guarda: recargar por accidente no obliga a empezar de nuevo.
  const { max: maxNum, sacados: called } = state.bingo;
  const [current, setCurrent] = useState(called.at(-1) ?? null);
  const [rolling, setRolling] = useState(false);
  const timerRef = useRef(null);
  const fsRef = useRef(null);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen(fsRef);

  const remaining = Array.from({ length: maxNum }, (_, i) => i + 1).filter(n => !called.includes(n));
  const done = remaining.length === 0;

  const draw = useCallback(() => {
    if (timerRef.current || done) return;

    setRolling(true);
    let ticks = 0;
    const total = 12;
    const calledSet = new Set(called);

    timerRef.current = setInterval(() => {
      // Show random flicker during animation
      const pool = Array.from({ length: maxNum }, (_, i) => i + 1).filter(n => !calledSet.has(n));
      if (pool.length === 0) { 
        clearInterval(timerRef.current); 
        timerRef.current = null; 
        setRolling(false); 
        return; 
      }
      setCurrent(pool[RNG.int(0, pool.length - 1)]);
      ticks++;

      if (ticks >= total) {
        clearInterval(timerRef.current);
        timerRef.current = null;
        // Final pick
        const finalPool = Array.from({ length: maxNum }, (_, i) => i + 1).filter(n => !calledSet.has(n));
        const chosen = finalPool[RNG.int(0, finalPool.length - 1)];
        setCurrent(chosen);
        updateState(prev => ({ bingo: { ...prev.bingo, sacados: [...prev.bingo.sacados, chosen] } }));
        setRolling(false);
        playSFX('boing');

        if (navigator.vibrate) navigator.vibrate(120);
        if (finalPool.length === 1) {
          // Last number!
          confetti({ particleCount: 200, spread: 80, origin: { x: 0.5, y: 0.4 } });
        }
      }
    }, 70);
  }, [done, called, maxNum, playSFX, updateState]);

  // Al cambiar de pestaña a mitad de una extracción, detener la animación.
  useEffect(() => () => clearInterval(timerRef.current), []);

  const reset = async (nuevoMax = maxNum) => {
    if (called.length > 0 && !(await confirm(
      'Empezar otra partida',
      `Se borrarán los ${called.length} números que ya salieron.`,
      'Empezar de nuevo',
    ))) return;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    updateState({ bingo: { max: nuevoMax, sacados: [] } });
    setCurrent(null);
    setRolling(false);
  };

  const calledSorted = [...called].sort((a, b) => a - b);

  return (
    <div className="grid">
      {/* Left: caller panel */}
      <div ref={fsRef} className="card card-main fs-card compartido-3" >
        <div className="row compartido-4" >
          <h2 className="compartido-5" >Cantador</h2>
          <button className="btn btn-sm" onClick={toggleFullscreen}>
            {isFullscreen ? <><Minimize2 size={16} aria-hidden /> Salir</> : <><Maximize2 size={16} aria-hidden /> Proyector</>}
          </button>
        </div>
        <div className="row range-row compartido-6" >
          <span className="bingo-1" >Números:</span>
          {RANGOS_BINGO.map(r => (
            <button
              key={r}
              className={`btn range-btn${maxNum === r ? ' selected' : ''}`}
              aria-pressed={maxNum === r}
              disabled={rolling}
              onClick={() => { if (r !== maxNum) reset(r); }}
            >
              1–{r}
            </button>
          ))}
        </div>

        <div className="divider" />

        <div className="bingo-2" 
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={current || 'none'}
              initial={{ scale: 0.5, opacity: 0, rotate: rolling ? -10 : 0 }}
              animate={{ 
                scale: rolling ? [1, 1.1, 1] : 1, 
                opacity: 1, 
                rotate: rolling ? [0, 5, -5, 0] : 0 
              }}
              transition={{ 
                duration: rolling ? 0.2 : 0.5, 
                type: "spring",
                repeat: rolling ? Infinity : 0
              }}
              className={`mono bingo-number${rolling ? ' is-rolling' : current ? ' is-current' : ''}`}
            >
              {current ?? '—'}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="divider" />

        <div className="row compartido-7" >
          <button
            className="btn primary compartido-8"
            onClick={draw}
            disabled={rolling || done}
            
          >
            {done ? '¡Todos sacados!' : rolling ? 'Sacando…' : 'Sacar número'}
          </button>
          <button className="btn danger" onClick={() => reset()} disabled={called.length === 0 || rolling}>
            Reiniciar
          </button>
        </div>

        <div
          className="smallout bingo-3"
          
        >
          {called.length} de {maxNum} números sacados &nbsp;·&nbsp;
          <span className="compartido-9" >{remaining.length} restantes</span>
        </div>

        {/* Progress bar */}
        <div className="health-container compartido-10" >
          <div
            className={`health-bar pct-${Math.round((called.length / maxNum) * 100)}`}
          />
          <div className="health-text">
            {Math.round((called.length / maxNum) * 100)}%
          </div>
        </div>
      </div>

      {/* Right: number grid */}
      <div className="card">
        <h2>Números cantados</h2>
        <div className="bingo-4" 
        >
          {Array.from({ length: maxNum }, (_, i) => i + 1).map(n => {
            const isCalled = called.includes(n);
            const isCurrent = n === current;
            return (
              <div
                key={n}
                className={`bingo-cell${isCurrent ? ' is-current' : isCalled ? ' is-called' : ''}${maxNum > 50 ? ' is-wide' : ''}`}
              >
                {n}
              </div>
            );
          })}
        </div>

        {calledSorted.length > 0 && (
          <>
            <div className="divider" />
            <div className="smallout bingo-5" >
              <span className="muted">Orden de salida: </span>
              {called.join(' · ')}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Bingo;
