import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { usePersistence } from '../hooks/usePersistence';
import { useAudio } from './AudioContext';

// Temporizador de silencio («código rojo»). Es el único dueño de la cuenta, la
// música y el aviso final, sin importar si se inició con un botón o con la tecla R.
const RedCode = () => {
  const { state, updateState } = usePersistence();
  const { play, stop, playSFX } = useAudio();
  const { isRedCodeActive: activo, redCodeEndTime: fin, sonidoSilencio: conSonido } = state;
  const [ahora, setAhora] = useState(() => Date.now());
  const [host, setHost] = useState(() => document.body);
  const cerrarRef = useRef(null);

  useEffect(() => {
    if (!activo || !fin) return undefined;
    const tick = () => {
      setAhora(Date.now());
      if (Date.now() >= fin) {
        updateState({ isRedCodeActive: false, redCodeEndTime: null });
        if (conSonido) playSFX('buzzer');
        if (navigator.vibrate) navigator.vibrate([400, 200, 400]);
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [activo, fin, conSonido, playSFX, updateState]);

  useEffect(() => {
    if (!activo || !conSonido) return undefined;
    play('thinking');
    return stop;
  }, [activo, conSonido, play, stop]);

  // Dentro de una herramienta en modo proyector, la capa cuelga de ella: en
  // pantalla completa lo demás no se pinta.
  useEffect(() => {
    if (!activo) return undefined;
    const elegir = () => {
      const el = document.fullscreenElement;
      setHost(el && el !== document.documentElement ? el : document.body);
    };
    elegir();
    document.addEventListener('fullscreenchange', elegir);
    return () => document.removeEventListener('fullscreenchange', elegir);
  }, [activo]);

  useEffect(() => {
    if (!activo) return undefined;
    cerrarRef.current?.focus();
    const onKey = (e) => {
      if (e.key === 'Escape') updateState({ isRedCodeActive: false, redCodeEndTime: null });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activo, host, updateState]);

  const restante = fin ? Math.max(0, Math.ceil((fin - ahora) / 1000)) : 0;
  const texto = restante >= 60
    ? `${Math.floor(restante / 60)}:${String(restante % 60).padStart(2, '0')}`
    : restante;

  return createPortal(
    <AnimatePresence>
      {activo && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="red-code-overlay active"
          role="dialog"
          aria-modal="true"
          aria-label="Temporizador de silencio"
        >
          <div className="red-code-label">SILENCIO</div>
          <div className="giant-timer" role="timer">{texto}</div>
          <div className="row red-code-actions">
            <button type="button" className="btn" onClick={() => updateState(prev => ({ redCodeEndTime: (prev.redCodeEndTime || Date.now()) + 15000 }))}>
              +15 s
            </button>
            <button ref={cerrarRef} type="button" className="btn primary" onClick={() => updateState({ isRedCodeActive: false, redCodeEndTime: null })}>
              Cerrar temporizador
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>,
    host,
  );
};

export default RedCode;
