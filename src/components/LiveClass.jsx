import React, { useState, useEffect, useRef } from 'react';
import { usePersistence } from '../hooks/usePersistence';
import { useNotifications } from './NotificationContext';
import { useAudio } from './AudioContext';
import { RNG, RONDA_TURNOS } from '../utils/rng';
import { anotar } from '../utils/participacion';
import { motion, AnimatePresence } from 'motion/react';
import { Timer, Shuffle, Crown, Music } from 'lucide-react';
import TrafficLight from './TrafficLight';
import NumberInput from './NumberInput';

// Dados de esta vista: evita cargar rpg-dice-roller (y mathjs) al abrir la app;
// las fórmulas completas viven en la pestaña «Dados».
const DADOS = [
    { label: 'd6', n: 1, caras: 6 },
    { label: 'd20', n: 1, caras: 20 },
    { label: '2d10', n: 2, caras: 10 },
    { label: 'd100', n: 1, caras: 100 },
];
const TIEMPOS = [
    { label: '15 s', seg: 15 },
    { label: '30 s', seg: 30 },
    { label: '1 min', seg: 60 },
    { label: '2 min', seg: 120 },
];

const LiveClass = ({ pickerItems = [] }) => {
    const { state, updateState } = usePersistence();
    const { alert, notify } = useNotifications();
    const audio = useAudio();

    const [turno, setTurno] = useState(null);
    const [sorteando, setSorteando] = useState(false);
    const [dado, setDado] = useState(null);
    const [minutos, setMinutos] = useState(5);
    const sorteoRef = useRef(null);
    useEffect(() => () => clearTimeout(sorteoRef.current), []);

    const pedirSilencio = (seg) => {
        updateState({ traffic: 'red', isRedCodeActive: true, redCodeEndTime: Date.now() + seg * 1000 });
        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
    };

    const setTraffic = (color) => {
        updateState({ traffic: color });
        if (navigator.vibrate) navigator.vibrate(50);
        audio.playSFX('click');
    };

    const sinNombres = () => alert('Sin alumnos', 'Escribe la lista en Mi grupo, o revisa que no estén todos marcados como ausentes.');

    const sortear = () => {
        if (sorteando) return;
        if (pickerItems.length === 0) { sinNombres(); return; }
        audio.playSFX('drumroll');
        setSorteando(true);
        sorteoRef.current = setTimeout(() => {
            const elegido = RNG.pickFair(pickerItems, RONDA_TURNOS);
            setTurno(elegido);
            setSorteando(false);
            updateState(anotar(elegido, 'salidas'));
            audio.playSFX('boing');
            if (navigator.vibrate) navigator.vibrate(100);
        }, 1200);
    };

    const elegirLider = () => {
        if (pickerItems.length === 0) { sinNombres(); return; }
        const elegido = RNG.pickFair(pickerItems, 'lider');
        updateState({ currentLeader: elegido });
        notify(`${elegido} coordina hoy`, 'achievement', '👑');
    };

    const tirar = ({ label, n, caras }) => {
        let total = 0;
        for (let i = 0; i < n; i++) total += RNG.int(1, caras);
        setDado(prev => ({ label, total, vez: (prev?.vez || 0) + 1 }));
        audio.playSFX('boing');
        if (navigator.vibrate) navigator.vibrate(40);
    };

    return (
        <div className="grid live-grid">
            {/* SEMÁFORO Y SILENCIO */}
            <div className="card card-main live-main">
                <h2>Semáforo</h2>
                <TrafficLight value={state.traffic || 'green'} onChange={setTraffic} />

                <div className="divider"></div>

                <div className="quick-timer">
                    <span className="quick-timer-label"><Timer size={18} aria-hidden /> Pedir silencio</span>
                    <div className="quick-timer-options">
                        {TIEMPOS.map(t => (
                            <button key={t.seg} className="btn" onClick={() => pedirSilencio(t.seg)}>{t.label}</button>
                        ))}
                    </div>
                </div>
                <div className="quick-timer quick-timer-extra">
                    <form className="inline-field" onSubmit={(e) => { e.preventDefault(); pedirSilencio(minutos * 60); }}>
                        <NumberInput aria-label="Minutos de silencio" value={minutos} onChange={setMinutos} min={1} max={60} />
                        <span>min</span>
                        <button type="submit" className="btn btn-sm">Iniciar</button>
                    </form>
                    <button
                        type="button"
                        className={`btn btn-sm${state.sonidoSilencio ? ' selected' : ''}`}
                        aria-pressed={state.sonidoSilencio}
                        onClick={() => updateState(prev => ({ sonidoSilencio: !prev.sonidoSilencio }))}
                    >
                        <Music size={16} aria-hidden /> Música: {state.sonidoSilencio ? 'sí' : 'no'}
                    </button>
                </div>
            </div>

            {/* TURNO */}
            <div className="card">
                <h2>Siguiente turno</h2>
                <div className="out liveclass-3" aria-live="polite">
                    <AnimatePresence mode="wait">
                        <motion.div
                            key={sorteando ? '...' : turno}
                            initial={{ scale: 0.8, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            className={turno && !sorteando ? 'win-text' : ''}
                        >
                            {sorteando ? '…' : turno || <span className="empty-hint">Nadie todavía</span>}
                        </motion.div>
                    </AnimatePresence>
                </div>
                <button className="btn primary liveclass-4" onClick={sortear} disabled={sorteando}>
                    <Shuffle size={18} aria-hidden /> Sortear ahora
                </button>
                <div className="leader-line">
                    <span><Crown size={16} aria-hidden /> Líder del día: <strong>{state.currentLeader || 'sin asignar'}</strong></span>
                    <button className="btn btn-sm" onClick={elegirLider}>{state.currentLeader ? 'Cambiar' : 'Asignar líder'}</button>
                </div>
            </div>

            {/* DADOS */}
            <div className="card">
                <h2>Dados rápidos</h2>
                <div className="out liveclass-5" aria-live="polite">
                    {dado ? (
                        <motion.div key={dado.vez} initial={{ scale: 0.7 }} animate={{ scale: 1 }}>
                            <div className="liveclass-6">{dado.label}</div>
                            <div>{dado.total}</div>
                        </motion.div>
                    ) : <span className="empty-hint">Elige un dado</span>}
                </div>
                <div className="quick-dice-grid">
                    {DADOS.map(d => (
                        <button key={d.label} className="btn-quick-dice btn" onClick={() => tirar(d)}>{d.label}</button>
                    ))}
                </div>
            </div>
        </div>
    );
};

export default LiveClass;
