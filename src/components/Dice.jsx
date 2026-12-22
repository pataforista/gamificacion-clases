import React, { useState, useMemo, useRef, useEffect } from 'react';
import { DiceRoller, NumberGenerator } from 'rpg-dice-roller';
import { motion } from 'motion/react';
import { usePersistence } from '../hooks/usePersistence';
import { useAudio } from './AudioContext';
import { RNG } from '../utils/rng';
import NumberInput from './NumberInput';
import './Dice.css';

// Configure the global dice roller engine
NumberGenerator.generator.engine = NumberGenerator.engines.browserCrypto;

const PolyhedralDice = ({ value, type, isRolling, theme, isCrit, isFumble }) => {
    const getShape = (type) => {
        switch (type) {
            case '4': return {
                path: "M 50,15 L 90,85 L 10,85 Z",
                lines: "M 50,15 L 50,85 M 90,85 L 50,55 M 10,85 L 50,55"
            };
            case '8': return {
                path: "M 50,10 L 85,50 L 50,90 L 15,50 Z",
                lines: "M 50,10 L 50,90 M 15,50 L 85,50 M 50,10 L 15,50 M 50,10 L 85,50 M 50,90 L 15,50 M 50,90 L 85,50"
            };
            case '100':
            case '10': return {
                path: "M 50,5 L 90,40 L 50,95 L 10,40 Z",
                lines: "M 50,5 L 50,95 M 10,40 L 90,40 M 50,5 L 10,40 M 50,5 L 90,40 M 50,95 L 10,40 M 50,95 L 90,40"
            };
            case '12': return {
                path: "M 50,5 L 92,35 L 76,85 L 24,85 L 8,35 Z",
                lines: "M 50,5 L 24,85 M 50,5 L 76,85 M 92,35 L 8,35"
            };
            case '20': return {
                path: "M 50,5 L 90,25 L 90,75 L 50,95 L 10,75 L 10,25 Z",
                lines: "M 50,5 L 50,95 M 10,25 L 90,75 M 10,75 L 90,25 M 50,5 L 10,25 M 50,5 L 90,25 M 10,25 L 10,75 M 90,25 L 90,75 M 10,75 L 50,95 M 90,75 L 50,95"
            };
            default: // D6
                return {
                    path: "M 20,20 L 80,20 L 80,80 L 20,80 Z",
                    lines: ""
                };
        }
    };

    const shape = getShape(type);

    return (
        <motion.div
            className={`poly-dice-container theme-${theme} ${isCrit ? 'is-crit' : ''} ${isFumble ? 'is-fumble' : ''}`}
            animate={isRolling ? {
                rotate: [0, 90, 180, 270, 360],
                scale: [1, 1.3, 0.7, 1.2, 1], // Squash and stretch
                x: [0, 10, -10, 10, 0],
                y: [0, -20, 0, -10, 0]
            } : {
                rotate: [0, 20, -15, 5, 0], // Realistic bounce
                scale: [1, 1.1, 1],
                x: 0,
                y: 0
            }}
            transition={isRolling ? {
                duration: 0.4,
                repeat: Infinity,
                ease: "easeInOut"
            } : {
                type: "spring",
                stiffness: 200,
                damping: 10
            }}
        >
            <svg viewBox="0 0 100 100" className="poly-dice-svg">
                <path d={shape.path} className="poly-dice-face" />
                {shape.lines && <path d={shape.lines} className="poly-dice-lines" />}
                <text x="50" y="55" className="poly-dice-text">
                    {isRolling ? "?" : value}
                </text>
            </svg>
        </motion.div>
    );
};

// Más dados que estos no caben en la mesa: se muestra el total y se avisa.
const MAX_VISIBLES = 20;
// Caras del primer dado de una fórmula («3d8+2» → '8').
const carasDe = (f) => (/d(\d+)/i.exec(f) || [])[1] || '6';

