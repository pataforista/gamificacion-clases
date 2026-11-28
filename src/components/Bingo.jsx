import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import confetti from 'canvas-confetti';
import { RNG } from '../utils/rng';
import { useAudio } from './AudioContext';
import { useFullscreen } from '../hooks/useFullscreen';

const RANGES = [20, 30, 50, 75, 90];

const Bingo = () => {
  const { playSFX } = useAudio();
  const [maxNum, setMaxNum] = useState(30);
  const [called, setCalled] = useState([]);
  const [current, setCurrent] = useState(null);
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
        setCalled(prev => [...prev, chosen]);
        setRolling(false);
        playSFX('boing');

        if (navigator.vibrate) navigator.vibrate(120);
        if (finalPool.length === 1) {
          // Last number!
          confetti({ particleCount: 200, spread: 80, origin: { x: 0.5, y: 0.4 } });
        }
      }
    }, 70);
  }, [done, called, maxNum, playSFX]);

  // Al cambiar de pestaña a mitad de una extracción, detener la animación.
  useEffect(() => () => clearInterval(timerRef.current), []);

  const reset = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setCalled([]);
    setCurrent(null);
    setRolling(false);
  };

  const calledSorted = [...called].sort((a, b) => a - b);

  return (
    <div className="grid">
      {/* Left: caller panel */}
      <div ref={fsRef} className="card card-main fs-card" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Bingo — Cantador</h2>
          <button className="btn btn-sm" onClick={toggleFullscreen}>
            {isFullscreen ? <><Minimize2 size={16} aria-hidden /> Salir</> : <><Maximize2 size={16} aria-hidden /> Proyector</>}
          </button>
        </div>
        <p className="muted" style={{ marginBottom: '1rem' }}>Genera números al azar sin repeticiones para dinámicas de bingo en clase.</p>

        <div className="row" style={{ marginBottom: '1rem' }}>
          <span style={{ color: 'var(--muted)', fontSize: '0.9rem' }}>Rango:</span>
          {RANGES.map(r => (
            <button
              key={r}
              className={`btn${maxNum === r ? ' primary' : ''}`}
              style={{ padding: '0.4rem 0.8rem', fontSize: '0.85rem' }}
              onClick={() => { reset(); setMaxNum(r); }}
            >
              1–{r}
            </button>
          ))}
        </div>

        <div className="divider" />

        <div
          style={{
            flex: 1,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '160px',
          }}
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
              className="mono bingo-number"
              style={{
                fontSize: 'clamp(5rem, 18vw, 8rem)',
                fontWeight: 900,
                color: rolling ? 'var(--primary)' : (current ? 'var(--secondary)' : 'var(--muted)'),
                textShadow: 'none',
                userSelect: 'none',
              }}
            >
              {current ?? '—'}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="divider" />

        <div className="row" style={{ justifyContent: 'center' }}>
          <button
            className="btn primary"
            onClick={draw}
            disabled={rolling || done}
            style={{ flex: 1, padding: '0.8rem' }}
          >
            {done ? '¡Todos sacados!' : rolling ? 'Sacando…' : 'Sacar número'}
          </button>
          <button className="btn danger" onClick={reset}>
            Reiniciar
          </button>
        </div>

        <div
          className="smallout"
          style={{ marginTop: '1rem', textAlign: 'center' }}
        >
          {called.length} de {maxNum} números sacados &nbsp;·&nbsp;
          <span style={{ color: 'var(--text)', fontWeight: 700 }}>{remaining.length} restantes</span>
        </div>

        {/* Progress bar */}
        <div className="health-container" style={{ marginTop: '0.75rem' }}>
          <div
            className="health-bar"
            style={{ width: `${(called.length / maxNum) * 100}%` }}
          />
          <div className="health-text">
            {Math.round((called.length / maxNum) * 100)}%
          </div>
        </div>
      </div>

      {/* Right: number grid */}
      <div className="card">
        <h2>Números cantados</h2>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))',
            gap: '0.4rem',
            maxHeight: '480px',
            overflowY: 'auto',
          }}
        >
          {Array.from({ length: maxNum }, (_, i) => i + 1).map(n => {
            const isCalled = called.includes(n);
            const isCurrent = n === current;
            return (
              <div
                key={n}
                style={{
                  aspectRatio: '1',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: maxNum > 50 ? '0.75rem' : '0.9rem',
                  // Texto siempre en tinta sobre papel, o en el color de acento
                  // sobre su propio fondo: así el contraste no depende del tema.
                  background: isCurrent
                    ? 'var(--primary)'
                    : isCalled ? 'var(--bg-secondary)' : 'var(--bg-tint)',
                  color: isCurrent ? 'var(--on-primary)' : 'var(--text)',
                  border: isCurrent ? '3px solid var(--warn)' : isCalled ? '3px solid var(--secondary)' : '2px solid var(--line)',
                  boxShadow: isCurrent
                    ? '0 0 15px var(--warn)'
                    : 'none',
                  transition: 'all 0.25s ease',
                  userSelect: 'none',
                }}
              >
                {n}
              </div>
            );
          })}
        </div>

        {calledSorted.length > 0 && (
          <>
            <div className="divider" />
            <div className="smallout" style={{ lineHeight: '1.8' }}>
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
