import React, { useState, useRef, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { cleanLines, RNG } from '../utils/rng';
import { useAudio } from './AudioContext';
import { useNotifications } from './NotificationContext';
import { useFullscreen } from '../hooks/useFullscreen';

const COLOR_VARS = ['--primary', '--secondary', '--good', '--warn', '--error'];

const POINTER_ANGLE = -Math.PI / 2; // 12 o'clock

// Canvas 2D does NOT resolve CSS variables — we read them from the document root.
const readVar = (name, fallback) => {
  const v = getComputedStyle(document.body).getPropertyValue(name).trim();
  return v || fallback;
};

// Texto claro u oscuro según lo claro que sea el gajo (contraste legible en
// cualquier tema). Acepta #rgb, #rrggbb y rgb(...).
const isDark = (color) => {
  let r, g, b;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].split('').map(c => c + c).join('') : hex[1];
    [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
  } else {
    const m = /rgba?\((\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(color);
    if (!m) return false;
    [r, g, b] = m.slice(1, 4).map(Number);
  }
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) < 0.22;
};

const Ruleta = ({ items = [] }) => {
  const { playSFX } = useAudio();
  const { alert } = useNotifications();
  const canvasRef = useRef(null);
  const fsRef = useRef(null);
  const { isFullscreen, toggle: toggleFullscreen } = useFullscreen(fsRef);
  const rotationRef = useRef(0);
  const velocityRef = useRef(0);
  const animRef = useRef(null);
  const lastIdxRef = useRef(0);

  const [options, setOptions] = useState([]);
  const [inputText, setInputText] = useState('');
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState(null);
  const [history, setHistory] = useState([]);

  // Sync from shared pickerItems on first load
  useEffect(() => {
    if (items.length > 0 && options.length === 0) {
      setOptions(items);
      setInputText(items.join('\n'));
    }
  }, [items]); // eslint-disable-line

  const drawWheel = useCallback((rotation) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const size = canvas.width;
    // Las medidas están pensadas para 320 px y se escalan al tamaño real del
    // lienzo (que se dibuja grande para verse nítido en proyector).
    const k = size / 320;
    const cx = size / 2;
    const cy = size / 2;
    const r = cx - 14 * k;
    const opts = options.length > 0 ? options : ['Sin opciones'];
    const n = opts.length;
    const arc = (2 * Math.PI) / n;

    // Resolve theme palette (canvas can't read CSS vars directly)
    const palette = COLOR_VARS.map((v, i) => readVar(v, ['#FF87AB', '#8FD3EC', '#93E2BE', '#FFDE93', '#B9A7F0'][i]));
    const lineCol = readVar('--line', '#5A4750');
    const primaryCol = readVar('--primary', '#FF7EA8');
    const secondaryCol = readVar('--secondary', '#6EC6DC');
    const bgCol = readVar('--bg', '#FFF');
    const textCol = readVar('--text', '#000');

    ctx.clearRect(0, 0, size, size);

    // Outer glow ring
    ctx.beginPath();
    ctx.arc(cx, cy, r + 10 * k, 0, 2 * Math.PI);
    ctx.strokeStyle = secondaryCol;
    ctx.globalAlpha = 0.3;
    ctx.lineWidth = 4 * k;
    ctx.stroke();
    ctx.globalAlpha = 1.0;

    // Draw segments
    opts.forEach((opt, i) => {
      const start = rotation + i * arc;
      const end = start + arc;

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, start, end);
      ctx.closePath();
      const fill = palette[i % palette.length];
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = lineCol;
      ctx.lineWidth = 2 * k;
      ctx.stroke();

      // Etiqueta: en la mitad izquierda se gira media vuelta para que el
      // texto nunca quede de cabeza.
      ctx.save();
      ctx.translate(cx, cy);
      const mid = start + arc / 2;
      const norm = ((mid % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const flip = norm > Math.PI / 2 && norm < (3 * Math.PI) / 2;
      ctx.rotate(flip ? mid + Math.PI : mid);
      ctx.textAlign = flip ? 'left' : 'right';
      const fontSize = Math.max(10, Math.min(16, 120 / n)) * k;
      ctx.font = `700 ${fontSize}px "Outfit Variable", sans-serif`;
      ctx.fillStyle = isDark(fill) ? '#FFFFFF' : (isDark(textCol) ? textCol : '#1A1A1A');
      const maxChars = Math.max(6, Math.floor(180 / n));
      const label = opt.length > maxChars ? opt.slice(0, maxChars - 1) + '…' : opt;
      ctx.fillText(label, flip ? -(r - 10 * k) : r - 10 * k, fontSize / 3);
      ctx.restore();
    });

    // Center hub
    ctx.beginPath();
    ctx.arc(cx, cy, 18 * k, 0, 2 * Math.PI);
    ctx.fillStyle = bgCol;
    ctx.fill();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 3 * k;
    ctx.stroke();

    // Pointer at top (12 o'clock)
    const px = cx + (r + 2 * k) * Math.cos(POINTER_ANGLE);
    const py = cy + (r + 2 * k) * Math.sin(POINTER_ANGLE);
    const pl = 26 * k;
    const angle = POINTER_ANGLE + Math.PI; // points inward
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(
      px + pl * Math.cos(angle - 0.4),
      py + pl * Math.sin(angle - 0.4)
    );
    ctx.lineTo(
      px + pl * Math.cos(angle + 0.4),
      py + pl * Math.sin(angle + 0.4)
    );
    ctx.closePath();
    ctx.fillStyle = primaryCol;
    ctx.fill();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 2 * k;
    ctx.stroke();
  }, [options]);

  useEffect(() => {
    drawWheel(rotationRef.current);
  }, [options, drawWheel]);

  // Redraw when the active theme class on <body> changes
  useEffect(() => {
    const obs = new MutationObserver(() => drawWheel(rotationRef.current));
    obs.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, [drawWheel]);

  const getWinnerIndex = (rotation) => {
    const opts = options.length > 0 ? options : ['Sin opciones'];
    const n = opts.length;
    const arc = (2 * Math.PI) / n;
    // Which segment is under the pointer (POINTER_ANGLE)
    const offset = ((POINTER_ANGLE - rotation) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
    return Math.floor(offset / arc) % n;
  };

  const spin = async () => {
    if (spinning) return;
    if (options.length < 2) {
      return await alert('Faltan opciones', 'Agrega al menos 2 opciones para girar la ruleta.');
    }

    setWinner(null);
    setSpinning(true);
    // Random speed using crypto RNG
    velocityRef.current = 0.22 + (RNG.int(0, 150) / 1000);

    const animate = () => {
      rotationRef.current += velocityRef.current;
      velocityRef.current *= 0.983;
      drawWheel(rotationRef.current);

      if (velocityRef.current > 0.002) {
        // Play click sound when passing segments
        const currentIdx = getWinnerIndex(rotationRef.current);
        if (currentIdx !== lastIdxRef.current) {
          playSFX('click');
          lastIdxRef.current = currentIdx;
        }
        animRef.current = requestAnimationFrame(animate);
      } else {
        const idx = getWinnerIndex(rotationRef.current);
        const won = options[idx];
        setWinner(won);
        setHistory(prev => [won, ...prev].slice(0, 8));
        setSpinning(false);
        playSFX('correct');
        confetti({ particleCount: 100, spread: 70, origin: { x: 0.5, y: 0.35 } });
        if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
      }
    };
    animRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current); }, []);

  const handleTextChange = (e) => {
    setInputText(e.target.value);
    setOptions(cleanLines(e.target.value));
    setWinner(null);
  };

  return (
    <div className="grid">
      <div ref={fsRef} className="card card-main fs-card" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', position: 'relative' }}>
        <div className="row" style={{ width: '100%', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Ruleta de decisiones</h2>
          <button className="btn btn-sm" onClick={toggleFullscreen}>
            {isFullscreen ? <><Minimize2 size={16} aria-hidden /> Salir</> : <><Maximize2 size={16} aria-hidden /> Proyector</>}
          </button>
        </div>
        <p className="muted" style={{ marginBottom: '1rem' }}>Gira la ruleta para elegir un tema, una actividad o un estudiante al azar.</p>

        <canvas
          ref={canvasRef}
          width={720}
          height={720}
          aria-label="Ruleta"
          style={{ cursor: spinning ? 'wait' : 'pointer', width: 'min(100%, 440px)', height: 'auto', aspectRatio: '1' }}
          onClick={spin}
        />

        <div className="divider" style={{ width: '100%', margin: '1rem 0' }} />

        <div className="row" style={{ justifyContent: 'center', width: '100%' }}>
          <button className="btn primary" onClick={spin} disabled={spinning} style={{ flex: 1 }}>
            {spinning ? 'Girando…' : '¡Girar!'}
          </button>
          <button className="btn" onClick={() => setWinner(null)}>
            Limpiar
          </button>
        </div>

        <AnimatePresence>
          {winner && (
            <motion.div
              key="winner-modal"
              initial={{ scale: 0, opacity: 0 }}
              animate={{ scale: [1, 1.2, 1], opacity: 1 }}
              exit={{ scale: 0, opacity: 0 }}
              transition={{ type: "spring", stiffness: 300, damping: 15 }}
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                // motion compone su propio transform (scale): el centrado va en x/y
                // para que no lo pise.
                x: '-50%',
                y: '-50%',
                background: 'var(--bg)',
                color: 'var(--text)',
                padding: '2rem 3rem',
                borderRadius: '30px',
                border: '5px solid var(--primary)',
                boxShadow: '0 0 50px var(--primary)',
                zIndex: 10,
                textAlign: 'center',
                minWidth: 'min(280px, 90vw)',
                maxWidth: 'calc(100vw - 2rem)',
                pointerEvents: 'auto'
              }}
            >
              <div style={{ fontSize: '1rem', fontWeight: 900, textTransform: 'uppercase' }}>¡Eso cuate, el ganador es!</div>
              <div style={{ fontSize: '2.5rem', fontWeight: 900, margin: '10px 0' }}>{winner}</div>
              <button className="btn primary" onClick={() => setWinner(null)}>¡Dale!</button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="card card-quiet">
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ margin: 0 }}>Opciones ({options.length})</h2>
          {/* La ruleta copia la lista del Sorteo sólo al abrirse; si después se
              carga otro grupo, este botón la vuelve a traer. */}
          <button
            className="btn btn-sm"
            disabled={spinning || items.length === 0}
            onClick={() => {
              setOptions(items);
              setInputText(items.join('\n'));
              setWinner(null);
            }}
          >
            Usar lista del Sorteo
          </button>
        </div>
        <label style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>Una opción por línea</label>
        <textarea
          aria-label="Opciones de la ruleta"
          value={inputText}
          onChange={handleTextChange}
          disabled={spinning}
          rows={10}
          placeholder="Escribe las opciones aquí&#10;Opción A&#10;Opción B&#10;Opción C"
          style={{ width: '100%', marginTop: '0.5rem' }}
        />

        {history.length > 0 && (
          <>
            <div className="divider" />
            <h2>Historial</h2>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              {history.map((h, i) => (
                <div
                  key={i}
                  className="smallout"
                  style={{ display: 'flex', justifyContent: 'space-between' }}
                >
                  <span>{h}</span>
                  <span className="muted">#{i + 1}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default Ruleta;
