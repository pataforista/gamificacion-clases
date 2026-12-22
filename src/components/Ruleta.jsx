import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import confetti from 'canvas-confetti';
import { motion, AnimatePresence } from 'motion/react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { cleanLines, RNG } from '../utils/rng';
import { useAudio } from './AudioContext';
import { useNotifications } from './NotificationContext';
import { usePersistence } from '../hooks/usePersistence';
import { useFullscreen } from '../hooks/useFullscreen';

const COLOR_VARS = ['--primary', '--secondary', '--good', '--warn', '--error'];

const TAU = 2 * Math.PI;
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
  const animRef = useRef(null);
  const lastIdxRef = useRef(0);

  const { state, updateState } = usePersistence();
  // Opciones propias (se recuerdan) o, si no hay, la lista del grupo tal como
  // estaba al abrir la ruleta.
  const [listaInicial, setListaInicial] = useState(items);
  const inputText = state.ruletaTexto ?? listaInicial.join('\n');
  const options = useMemo(() => cleanLines(inputText), [inputText]);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState(null);
  const [history, setHistory] = useState([]);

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

    // Primero se elige al ganador con el generador criptográfico y después se
    // calcula el giro que lo deja bajo la aguja: todas las opciones tienen la
    // misma probabilidad y el giro dura igual en cualquier pantalla.
    const n = options.length;
    const arc = TAU / n;
    const idx = RNG.int(0, n - 1);
    const dentro = 0.12 + RNG.float() * 0.76; // lejos del borde: no hay dudas de quién ganó
    const inicio = rotationRef.current % TAU;
    const meta = POINTER_ANGLE - (idx + dentro) * arc;
    const calmado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const vueltas = calmado ? 0 : RNG.int(5, 7);
    const recorrido = (((meta - inicio) % TAU) + TAU) % TAU + vueltas * TAU;
    const duracion = calmado ? 600 : 4500;
    const t0 = performance.now();

    const animate = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / duracion));
      rotationRef.current = inicio + recorrido * (1 - (1 - p) ** 3);
      drawWheel(rotationRef.current);
      if (p < 1) {
        const bajoAguja = getWinnerIndex(rotationRef.current);
        if (bajoAguja !== lastIdxRef.current) {
          playSFX('click');
          lastIdxRef.current = bajoAguja;
        }
        animRef.current = requestAnimationFrame(animate);
        return;
      }
      const won = options[idx];
      setWinner({ texto: won, idx });
      setHistory(prev => [won, ...prev].slice(0, 8));
      setSpinning(false);
      playSFX('correct');
      if (!calmado) confetti({ particleCount: 100, spread: 70, origin: { x: 0.5, y: 0.35 } });
      if (navigator.vibrate) navigator.vibrate([80, 40, 80]);
    };
    animRef.current = requestAnimationFrame(animate);
  };

  useEffect(() => () => { if (animRef.current) cancelAnimationFrame(animRef.current); }, []);

  const handleTextChange = (e) => {
    updateState({ ruletaTexto: e.target.value });
    setWinner(null);
  };

  const quitarGanador = () => {
    updateState({ ruletaTexto: options.filter((_, i) => i !== winner.idx).join('\n') });
    setWinner(null);
  };

  return (
    <div className="grid">
      <div ref={fsRef} className="card card-main fs-card ruleta-1" >
        <div className="row ruleta-2" >
          <h2 className="compartido-5" >Ruleta</h2>
          <button className="btn btn-sm" onClick={toggleFullscreen}>
            {isFullscreen ? <><Minimize2 size={16} aria-hidden /> Salir</> : <><Maximize2 size={16} aria-hidden /> Proyector</>}
          </button>
        </div>
        <canvas
          ref={canvasRef}
          className={`wheel${spinning ? ' is-spinning' : ''}`}
          width={720}
          height={720}
          aria-label="Ruleta"
          onClick={spin}
        />

        <div className="divider ruleta-3"  />

        <div className="row ruleta-4" >
          <button className="btn primary compartido-11" onClick={spin} disabled={spinning} >
            {spinning ? 'Girando…' : '¡Girar!'}
          </button>
        </div>

        <AnimatePresence>
          {winner && (
            <motion.div
              key="winner-modal"
              // Centrado con motion (x/y), para que la animación de escala no lo pise.
              initial={{ scale: 0, opacity: 0, x: '-50%', y: '-50%' }}
              animate={{ scale: [1, 1.2, 1], opacity: 1, x: '-50%', y: '-50%' }}
              exit={{ scale: 0, opacity: 0, x: '-50%', y: '-50%' }}
              transition={{ type: "spring", stiffness: 300, damping: 15 }}
              className="winner-modal"
              role="status"
            >
              <div className="ruleta-5" >¡El ganador es!</div>
              <div className="ruleta-6" >{winner.texto}</div>
              <div className="row compartido-7">
                <button className="btn" onClick={quitarGanador} disabled={options.length <= 1}>Quitar de la ruleta</button>
                <button className="btn primary" autoFocus onClick={() => setWinner(null)}>¡Listo!</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="card card-quiet">
        <div className="row compartido-4" >
          <h2 className="compartido-5" >Opciones ({options.length})</h2>
          {/* La ruleta copia la lista del grupo sólo al abrirse; si después se
              carga otro grupo, este botón la vuelve a traer. */}
          <button
            className="btn btn-sm"
            disabled={spinning || items.length === 0}
            onClick={() => {
              setListaInicial(items);
              updateState({ ruletaTexto: null });
              setWinner(null);
            }}
          >
            Usar mi grupo
          </button>
        </div>
        <label className="ruleta-7">Una por línea: temas, retos o nombres. Se guardan solas.</label>
        <textarea
          aria-label="Opciones de la ruleta"
          value={inputText}
          onChange={handleTextChange}
          disabled={spinning}
          rows={10}
          placeholder="Escribe las opciones aquí&#10;Opción A&#10;Opción B&#10;Opción C" className="ruleta-8" 
        />

        {history.length > 0 && (
          <>
            <div className="divider" />
            <h2>Historial</h2>
            <div className="compartido-21" >
              {history.map((h, i) => (
                <div
                  key={i}
                  className="smallout ruleta-9"
                  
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