const Dice = () => {
    const { playSFX } = useAudio();
    const { state, updateState } = usePersistence();
    const [result, setResult] = useState(null);
    const [detail, setDetail] = useState("");
    const [individualRolls, setIndividualRolls] = useState([]);
    const [isRolling, setIsRolling] = useState(false);
    const [diceType, setDiceType] = useState("6");
    const [diceCount, setDiceCount] = useState(1);
    const [diceMod, setDiceMod] = useState(0);
    const [formula, setFormula] = useState("");
    const [mesaType, setMesaType] = useState("6"); // forma de los dados que están en la mesa
    const timerRef = useRef(null);
    useEffect(() => () => clearTimeout(timerRef.current), []);
    const [rollMode, setRollMode] = useState("normal");
    const [theme, setTheme] = useState("classic");

    const roller = useMemo(() => new DiceRoller(), []);

    const armarFormula = () => {
        let f = `${diceCount}d${diceType}`;
        if (rollMode !== 'normal') f += rollMode;
        if (diceMod !== 0) f += diceMod > 0 ? `+${diceMod}` : diceMod;
        return f;
    };

    const lanzar = (f) => {
        if (isRolling) return;
        setIsRolling(true);
        setResult("…");
        setDetail("Lanzando…");
        setIndividualRolls([]);
        setMesaType(carasDe(f));
        playSFX('click');

        timerRef.current = setTimeout(() => {
            setIsRolling(false);
            let tirada;
            try {
                tirada = roller.roll(f);
            } catch {
                setResult("—");
                setDetail(`No se entiende «${f}». Prueba con algo como 2d6+3.`);
                return;
            }
            const { total } = tirada;
            const rolls = (tirada.rolls?.[0]?.rolls || [])
                .map(r => r.value)
                .filter(v => typeof v === 'number');

            // Crítico y pifia miran el dado natural, no el total (15 + 5 no es crítico).
            const unD20 = /^1?d20(?!\d)/i.test(f.trim()) && rolls.length === 1;
            const natural = unD20 ? rolls[0] : null;
            setResult(total);
            setDetail(natural === 20 ? '🏆 ¡Crítico natural!' : natural === 1 ? '💀 ¡Pifia!' : tirada.toString());
            setIndividualRolls(rolls);
            playSFX('boing');
            if (navigator.vibrate) navigator.vibrate(natural === 20 ? [100, 50, 100, 50, 100] : natural === 1 ? 400 : 40);

            updateState(prev => ({
                rollHistory: [
                    { id: Date.now(), formula: f, total, time: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }) },
                    ...(prev.rollHistory || []),
                ].slice(0, 10),
            }));
        }, 800);
    };

    const roll = () => lanzar(armarFormula());
    const rollFormula = () => { if (formula.trim()) lanzar(formula.trim()); };
    const visibles = individualRolls.slice(0, MAX_VISIBLES);
    const esD20 = mesaType === "20" && individualRolls.length === 1;

    return (
        <div className="grid">
            <div className="card card-main">
                <h2>Mesa de dados</h2>
                <div className="dice-form">
                    <label>Dado
                        <select aria-label="Tipo de dado" value={diceType} onChange={e => setDiceType(e.target.value)}>
                            {['4', '6', '8', '10', '12', '20', '100'].map(c => <option key={c} value={c}>d{c}</option>)}
                        </select>
                    </label>
                    <label>Cantidad
                        <NumberInput aria-label="Cantidad de dados" min={1} max={20} value={diceCount} onChange={setDiceCount} />
                    </label>
                    <label>Sumar o restar
                        <NumberInput aria-label="Modificador" min={-999} max={999} value={diceMod} onChange={setDiceMod} />
                    </label>
                    <button className="btn primary" onClick={roll} disabled={isRolling}>Tirar</button>
                </div>

                <div className="dice-tray-container">
                    <div className="dice-tray dice-1" >
                            {visibles.length > 0 ? (
                                visibles.map((val, i) => (
                                    <motion.div
                                        key={`${i}-${val}`}
                                        initial={{ scale: 0, opacity: 0, rotate: -180, x: RNG.int(-50, 50), y: RNG.int(-50, 50) }}
                                        animate={{ scale: 1, opacity: 1, rotate: RNG.int(-15, 15), x: 0, y: 0 }}
                                        transition={{ type: "spring", stiffness: 300, damping: 20, delay: i * 0.1 }} className="dice-2" 
                                    >
                                        <PolyhedralDice
                                            value={val}
                                            type={mesaType}
                                            isRolling={isRolling}
                                            theme={theme}
                                            isCrit={esD20 && val === 20}
                                            isFumble={esD20 && val === 1}
                                        />
                                    </motion.div>
                                ))
                            ) : isRolling ? (
                                Array.from({ length: Math.min(diceCount, 6) }).map((_, i) => (
                                    <PolyhedralDice
                                        key={i}
                                        type={mesaType}
                                        isRolling={true}
                                        theme={theme}
                                    />
                                ))
                            ) : (
                                <motion.div
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 0.5 }}
                                    className="muted"
                                >
                                    Tira los dados para ver el resultado
                                </motion.div>
                            )}
                    </div>
                </div>

                {individualRolls.length > MAX_VISIBLES && (
                    <p className="muted">Se muestran {MAX_VISIBLES} de {individualRolls.length} dados.</p>
                )}

                <div className="dice-total" aria-live="polite">
                    <motion.div key={result} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="out dice-4">
                        {result ?? '—'}
                    </motion.div>
                    <div className="smallout">{detail || 'Elige el dado y pulsa «Tirar»'}</div>
                </div>

                <details className="more-options">
                    <summary>Más opciones: ventaja, estilo y fórmulas</summary>
                    <div className="dice-form">
                        <label>Modo especial
                            <select aria-label="Modo especial" value={rollMode} onChange={e => {
                                const mode = e.target.value;
                                setRollMode(mode);
                                // Con un solo dado, «el mejor» no significa nada.
                                if (mode !== 'normal' && diceCount < 2) setDiceCount(2);
                            }}>
                                <option value="normal">Normal</option>
                                <option value="kh1">Ventaja (cuenta el mejor)</option>
                                <option value="kl1">Desventaja (cuenta el peor)</option>
                            </select>
                        </label>
                        <label>Estilo del dado
                            <select aria-label="Estilo del dado" value={theme} onChange={e => setTheme(e.target.value)}>
                                <option value="classic">Clásico</option>
                                <option value="medical">Médico</option>
                                <option value="neon">Neón</option>
                            </select>
                        </label>
                    </div>
                    <form className="row dice-3" onSubmit={e => { e.preventDefault(); rollFormula(); }}>
                        <input
                            type="text"
                            aria-label="Fórmula de dados"
                            placeholder="Fórmula (ej: 2d20kh1 + 5)"
                            value={formula}
                            onChange={e => setFormula(e.target.value)}
                            className="compartido-11"
                        />
                        <button type="submit" className="btn" disabled={isRolling || !formula.trim()}>Tirar fórmula</button>
                    </form>
                </details>
            </div>

            <div className="card card-quiet compartido-3">
                <div className="card-head">
                    <h2>Últimas tiradas</h2>
                    {state.rollHistory.length > 0 && (
                        <button className="btn btn-sm" onClick={() => updateState({ rollHistory: [] })}>Vaciar</button>
                    )}
                </div>
                <div className="history-list">
                    {state.rollHistory.map((h) => (
                        <div key={h.id} className="history-item dice-5">
                            <span className="mono">{h.formula}</span>
                            <span className="dice-6">{h.total}</span>
                            <span className="muted">{h.time}</span>
                        </div>
                    ))}
                    {state.rollHistory.length === 0 && <div className="muted">Aquí quedan las últimas 10 tiradas.</div>}
                </div>
            </div>
        </div>
    );
};

export default Dice;
