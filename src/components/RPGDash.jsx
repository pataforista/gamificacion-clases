import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { usePersistence } from '../hooks/usePersistence';
import { useNotifications } from './NotificationContext';
import { useGSAP } from '@gsap/react';
import CountUp from './CountUp';
import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { RNG } from '../utils/rng';
import { guardarGrupoActivo } from '../utils/grupos';

const BADGES = [
    { id: 'eye', name: 'Ojo Clínico', nameGen: 'Gran Observador', icon: '👁️', detail: 'Detectar un síntoma o detalle clave' },
    { id: 'heart', name: 'Empatía', nameGen: 'Colaborador', icon: '❤️', detail: 'Resolver conflicto o ayudar a otros' },
    { id: 'brain', name: 'Genio', nameGen: 'Mente Brillante', icon: '🧠', detail: 'Razonamiento complejo' },
    { id: 'fast', name: 'Velocidad', nameGen: 'Rayos', icon: '⚡', detail: 'Resolver bajo presión' },
];

const VACIO_GRUPO = { xp: 0, health: 100, badges: [] };

const RPGDash = () => {
    const { state, updateState, resetProgress } = usePersistence();
    const { notify, confirm } = useNotifications();
    const [promotion, setPromotion] = useState(null);
    const [nuevoGrupo, setNuevoGrupo] = useState('');
    const grupoActivo = state.grupoActivo || 'General';
    const gruposGuardados = state.gruposRPG || {};
    const listaGrupos = Array.from(new Set([grupoActivo, ...Object.keys(gruposGuardados)]));
    const prevRankRef = useRef(null);
    const prevModeRef = useRef(state.rpgMode || 'medical');
    const prevXpRef = useRef(state.xp);
    useEffect(() => { prevXpRef.current = state.xp; }, [state.xp]);

    // Mode handling: 'medical' | 'general'
    const mode = state.rpgMode || 'medical';

    const getRank = (xp) => {
        if (mode === 'medical') {
            if (xp >= 1000) return "Jefe/a de Servicio";
            if (xp >= 500) return "Adjunto/a";
            if (xp >= 250) return "Residente Senior";
            if (xp >= 100) return "Residente";
            return "Interno/a";
        } else {
            if (xp >= 1000) return "Maestro/a";
            if (xp >= 500) return "Experto/a";
            if (xp >= 250) return "Veterano/a";
            if (xp >= 100) return "Aprendiz";
            return "Novato/a";
        }
    };

    const getNextRankInfo = (xp) => {
        const nextThresholds = [100, 250, 500, 1000];
        const nextTarget = nextThresholds.find(t => xp < t);
        if (!nextTarget) return null;
        
        const nextRank = getRank(nextTarget);
        return { next: nextRank, needed: nextTarget - xp };
    };

    useEffect(() => {
        const currentRank = getRank(state.xp);
        const medicalRanks = ["Interno/a", "Residente", "Residente Senior", "Adjunto/a", "Jefe/a de Servicio"];
        const generalRanks = ["Novato/a", "Aprendiz", "Veterano/a", "Experto/a", "Maestro/a"];
        const ranks = mode === 'medical' ? medicalRanks : generalRanks;

        // Switching modes renames every rank, so re-baseline without celebrating:
        // otherwise the old mode's rank name (absent from the new list) reads as a
        // promotion and fires a spurious "level up".
        if (prevModeRef.current !== mode) {
            prevModeRef.current = mode;
            prevRankRef.current = currentRank;
            return;
        }

        if (prevRankRef.current && prevRankRef.current !== currentRank && state.xp > 0) {
            if (ranks.indexOf(currentRank) > ranks.indexOf(prevRankRef.current)) {
                setPromotion(currentRank);
                confetti({
                    particleCount: 150,
                    spread: 70,
                    origin: { y: 0.6 },
                });

                if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 200]);

                setTimeout(() => setPromotion(null), 4000);
            }
        }
        prevRankRef.current = currentRank;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [state.xp, mode]);

    // Cambiar de grupo guarda el progreso del actual y carga el del otro. No es
    // un ascenso, así que no dispara la celebración.
    const cambiarGrupo = (nombre) => {
        const limpio = (nombre || '').trim().slice(0, 40);
        if (!limpio || limpio === grupoActivo) return;
        const destino = gruposGuardados[limpio] || VACIO_GRUPO;
        prevRankRef.current = getRank(destino.xp);
        prevXpRef.current = destino.xp;
        updateState(prev => {
            const mapa = guardarGrupoActivo(prev);
            const d = mapa[limpio] || VACIO_GRUPO;
            return { gruposRPG: mapa, grupoActivo: limpio, xp: d.xp, health: d.health, badges: d.badges };
        });
        setNuevoGrupo('');
    };

    const handleXP = (amount) => {
        updateState(prev => ({ xp: Math.max(0, prev.xp + amount) }));
        if (amount > 0) notify(`+${amount} XP para ${grupoActivo}`, 'xp', '📈');
    };

    const handleHealth = (amount) => {
        updateState(prev => ({ health: Math.min(100, Math.max(0, prev.health + amount)) }));
    };

    const toggleBadge = (id) => {
        const isUnlocked = state.badges.includes(id);
        const badges = isUnlocked
            ? state.badges.filter(b => b !== id)
            : [...state.badges, id];
        updateState({ badges });

        if (!isUnlocked) {
            const badge = BADGES.find(b => b.id === id);
            notify(`¡Insignia obtenida: ${mode === 'medical' ? badge.name : badge.nameGen}!`, 'achievement', badge.icon);
        }
    };

    const handleReset = async () => {
        const confirmed = await confirm(
            "Reiniciar progreso",
            `¿Poner en cero el XP, la energía y las insignias de "${grupoActivo}"? Lo demás se conserva: otros grupos, lista, participación y preguntas.`,
            'Reiniciar'
        );
        if (confirmed) {
            prevXpRef.current = 0;
            resetProgress();
        }
    };

    const eliminarGrupo = async () => {
        const otro = listaGrupos.find(g => g !== grupoActivo);
        if (!otro) return;
        const ok = await confirm('Eliminar grupo', `¿Eliminar "${grupoActivo}" con su XP, energía e insignias? No se puede deshacer.`, 'Eliminar grupo');
        if (!ok) return;
        const destino = gruposGuardados[otro] || VACIO_GRUPO;
        prevRankRef.current = getRank(destino.xp);
        prevXpRef.current = destino.xp;
        updateState(prev => {
            const mapa = { ...prev.gruposRPG };
            delete mapa[grupoActivo];
            const d = mapa[otro] || VACIO_GRUPO;
            return { gruposRPG: mapa, grupoActivo: otro, xp: d.xp, health: d.health, badges: d.badges };
        });
    };

    return (
        <>
            <div className="card card-quiet group-bar">
                <div className="group-bar-main">
                    <strong>Grupo</strong>
                    <select aria-label="Grupo de progreso" value={grupoActivo} onChange={(e) => cambiarGrupo(e.target.value)}>
                        {listaGrupos.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
                    {listaGrupos.length > 1 && (
                        <button type="button" className="btn btn-sm danger" onClick={eliminarGrupo} aria-label={`Eliminar el grupo ${grupoActivo}`}><Trash2 size={16} aria-hidden /></button>
                    )}
                    <span className="muted">Cada grupo tiene su propio XP, energía e insignias.</span>
                </div>
                <form className="group-bar-new" onSubmit={(e) => { e.preventDefault(); cambiarGrupo(nuevoGrupo); }}>
                    <input
                        type="text"
                        value={nuevoGrupo}
                        onChange={(e) => setNuevoGrupo(e.target.value)}
                        placeholder="Nuevo grupo (ej. 2° B)"
                        aria-label="Nombre del nuevo grupo"
                        maxLength={40}
                    />
                    <button type="submit" className="btn" disabled={!nuevoGrupo.trim()}>Crear grupo</button>
                </form>
            </div>
            <div className="grid rpg-grid">
                <div className="card card-main rpg-rank">
                    <div className="compartido-1" >
                        <h2>Nivel del grupo</h2>
                        <select
                            aria-label="Modo de jerarquía"
                            className="pill rpgdash-1" 
                            value={mode} 
                            onChange={(e) => updateState({ rpgMode: e.target.value })}
                            
                        >
                            <option value="medical">🩺 Médico</option>
                            <option value="general">🎓 General</option>
                        </select>
                    </div>
                    <p className="muted compartido-6" >Suma XP cuando el grupo participa y sube de rango.</p>
                    <div className="row compartido-4" >
                        <div>
                            <motion.div 
                                key={getRank(state.xp)}
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }} className="rpgdash-2" 
                            >
                                {getRank(state.xp)}
                            </motion.div>
                            {getNextRankInfo(state.xp) && (
                                <div className="muted rpgdash-3" >
                                    Próximo: {getNextRankInfo(state.xp).next} (Faltan {getNextRankInfo(state.xp).needed} XP)
                                </div>
                            )}
                        </div>
                        <motion.div 
                            key={state.xp}
                            initial={{ scale: 1.2 }}
                            animate={{ scale: 1 }}
                            className="pill"
                        >
                            XP: <CountUp to={state.xp} from={prevXpRef.current} duration={0.5} className="mono" />
                        </motion.div>
                    </div>
                    <div className="divider"></div>
                    <div className="row">
                        <button className="btn" onClick={() => handleXP(10)}>+10 XP (Acierto)</button>
                        <button className="btn" onClick={() => handleXP(50)}>+50 XP (gran logro)</button>
                        <button className="btn danger" onClick={() => handleXP(-10)} disabled={state.xp === 0}>Corregir −10</button>
                    </div>
                </div>

                <div className="card rpg-energy">
                    <h2>Energía del grupo</h2>
                    <div className="health-container">
                        <motion.div 
                            className="health-bar" 
                            animate={{ width: `${state.health}%` }}
                            transition={{ type: 'spring', stiffness: 100, damping: 20 }}
                        />
                        <div className="health-text"><span className="health-value">{state.health} / 100</span></div>
                    </div>
                    <div className="divider"></div>
                    <div className="row">
                        <button className="btn danger" onClick={() => handleHealth(-10)}>Quitar 10</button>
                        <button className="btn good" onClick={() => handleHealth(10)}>Recuperar 10</button>
                    </div>
                </div>

                <div className="card rpg-badges">
                    <h2>Insignias</h2>
                    <motion.div 
                        className="badge-grid"
                        initial="hidden"
                        animate="visible"
                        variants={{
                            visible: { transition: { staggerChildren: 0.1 } }
                        }}
                    >
                        {BADGES.map((b) => (
                            <motion.button
                                type="button"
                                aria-pressed={state.badges.includes(b.id)}
                                aria-label={`${mode === 'medical' ? b.name : b.nameGen}: ${b.detail}`}
                                key={b.id}
                                variants={{
                                    hidden: { scale: 0, opacity: 0 },
                                    visible: { scale: 1, opacity: 1 }
                                }}
                                whileHover={{ scale: 1.03 }}
                                className={`badge ${state.badges.includes(b.id) ? 'unlocked' : ''}`}
                                onClick={() => toggleBadge(b.id)}
                                title={b.detail}
                            >
                                <span className="badge-icon" aria-hidden>{b.icon}</span>
                                <div className="badge-name">{mode === 'medical' ? b.name : b.nameGen}</div>
                                <div className="badge-state">{state.badges.includes(b.id) ? 'Obtenida' : 'Por obtener'}</div>
                            </motion.button>
                        ))}
                    </motion.div>
                    <div className="muted rpgdash-4" >
                        {state.badges.length} / {BADGES.length} insignias obtenidas
                    </div>
                </div>

                <div className="rpg-backup">
                    <button className="btn btn-sm danger" onClick={handleReset}><RotateCcw size={16} aria-hidden /> Reiniciar progreso de {grupoActivo}</button>
                </div>
            </div>

            {promotion && (
                <div className="promotion-overlay" role="status" onClick={() => setPromotion(null)}>
                    <PromotionStars />
                    <div className="promotion-content">
                        <div className="promotion-badge">🎓</div>
                        <div className="promotion-title">¡SUBIDA DE NIVEL!</div>
                        <div className="promotion-rank">{promotion}</div>
                        <div className="smallout rpgdash-6" >{grupoActivo} acaba de subir de rango.</div>
                    </div>
                </div>
            )}
        </>
    );
};

const PromotionStars = () => {
    const containerRef = useRef();

    useGSAP(() => {
        const stars = containerRef.current.querySelectorAll('.star');
        stars.forEach((star) => {
            gsap.set(star, {
                x: '50%',
                y: '50%',
                scale: 0,
                opacity: 1,
            });
            gsap.to(star, {
                x: `${RNG.float() * 100}%`,
                y: `${RNG.float() * 100}%`,
                scale: RNG.float() * 2 + 0.5,
                duration: 2 + RNG.float() * 2,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut',
                delay: RNG.float() * 2
            });
        });
    }, { scope: containerRef });

    return (
        <div ref={containerRef} className="promotion-stars">
            {Array.from({ length: 20 }).map((_, i) => (
                <div key={i} className="star">✨</div>
            ))}
        </div>
    );
};

export default RPGDash;
