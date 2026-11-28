import React, { useState, useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import { Download, Upload, RotateCcw } from 'lucide-react';
import { usePersistence } from '../hooks/usePersistence';
import { useNotifications } from './NotificationContext';
import { useGSAP } from '@gsap/react';
import CountUp from './CountUp';
import confetti from 'canvas-confetti';
import gsap from 'gsap';
import { RNG } from '../utils/rng';
import { listExams, getExam, saveExam } from '../utils/examStore';

const BADGES = [
    { id: 'eye', name: 'Ojo Clínico', nameGen: 'Gran Observador', icon: '👁️', detail: 'Detectar un síntoma o detalle clave' },
    { id: 'heart', name: 'Empatía', nameGen: 'Colaborador', icon: '❤️', detail: 'Resolver conflicto o ayudar a otros' },
    { id: 'brain', name: 'Genio', nameGen: 'Mente Brillante', icon: '🧠', detail: 'Razonamiento complejo' },
    { id: 'fast', name: 'Velocidad', nameGen: 'Rayos', icon: '⚡', detail: 'Resolver bajo presión' },
];

const VACIO_GRUPO = { xp: 0, health: 100, badges: [] };

// Foto del progreso del grupo activo, para guardarla en gruposRPG antes de cambiar.
const guardarGrupoActivo = (s) => ({
    ...(s.gruposRPG || {}),
    [s.grupoActivo || 'General']: { xp: s.xp, health: s.health, badges: s.badges },
});

const RPGDash = ({ theme, updateTheme }) => {
    const { state, updateState, resetState, importState } = usePersistence();
    const { notify, confirm, alert } = useNotifications();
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
        updateState({ xp: Math.max(0, state.xp + amount) });
        if (amount > 0) {
            notify(`+${amount} XP ganado`, 'xp', '📈');
        }
    };

    const handleHealth = (amount) => {
        updateState({ health: Math.min(100, Math.max(0, state.health + amount)) });
    };

    const toggleBadge = (id) => {
        const isUnlocked = state.badges.includes(id);
        const badges = isUnlocked
            ? state.badges.filter(b => b !== id)
            : [...state.badges, id];
        updateState({ badges });

        if (!isUnlocked) {
            const badge = BADGES.find(b => b.id === id);
            notify(`¡Logro desbloqueado: ${badge.name}!`, 'achievement', badge.icon);
        }
    };

    // Respaldo total: progreso + lista de alumnos + títulos + tema, en un archivo.
    // Incluye también los exámenes de la biblioteca (IndexedDB), para que cambiar de
    // computadora no obligue a volver a escribirlos.
    const exportData = async () => {
        let examenes = [];
        try {
            const lista = await listExams();
            examenes = (await Promise.all(lista.map(e => getExam(e.id)))).filter(Boolean);
        } catch (err) {
            console.warn('No se pudieron leer los exámenes para el respaldo:', err);
        }
        const backup = {
            app: 'medclass-pro',
            type: 'backup',
            version: 2,
            exportedAt: new Date().toISOString(),
            state: { ...state, gruposRPG: guardarGrupoActivo(state) },
            examenes,
            theme: theme || localStorage.getItem('app-theme') || 'theme-memphis',
        };
        const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(backup, null, 2));
        const downloadAnchorNode = document.createElement('a');
        downloadAnchorNode.setAttribute("href", dataStr);
        downloadAnchorNode.setAttribute("download", `herramientas-didacticas-respaldo-${new Date().toISOString().slice(0, 10)}.json`);
        document.body.appendChild(downloadAnchorNode);
        downloadAnchorNode.click();
        downloadAnchorNode.remove();
        notify('Respaldo exportado', 'achievement', '💾');
    };

    const importData = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = ''; // permitir volver a importar el mismo archivo
        if (!file) return;

        let data;
        try {
            data = JSON.parse(await file.text());
        } catch {
            return await alert('Archivo inválido', 'No se pudo leer el archivo. Debe ser un respaldo .json de Herramientas didácticas.');
        }

        // Acepta el respaldo nuevo ({ state, theme }) y también exportaciones
        // antiguas donde el archivo era el estado plano.
        const incoming = data && typeof data.state === 'object' ? data.state : data;
        if (!incoming || typeof incoming !== 'object' || (incoming.xp === undefined && incoming.pickerItems === undefined)) {
            return await alert('Archivo no reconocido', 'El archivo no parece un respaldo de progreso de Herramientas didácticas.');
        }

        const ok = await confirm(
            'Restaurar respaldo',
            'Esto reemplazará el progreso, la lista de alumnos, los títulos y el tema actuales por los del respaldo. ¿Continuar?'
        );
        if (!ok) return;

        importState(incoming);
        if (data && data.theme && updateTheme) updateTheme(data.theme);
        let examenes = 0;
        if (Array.isArray(data.examenes)) {
            for (const ex of data.examenes) {
                if (!ex || typeof ex.id !== 'string' || typeof ex.name !== 'string' || !Array.isArray(ex.questions)) continue;
                try {
                    await saveExam({ id: ex.id, name: ex.name, questions: ex.questions });
                    examenes++;
                } catch { /* se omite el examen que no se pudo guardar */ }
            }
            window.dispatchEvent(new Event('examenes-cambiaron'));
        }
        notify(examenes ? `Respaldo restaurado (${examenes} examen(es))` : 'Respaldo restaurado', 'achievement', '✅');
    };

    const handleReset = async () => {
        const confirmed = await confirm(
            "Reiniciar progreso",
            `¿Reiniciar XP, salud y logros del grupo "${grupoActivo}"? Los demás grupos, la lista de alumnos y el título se conservan.`
        );
        if (confirmed) {
            resetState(true); // preserveRoster
        }
    };

    return (
        <>
            <div className="card card-quiet group-bar">
                <div className="group-bar-main">
                    <strong>Grupo</strong>
                    <select aria-label="Grupo de progreso" value={grupoActivo} onChange={(e) => cambiarGrupo(e.target.value)}>
                        {listaGrupos.map(g => <option key={g} value={g}>{g}</option>)}
                    </select>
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
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h2>Jerarquía</h2>
                        <select
                            aria-label="Modo de jerarquía"
                            className="pill" 
                            value={mode} 
                            onChange={(e) => updateState({ rpgMode: e.target.value })}
                            style={{ backgroundColor: 'var(--bg)', border: '2px solid var(--line)', padding: '2px 2rem 2px 10px', minHeight: '36px' }}
                        >
                            <option value="medical">🩺 Médico</option>
                            <option value="general">🎓 General</option>
                        </select>
                    </div>
                    <p className="muted" style={{ marginBottom: '1rem' }}>Sigue tu evolución {mode === 'medical' ? 'profesional' : 'académica'} y acumula experiencia.</p>
                    <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                        <div>
                            <motion.div 
                                key={getRank(state.xp)}
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                style={{ fontSize: '1.4rem', fontWeight: 900, color: 'var(--primary)', letterSpacing: '-0.02em' }}
                            >
                                {getRank(state.xp)}
                            </motion.div>
                            {getNextRankInfo(state.xp) && (
                                <div className="muted" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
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
                        <button className="btn danger" onClick={() => handleHealth(-10)}>Daño (Fallo)</button>
                        <button className="btn good" onClick={() => handleHealth(10)}>Recuperar (+10)</button>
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
                                style={{ 
                                    position: 'relative',
                                    animation: state.badges.includes(b.id) ? 'badge-spin 0.6s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards' : 'none'
                                }}
                            >
                                <span className="badge-icon" aria-hidden>{b.icon}</span>
                                <div className="badge-name">{mode === 'medical' ? b.name : b.nameGen}</div>
                                <div className="badge-state">{state.badges.includes(b.id) ? 'Obtenida' : 'Por obtener'}</div>
                            </motion.button>
                        ))}
                    </motion.div>
                    <div className="muted" style={{ marginTop: '1rem', textAlign: 'center', fontSize: '0.85rem' }}>
                        {state.badges.length} / {BADGES.length} logros desbloqueados
                    </div>
                </div>

                <div className="card card-quiet rpg-backup">
                    <h2>Respaldo de datos</h2>
                    <div className="rpg-backup-body">
                    <div className="smallout">Respalda o restaura todo (progreso, alumnos, títulos y tema) en un archivo. Ideal para pasar del proyector a tu celular sin nube.</div>
                    <div className="row" style={{ flexWrap: 'wrap' }}>
                        <button className="btn" onClick={exportData}><Download size={16} aria-hidden /> Exportar respaldo</button>
                        <input type="file" accept=".json,application/json" onChange={importData} style={{ display: 'none' }} id="rpg-import-input" />
                        <label htmlFor="rpg-import-input" className="btn" style={{ cursor: 'pointer' }}><Upload size={16} aria-hidden /> Importar respaldo</label>
                        <button className="btn danger" onClick={handleReset}><RotateCcw size={16} aria-hidden /> Reiniciar progreso</button>
                    </div>
                    </div>
                </div>
            </div>

            {promotion && (
                <div className="promotion-overlay" onClick={() => setPromotion(null)}>
                    <PromotionStars />
                    <div className="promotion-content">
                        <div className="promotion-badge">🎓</div>
                        <div className="promotion-title">¡SUBIDA DE NIVEL!</div>
                        <div className="promotion-rank">{promotion}</div>
                        <div className="smallout" style={{ background: 'transparent' }}>Tu prestigio {mode === 'medical' ? 'médico' : 'académico'} ha crecido.</div>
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
