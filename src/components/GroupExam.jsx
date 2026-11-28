import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Music, Volume2, VolumeX, Square, X, Maximize2, Minimize2, Upload, PencilRuler, Copy, Play, Pencil, Trash2, Plus, Save, Download, ArrowLeft, ImagePlus, RotateCcw } from 'lucide-react';
import { useNotifications } from './NotificationContext';
import { useAudio, WAITING_TRACKS } from './AudioContext';
import { RNG } from '../utils/rng';
import { barajarOpciones } from '../utils/examShuffle';
import {
    makeSurprises, chooseGolden, pickSorpresa, COHETE_PASOS, CASCARA_PASOS, REGALO_XP,
} from '../utils/examSurprises';
import confetti from 'canvas-confetti';
import BoardGame from './BoardGame';
import { MaybeFit } from './AutoFit';
import AvatarSelector from './AvatarSelector';
import { listExams, getExam, saveExam, deleteExam } from '../utils/examStore';
import { parseExamText } from '../utils/examText';

// Ajustes del juego: se recuerdan entre sesiones de este navegador.
const AJUSTES_KEY = 'examen-ajustes';
const AJUSTES_DEFAULT = {
    timer: true,
    rebote: true,
    jokers: true,
    suspense: true,
    duration: 25,
    quickMode: false,
    shuffleQuestions: false,
    shuffleOptions: true,
};
const cargarAjustes = () => {
    try {
        const guardados = JSON.parse(localStorage.getItem(AJUSTES_KEY) || 'null');
        if (!guardados || typeof guardados !== 'object') return AJUSTES_DEFAULT;
        const out = { ...AJUSTES_DEFAULT };
        for (const k of Object.keys(AJUSTES_DEFAULT)) {
            if (typeof guardados[k] === typeof AJUSTES_DEFAULT[k]) out[k] = guardados[k];
        }
        if (out.duration < 5 || out.duration > 120) out.duration = AJUSTES_DEFAULT.duration;
        return out;
    } catch {
        return AJUSTES_DEFAULT;
    }
};

// Ejemplo que se muestra en el cuadro para pegar preguntas como texto.
const EJEMPLO_TEXTO = `¿Cuál es el órgano más grande del cuerpo humano?
a) El corazón
b) El hígado
*c) La piel
d) Los pulmones
Explicación: La piel cubre toda la superficie externa del cuerpo.

¿Cuántos pares de nervios craneales hay?
a) 10
*b) 12
c) 31
d) 8`;

// Helper: detect whether an avatar value is an image (path/data) or an emoji
const isImageAvatar = (value) =>
    typeof value === 'string' && (value.startsWith('data:image') || value.startsWith('/') || value.startsWith('http') || value.includes('.png'));

// Examen corto para probar el juego sin escribir nada.
const DEMO_QUESTIONS = [
    {
        text: "¿Cuál es el órgano más grande del cuerpo humano?",
        options: ["El corazón", "El hígado", "La piel", "Los pulmones"],
        correctIndex: 2,
        explanation: "La piel cubre toda la superficie externa del cuerpo.",
    },
    {
        text: "¿Cuántos pares de nervios craneales hay?",
        options: ["10", "12", "31", "8"],
        correctIndex: 1,
        explanation: "Son 12 pares, del olfatorio (I) al hipogloso (XII).",
    },
    {
        text: "¿Qué hormona baja la glucosa en sangre?",
        options: ["Glucagón", "Cortisol", "Insulina", "Adrenalina"],
        correctIndex: 2,
        explanation: "La insulina, producida por las células beta del páncreas.",
    },
];

const emptyJokers = () => ({ fifty: false, shield: false, freeze: false });

// El juego identifica a cada equipo por su nombre (marcador, avatares, comodines,
// tablero...), así que dos equipos con el mismo nombre (p. ej. copiar/pegar
// "Equipo 1" dos veces en el Sorteo) colisionarían y dejarían el selector de
// avatares bloqueado sin poder completarse. Se distinguen añadiendo un sufijo
// a partir de la segunda aparición.
const dedupeTeamNames = (names) => {
    const seen = new Map();
    return names.map(name => {
        const count = (seen.get(name) || 0) + 1;
        seen.set(name, count);
        return count === 1 ? name : `${name} (${count})`;
    });
};

// Lee una imagen desde un archivo, la reduce a un máximo razonable y devuelve un
// data URL. Acotar el tamaño evita que el examen exportado/guardado crezca sin
// control (una foto de móvil puede pesar varios MB en base64).
const readImageAsDataURL = (file, maxDim = 1200, quality = 0.85) =>
    new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
        reader.onload = () => {
            const img = new Image();
            img.onerror = () => reject(new Error('El archivo no es una imagen válida.'));
            img.onload = () => {
                const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
                const w = Math.round(img.width * scale);
                const h = Math.round(img.height * scale);
                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                canvas.getContext('2d').drawImage(img, 0, 0, w, h);
                resolve(canvas.toDataURL('image/jpeg', quality));
            };
            img.src = reader.result;
        };
        reader.readAsDataURL(file);
    });

const GroupExam = ({ pickerItems = [], isActive = true }) => {
    const { alert, confirm, notify } = useNotifications();
    const audio = useAudio();

    // Nombres de equipo únicos para este módulo (ver dedupeTeamNames arriba).
    const liveTeams = useMemo(() => dedupeTeamNames(pickerItems), [pickerItems]);
    // El módulo sigue montado al cambiar de pestaña: si durante una partida se
    // edita la lista del Sorteo, los equipos en juego no deben cambiar (el
    // marcador, los avatares y el tablero van por nombre). Se fijan al pasar
    // a elegir avatares y se liberan al volver a la pantalla inicial.
    const [lockedTeams, setLockedTeams] = useState(null);

    // Biblioteca local de exámenes (IndexedDB)
    const [savedExams, setSavedExams] = useState([]);
    const [examName, setExamName] = useState('');
    const [pasteText, setPasteText] = useState('');
    const [currentExamId, setCurrentExamId] = useState(null);

    const [exam, setExam] = useState(null);
    const [currentQuestion, setCurrentQuestion] = useState(0);
    const [scores, setScores] = useState({});
    const [visualScores, setVisualScores] = useState({}); // Board progress, separate from real XP
    const [selectedTrack, setSelectedTrack] = useState('jeopardy');
    const [activeTeam, setActiveTeam] = useState(null);
    const [roboTeam, setRoboTeam] = useState(null);
    const [feedback, setFeedback] = useState(null);
    const [showGuide, setShowGuide] = useState(false);
    const [showMusicMenu, setShowMusicMenu] = useState(false);

    // Game show settings
    const [settings, setSettings] = useState(cargarAjustes);
    useEffect(() => {
        try { localStorage.setItem(AJUSTES_KEY, JSON.stringify(settings)); } catch { /* sin almacenamiento */ }
    }, [settings]);

    const [timeLeft, setTimeLeft] = useState(0);
    const [isTimerActive, setIsTimerActive] = useState(false);
    const [isRevealing, setIsRevealing] = useState(false);
    const [hiddenOptions, setHiddenOptions] = useState([]);
    const [wrongOptions, setWrongOptions] = useState([]);

    // Per-team jokers used across the whole game: { [team]: { fifty, shield, freeze } }
    const [usedJokers, setUsedJokers] = useState({});
    const [activeJoker, setActiveJoker] = useState(null);

    // Gran Final wager
    const [wager, setWager] = useState(0);
    const [wagerConfirmed, setWagerConfirmed] = useState(false);

    const [editedQuestions, setEditedQuestions] = useState([
        {
            text: "¿Cuál es el órgano más grande del cuerpo humano?",
            options: ["El corazón", "El hígado", "La piel", "Los pulmones"],
            correctIndex: 2,
            explanation: "La piel es el órgano más grande del cuerpo humano, cubriendo toda la superficie externa."
        }
    ]);

    const [teamAvatars, setTeamAvatars] = useState({});
    const [setupPhase, setSetupPhase] = useState('upload'); // upload, edit, avatar, game
    const inMatch = setupPhase === 'avatar' || setupPhase === 'game';
    const teams = inMatch && lockedTeams ? lockedTeams : liveTeams;
    useEffect(() => {
        setLockedTeams(inMatch ? liveTeams : null);
        // Sólo al entrar o salir de la partida, no con cada cambio de la lista.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inMatch]);
    const [projectorMode, setProjectorMode] = useState(false); // escenario a pantalla completa para proyectar
    const [openedSurprises, setOpenedSurprises] = useState({}); // { casilla: emoji } de las ya descubiertas
    const [streaks, setStreaks] = useState({}); // aciertos seguidos por equipo
    const [zoom, setZoom] = useState(null); // momento de zoom al tablero: { team, scores, caption, event, pendingTile }
    const zoomTimers = useRef([]);
    const projFsRef = useRef(false); // true si el escenario pidió pantalla completa

    // Audio volume control
    const [isMuted, setIsMuted] = useState(false);
    const prevVolume = useRef(audio.volume ?? 0.7);

    const timerRef = useRef(null);
    const handleTimeOutRef = useRef(null);
    // Pase al rebote programado tras un fallo o un tiempo agotado. Se guarda
    // para cancelarlo si el examen se cierra antes: si no, el rebote arrancaba
    // un reloj y sonaba el zumbido en la pantalla inicial.
    const roboTimeoutRef = useRef(null);
    const cancelRobo = () => {
        clearTimeout(roboTimeoutRef.current);
        roboTimeoutRef.current = null;
    };
    const audioRef = useRef(audio);

    const validateExamJSON = (data) => {
        if (!data.questions || !Array.isArray(data.questions)) {
            throw new Error("El archivo debe contener una lista llamada 'questions'.");
        }
        if (data.questions.length === 0) {
            throw new Error("La lista 'questions' no puede estar vacía.");
        }
        data.questions.forEach((q, idx) => {
            if (!q.text || typeof q.text !== 'string') {
                throw new Error(`La pregunta ${idx + 1} no tiene un texto válido.`);
            }
            if (!q.options || !Array.isArray(q.options) || q.options.length < 2) {
                throw new Error(`La pregunta ${idx + 1} debe tener al menos 2 opciones.`);
            }
            if (typeof q.correctIndex !== 'number' || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
                throw new Error(`La pregunta ${idx + 1} tiene un 'correctIndex' inválido (${q.correctIndex}). Debe corresponder al índice de una de sus opciones (0 a ${q.options.length - 1}).`);
            }
            if (q.image != null && typeof q.image !== 'string') {
                throw new Error(`La pregunta ${idx + 1} tiene una imagen inválida (debe ser una URL o quedar vacía).`);
            }
        });
    };

    // Build the playable exam from raw questions, applying shuffle settings.
    const buildExam = (questions) => {
        let qs = questions.map(q => ({ ...q, options: [...q.options] }));
        if (settings.shuffleOptions) {
            qs = qs.map(barajarOpciones);
        }
        if (settings.shuffleQuestions) {
            qs = RNG.shuffle(qs);
        }
        return { questions: qs, golden: chooseGolden(qs.length), surprises: makeSurprises() };
    };

    const clearZoom = () => {
        zoomTimers.current.forEach(clearTimeout);
        zoomTimers.current = [];
        setZoom(null);
    };

    // Reproduce una secuencia de cuadros en el zoom del tablero. Cada cuadro
    // fusiona su `state` con el anterior y se queda `hold` milisegundos.
    const playMoment = (frames) => {
        zoomTimers.current.forEach(clearTimeout);
        zoomTimers.current = [];
        let t = 0;
        frames.forEach((f) => {
            zoomTimers.current.push(setTimeout(() => {
                setZoom(prev => ({ ...(prev || {}), ...f.state }));
                if (f.sfx) audioRef.current.playSFX(f.sfx);
                if (f.confetti) confetti({ particleCount: 140, spread: 110, origin: { y: 0.5 }, zIndex: 2000 });
            }, t));
            t += f.hold;
        });
        zoomTimers.current.push(setTimeout(() => setZoom(null), t));
    };

    const resetScoreboards = () => {
        const initialScores = {};
        const initialVisual = {};
        const initialJokers = {};
        teams.forEach(item => {
            initialScores[item] = 0;
            initialVisual[item] = 0;
            initialJokers[item] = emptyJokers();
        });
        setScores(initialScores);
        setVisualScores(initialVisual);
        setUsedJokers(initialJokers);
        setOpenedSurprises({});
        setStreaks({});
        clearZoom();
    };

    // Stop audio/timer when the exam closes or component unmounts
    useEffect(() => {
        if (!exam) audio.stop();
        stopTimer();
        cancelRobo();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [exam]);

    // Keep handleTimeOut reference fresh to avoid stale closures inside the interval
    useEffect(() => {
        handleTimeOutRef.current = handleTimeOut;
        audioRef.current = audio;
    });

    // Al salir de la pestaña con un examen a medias, apaga la música de espera.
    useEffect(() => () => audioRef.current.stop(), []);
    useEffect(() => () => {
        zoomTimers.current.forEach(clearTimeout);
        clearTimeout(roboTimeoutRef.current);
    }, []);

    // Si el navegador sale de pantalla completa (Esc), el escenario se cierra con él.
    useEffect(() => {
        const onChange = () => {
            if (!document.fullscreenElement && projFsRef.current) {
                projFsRef.current = false;
                setProjectorMode(false);
            }
        };
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    // Al ir a otra pestaña a mitad de una pregunta: la música se apaga y el
    // reloj se pausa (abajo); al volver, ambos continúan donde estaban.
    const wasActiveRef = useRef(isActive);
    useEffect(() => {
        if (wasActiveRef.current === isActive) return;
        wasActiveRef.current = isActive;
        if (!isActive) {
            audioRef.current.stop();
        } else if (setupPhase === 'game' && exam && (activeTeam || roboTeam) && !feedback) {
            audioRef.current.play(selectedTrack);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive]);

    // Timer countdown. El intervalo solo resta; los efectos secundarios (tick,
    // zumbido, rebote) viven en el efecto de abajo para no ejecutarse dentro de
    // un updater de estado (React puede invocarlos dos veces en StrictMode).
    useEffect(() => {
        if (isTimerActive && isActive) {
            timerRef.current = setInterval(() => {
                setTimeLeft(prev => Math.max(0, prev - 1));
            }, 1000);
        }
        return () => clearInterval(timerRef.current);
    }, [isTimerActive, isActive, currentQuestion, activeTeam, roboTeam]);

    useEffect(() => {
        if (!isTimerActive) return;
        if (timeLeft <= 0) {
            stopTimer();
            if (handleTimeOutRef.current) handleTimeOutRef.current();
        } else if (timeLeft <= 4) {
            audioRef.current.playSFX('tick');
        }
    }, [timeLeft, isTimerActive]);

    const question = exam?.questions?.[currentQuestion];
    const isLastQuestion = !!exam && currentQuestion === exam.questions.length - 1;
    // El escenario solo existe durante la partida; fuera de ella el modo queda en pausa.
    const isStage = projectorMode && setupPhase === 'game' && !!exam;
    const isGolden = !!exam?.golden?.includes(currentQuestion) && !isLastQuestion;

    // Al terminar o cerrar la partida, suelta la pantalla completa.
    useEffect(() => {
        if (!isStage && projFsRef.current && document.fullscreenElement) {
            projFsRef.current = false;
            document.exitFullscreen().catch(() => {});
        }
    }, [isStage]);

    // Keyboard shortcuts for projector/classroom use: 1-9 answer, Enter advances feedback.
    useEffect(() => {
        // Oculto en otra pestaña, las teclas 1-9 no deben responder el examen.
        if (!isActive || setupPhase !== 'game' || !exam) return;
        const handler = (e) => {
            if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;

            // Con el zoom del tablero abierto, Enter / espacio / Esc lo cierran.
            if (zoom) {
                if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
                    e.preventDefault();
                    clearZoom();
                }
                return;
            }

            // Esc cierra el escenario (en pantalla completa lo hace el navegador).
            if (e.key === 'Escape' && isStage && !document.querySelector('[role="alertdialog"], [role="dialog"]')) {
                setProjectorMode(false);
                return;
            }

            if (feedback && feedback.type !== 'incorrect_temporary' && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault();
                advanceAfterFeedback();
                return;
            }

            const responder = roboTeam || activeTeam;
            const canAnswer = question && responder && !feedback && !isRevealing &&
                (!isLastQuestion || wagerConfirmed || roboTeam);
            if (canAnswer && /^[1-9]$/.test(e.key)) {
                const idx = parseInt(e.key, 10) - 1;
                if (idx < question.options.length && !hiddenOptions.includes(idx) && !wrongOptions.includes(idx)) {
                    e.preventDefault();
                    answer(idx, !!roboTeam);
                }
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isActive, setupPhase, exam, feedback, isRevealing, activeTeam, roboTeam, hiddenOptions, wrongOptions, wagerConfirmed, currentQuestion, zoom, isStage, isGolden, visualScores, streaks, openedSurprises, scores, wager, settings]);

    // Celebrate the podium when the game ends
    useEffect(() => {
        if (currentQuestion === -1 && exam) {
            const burst = () => confetti({ particleCount: 120, spread: 100, origin: { y: 0.4 } });
            burst();
            const t1 = setTimeout(burst, 500);
            const t2 = setTimeout(burst, 1100);
            return () => { clearTimeout(t1); clearTimeout(t2); };
        }
    }, [currentQuestion, exam]);

    const stopTimer = () => {
        setIsTimerActive(false);
        clearInterval(timerRef.current);
    };

    const handleTimeOut = () => {
        audio.stop();
        audio.playSFX('buzzer');
        if (navigator.vibrate) navigator.vibrate([300, 100, 300]);
        // Solo hay rebote en el turno original; si el tiempo se agota durante el
        // rebote, la pregunta se cierra en vez de encadenar rebotes sin fin.
        if (settings.rebote && !roboTeam) {
            setFeedback({ type: 'incorrect_temporary', msg: `⏳ ¡TIEMPO AGOTADO para ${activeTeam || 'el equipo'}! Pasando al rebote...` });
            roboTimeoutRef.current = setTimeout(() => { roboTimeoutRef.current = null; startRoboPhase(); }, 1800);
        } else {
            setRoboTeam(null);
            setFeedback({ type: 'incorrect', msg: '⏳ ¡TIEMPO AGOTADO! ' + RNG.getFlavor('wrong'), explanation: question?.explanation || "" });
        }
    };

    // ---- Audio controls ----
    const toggleMute = () => {
        if (isMuted) {
            audio.changeVolume(prevVolume.current || 0.7);
            setIsMuted(false);
        } else {
            prevVolume.current = audio.volume;
            audio.changeVolume(0);
            setIsMuted(true);
        }
        audio.playSFX('click');
    };

    // ---- Jokers ----
    const useFiftyFifty = () => {
        if (!question || !activeTeam) return;
        const incorrect = question.options.map((_, i) => i).filter(i => i !== question.correctIndex);
        const toHide = RNG.shuffle(incorrect).slice(0, Math.min(2, incorrect.length));
        setHiddenOptions(toHide);
        setUsedJokers(prev => ({ ...prev, [activeTeam]: { ...(prev[activeTeam] || emptyJokers()), fifty: true } }));
        audio.playSFX('click');
    };

    const useShield = () => {
        if (!activeTeam) return;
        setActiveJoker('shield');
        setUsedJokers(prev => ({ ...prev, [activeTeam]: { ...(prev[activeTeam] || emptyJokers()), shield: true } }));
        audio.playSFX('click');
        if (navigator.vibrate) navigator.vibrate(60);
    };

    const useFreeze = () => {
        if (!activeTeam) return;
        stopTimer();
        setUsedJokers(prev => ({ ...prev, [activeTeam]: { ...(prev[activeTeam] || emptyJokers()), freeze: true } }));
        audio.playSFX('boing');
        if (navigator.vibrate) navigator.vibrate(60);
    };

    // ---- Editor ----
    const handleFileUpload = (e) => {
        const file = e.target.files[0];
        // Permite volver a elegir el mismo archivo tras corregirlo.
        e.target.value = '';
        if (!file) return;
        const reader = new FileReader();
        reader.onload = async (evt) => {
            try {
                const data = JSON.parse(evt.target.result);
                validateExamJSON(data);

                setExam(buildExam(data.questions));
                setEditedQuestions(data.questions);
                setExamName(file.name.replace(/\.json$/i, ''));
                setCurrentExamId(null);
                setCurrentQuestion(0);
                setFeedback(null);
                resetScoreboards();

                audio.playSFX('intro');
                setSetupPhase('avatar');
            } catch (err) {
                audio.playSFX('incorrect');
                await alert("Error en el archivo", err.message || "El archivo JSON no es válido o tiene un formato incorrecto.");
            }
        };
        reader.readAsText(file);
    };

    const addQuestion = () => {
        setEditedQuestions(prev => [
            ...prev,
            { text: "", options: ["Opción A", "Opción B", "Opción C", "Opción D"], correctIndex: 0, explanation: "" }
        ]);
        audio.playSFX('click');
    };

    const duplicateQuestion = (index) => {
        setEditedQuestions(prev => {
            const copy = { ...prev[index], options: [...prev[index].options] };
            const next = [...prev];
            next.splice(index + 1, 0, copy);
            return next;
        });
        audio.playSFX('click');
    };

    const moveQuestion = (index, dir) => {
        setEditedQuestions(prev => {
            const target = index + dir;
            if (target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[index], next[target]] = [next[target], next[index]];
            return next;
        });
        audio.playSFX('click');
    };

    const removeQuestion = (index) => {
        setEditedQuestions(prev => prev.filter((_, idx) => idx !== index));
        audio.playSFX('click');
    };

    const updateQuestion = (index, field, value) => {
        setEditedQuestions(prev => prev.map((q, idx) => (idx === index ? { ...q, [field]: value } : q)));
    };

    const updateOption = (qIndex, oIndex, value) => {
        setEditedQuestions(prev => prev.map((q, idx) => {
            if (idx !== qIndex) return q;
            const newOpts = [...q.options];
            newOpts[oIndex] = value;
            return { ...q, options: newOpts };
        }));
    };

    const addOption = (qIndex) => {
        setEditedQuestions(prev => prev.map((q, idx) => {
            if (idx !== qIndex || q.options.length >= 4) return q;
            return { ...q, options: [...q.options, `Opción ${String.fromCharCode(65 + q.options.length)}`] };
        }));
        audio.playSFX('click');
    };

    const removeOption = (qIndex, oIndex) => {
        setEditedQuestions(prev => prev.map((q, idx) => {
            if (idx !== qIndex || q.options.length <= 2) return q;
            const newOpts = q.options.filter((_, oi) => oi !== oIndex);
            let newCorrect = q.correctIndex;
            if (oIndex === q.correctIndex) newCorrect = 0;
            else if (oIndex < q.correctIndex) newCorrect = q.correctIndex - 1;
            return { ...q, options: newOpts, correctIndex: newCorrect };
        }));
        audio.playSFX('click');
    };

    const handleQuestionImage = async (qIndex, file) => {
        if (!file) return;
        try {
            const dataUrl = await readImageAsDataURL(file);
            updateQuestion(qIndex, 'image', dataUrl);
            audio.playSFX('click');
        } catch (err) {
            audio.playSFX('incorrect');
            await alert('Imagen no válida', err.message || 'No se pudo procesar la imagen.');
        }
    };

    const saveAndStart = async () => {
        try {
            const data = { questions: editedQuestions };
            validateExamJSON(data);

            setExam(buildExam(editedQuestions));
            setCurrentQuestion(0);
            setFeedback(null);
            resetScoreboards();

            audio.playSFX('intro');
            setSetupPhase('avatar');
        } catch (err) {
            audio.playSFX('incorrect');
            await alert("Error en el examen", err.message || "Las preguntas no son válidas.");
        }
    };

    const exportExamJSON = () => {
        try {
            const data = { questions: editedQuestions };
            validateExamJSON(data);
            const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `examen-herramientas-didacticas-${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            audio.playSFX('correct');
        } catch (err) {
            audio.playSFX('incorrect');
            alert("Error al exportar", err.message || "Las preguntas tienen errores y no se pueden exportar.");
        }
    };

    const playDemo = () => {
        setExam(buildExam(DEMO_QUESTIONS));
        setEditedQuestions(DEMO_QUESTIONS);
        setExamName('Examen de ejemplo');
        setCurrentExamId(null);
        setCurrentQuestion(0);
        setFeedback(null);
        resetScoreboards();
        audio.playSFX('intro');
        setSetupPhase('avatar');
    };

    // Pegar preguntas en texto: se revisan en el editor antes de jugar.
    const importPasted = async () => {
        const { questions, errors } = parseExamText(pasteText);
        if (errors.length > 0) {
            audio.playSFX('incorrect');
            return await alert('Revisa el texto', errors.slice(0, 3).join(' '));
        }
        setEditedQuestions(questions);
        setExamName('');
        setCurrentExamId(null);
        audio.playSFX('click');
        setSetupPhase('edit');
    };

    const startEditing = () => {
        audio.playSFX('click');
        if (exam && exam.questions) setEditedQuestions(exam.questions);
        setSetupPhase('edit');
    };

    // ---- Biblioteca local de exámenes ----
    const refreshExams = useCallback(async () => {
        try {
            setSavedExams(await listExams());
        } catch (err) {
            console.warn('No se pudo leer la biblioteca de exámenes:', err);
        }
    }, []);

    useEffect(() => { refreshExams(); }, [refreshExams]);
    // El respaldo puede traer exámenes nuevos mientras esta pestaña está abierta.
    useEffect(() => {
        window.addEventListener('examenes-cambiaron', refreshExams);
        return () => window.removeEventListener('examenes-cambiaron', refreshExams);
    }, [refreshExams]);

    const saveToLibrary = async () => {
        try {
            validateExamJSON({ questions: editedQuestions });
        } catch (err) {
            return await alert('No se puede guardar', err.message || 'Las preguntas tienen errores.');
        }
        const name = examName.trim() || `Examen ${new Date().toLocaleDateString()}`;
        try {
            const saved = await saveExam({ id: currentExamId, name, questions: editedQuestions });
            setCurrentExamId(saved.id);
            setExamName(saved.name);
            await refreshExams();
            audio.playSFX('correct');
            notify(`Examen "${saved.name}" guardado`, 'achievement', '📚');
        } catch (err) {
            await alert('Error al guardar', err.message || 'No se pudo guardar el examen en este dispositivo.');
        }
    };

    const loadExamToEdit = async (id) => {
        try {
            const rec = await getExam(id);
            if (!rec) return;
            setEditedQuestions(rec.questions);
            setExamName(rec.name);
            setCurrentExamId(rec.id);
            setSetupPhase('edit');
            audio.playSFX('click');
        } catch (err) {
            await alert('Error', err.message || 'No se pudo abrir el examen.');
        }
    };

    const playSavedExam = async (id) => {
        try {
            const rec = await getExam(id);
            if (!rec) return;
            validateExamJSON({ questions: rec.questions });
            setExam(buildExam(rec.questions));
            setEditedQuestions(rec.questions);
            setExamName(rec.name);
            setCurrentExamId(rec.id);
            setCurrentQuestion(0);
            setFeedback(null);
            resetScoreboards();
            audio.playSFX('intro');
            setSetupPhase('avatar');
        } catch (err) {
            await alert('No se puede jugar', err.message || 'El examen guardado tiene errores.');
        }
    };

    const deleteSavedExam = async (id, name) => {
        const ok = await confirm('Borrar examen', `¿Borrar el examen "${name}" de la biblioteca? Esta acción no se puede deshacer.`);
        if (!ok) return;
        try {
            await deleteExam(id);
            if (currentExamId === id) setCurrentExamId(null);
            await refreshExams();
        } catch (err) {
            await alert('Error', err.message || 'No se pudo borrar el examen.');
        }
    };

    const newExamDraft = () => {
        setEditedQuestions([{ text: "", options: ["Opción A", "Opción B", "Opción C", "Opción D"], correctIndex: 0, explanation: "" }]);
        setExamName('');
        setCurrentExamId(null);
        audio.playSFX('click');
    };

    // ---- Gameplay ----
    const nextTurn = async (isLast = isLastQuestion) => {
        if (teams.length === 0) {
            return await alert("Sin equipos", "Ingresa nombres o equipos en la pestaña Sorteo para asignar turnos.");
        }

        setActiveJoker(null);
        setWrongOptions([]);
        setHiddenOptions([]);
        setWagerConfirmed(false);
        setWager(0);
        setFeedback(null);
        setRoboTeam(null);

        audio.play(selectedTrack);
        const chosen = RNG.pick(teams, "exam_turn");
        setActiveTeam(chosen);

        if (settings.timer && !settings.quickMode && !isLast) {
            setTimeLeft(settings.duration);
            setIsTimerActive(true);
        }

        if (navigator.vibrate) navigator.vibrate(80);
    };

    const startRoboPhase = () => {
        stopTimer();
        const otherTeams = teams.filter(t => t !== activeTeam);
        if (otherTeams.length === 0) {
            // Sin otro equipo al que rebotar (p. ej. un solo equipo jugando):
            // se cierra la pregunta como incorrecta en vez de dejar el rebote colgado.
            audio.playSFX('incorrect_heavy');
            setFeedback({
                type: 'incorrect',
                msg: `¡Incorrecto! ${RNG.getFlavor('wrong')}`,
                explanation: question?.explanation || ""
            });
            setRoboTeam(null);
            return;
        }

        const robo = otherTeams[RNG.pickBalancedIndex(otherTeams.length, "robo_balance")];
        setRoboTeam(robo);
        setFeedback(null); // keep options clickable for the rebound team

        if (settings.timer) {
            setTimeLeft(10); // Less time for rebound tension
            setIsTimerActive(true);
        }

        audio.playSFX('boing');
        if (navigator.vibrate) navigator.vibrate(100);
    };

    const revealAnswer = async () => {
        if (!question) return;
        stopTimer();
        audio.stop();
        const reveal = () => setFeedback({
            type: 'revealed',
            msg: '👁️ Respuesta revelada por el docente',
            explanation: question.explanation || ""
        });
        if (settings.suspense) {
            setIsRevealing(true);
            audio.playSFX('drumroll');
            await new Promise(r => setTimeout(r, 1500));
            setIsRevealing(false);
        }
        reveal();
        setRoboTeam(null);
    };

    const advanceAfterFeedback = () => {
        setFeedback(null);
        setActiveTeam(null);
        setRoboTeam(null);
        setHiddenOptions([]);
        setWrongOptions([]);
        setActiveJoker(null);
        setWagerConfirmed(false);
        setWager(0);
        if (currentQuestion >= exam.questions.length - 1) {
            setCurrentQuestion(-1);
            audio.stop();
            audio.playSFX('intro');
        } else {
            setCurrentQuestion(prev => prev + 1);
        }
    };

    const answer = async (optionIndex, isRobo = false) => {
        const team = isRobo ? roboTeam : activeTeam;
        if (!team || !question) return;

        const isCorrect = optionIndex === question.correctIndex;
        stopTimer();
        audio.stop();

        if (settings.suspense && !isRobo) {
            setIsRevealing(true);
            audio.playSFX('drumroll');
            await new Promise(r => setTimeout(r, 2500));
            setIsRevealing(false);
        }

        if (isCorrect) {
            let xp = isRobo ? 5 : 10;
            let speedBonusMsg = "";

            if (!isRobo && settings.timer && !settings.quickMode && timeLeft >= (settings.duration - 7)) {
                xp += 3;
                speedBonusMsg = " ⚡ ¡BONO DE VELOCIDAD! (+3 XP)";
            }

            // Gran Final: con apuesta se gana lo apostado (sin bono de velocidad);
            // con apuesta 0 se conserva el premio base para no dar "+0 XP".
            if (isLastQuestion && !isRobo && wagerConfirmed && wager > 0) {
                xp = wager;
                speedBonusMsg = "";
            }

            // Pregunta dorada: el premio se duplica.
            let goldenMsg = "";
            if (isGolden) {
                xp *= 2;
                goldenMsg = " ⭐ ¡PREGUNTA DORADA x2!";
            }

            // Racha: cada tres aciertos seguidos del equipo, impulso extra en el tablero.
            const streak = (streaks[team] || 0) + 1;
            const streakBonus = streak % 3 === 0 ? 4 : 0;
            setStreaks(prev => ({ ...prev, [team]: streak }));
            const streakMsg = streakBonus ? ` 🔥 ¡RACHA x${streak}!` : "";

            // El tablero tiene 100 casillas y cada pregunta la responde UN solo
            // equipo: el avance se escala a los turnos que le tocan a cada equipo
            // (preguntas ÷ equipos). El extra aleatorio es no-negativo para que
            // quien acierte todos sus turnos llegue garantizado a la meta.
            const totalQuestions = exam?.questions.length || 10;
            const turnsPerTeam = Math.max(1, Math.floor(totalQuestions / Math.max(1, teams.length)));
            const baseVisual = 100 / turnsPerTeam;
            const visualMove = baseVisual + RNG.int(0, 4) + (isGolden ? 3 : 0) + streakBonus;
            const fromRaw = visualScores[team] || 0;
            const toRaw = fromRaw + visualMove;
            const changes = { [team]: toRaw };

            // Casilla sorpresa: se activa la primera aún cerrada que el equipo
            // cruce o pise en este avance.
            const fromTile = Math.floor(fromRaw);
            const toTile = Math.min(99, Math.floor(toRaw));
            const hit = (exam?.surprises || []).find(pos => !openedSurprises[pos] && pos > fromTile && pos <= toTile);
            let sorpresa = null;
            let sorpresaMsg = "";
            if (hit !== undefined) {
                const others = teams.filter(t => t !== team);
                sorpresa = pickSorpresa(others.length === 0);
                if (sorpresa.id === 'cohete') changes[team] = toRaw + COHETE_PASOS;
                if (sorpresa.id === 'cascara') changes[team] = Math.max(0, toRaw - CASCARA_PASOS);
                if (sorpresa.id === 'regalo') xp += REGALO_XP;
                if (sorpresa.id === 'torbellino') {
                    const other = RNG.pick(others, 'torbellino');
                    changes[team] = visualScores[other] || 0;
                    changes[other] = toRaw;
                }
                setOpenedSurprises(prev => ({ ...prev, [hit]: sorpresa.emoji }));
                sorpresaMsg = ` ${sorpresa.emoji} ¡Casilla sorpresa: ${sorpresa.label.replace(/[¡!]/g, '')}! ${sorpresa.detail}.`;
            }

            setScores(prev => ({ ...prev, [team]: (prev[team] || 0) + xp }));
            setVisualScores(prev => ({ ...prev, ...changes }));

            if (isStage) {
                const antes = { ...visualScores };
                const pasos = Math.round(visualMove);
                const extras = [isGolden ? '⭐ dorada' : '', streakBonus ? `🔥 racha x${streak}` : ''].filter(Boolean).join(' · ');
                const frames = [
                    { state: { team, scores: antes, caption: `🎯 ¡Acertó ${team}!`, event: null, pendingTile: hit }, hold: 800 },
                    { state: { scores: { ...antes, [team]: toRaw }, caption: `${team} avanza ${pasos} casilla${pasos === 1 ? '' : 's'}${extras ? ` · ${extras}` : ''}` }, hold: sorpresa ? 2100 : 2600, sfx: 'boing' },
                ];
                if (sorpresa) {
                    frames.push({
                        state: { scores: { ...antes, ...changes }, caption: `${sorpresa.emoji} ${sorpresa.label} ${sorpresa.detail}`, event: sorpresa, pendingTile: undefined },
                        hold: 2800, sfx: 'correct_alt', confetti: true,
                    });
                }
                playMoment(frames);
            }

            if (navigator.vibrate) navigator.vibrate([60, 30, 60]);
            confetti({ particleCount: 100, spread: 70, origin: { y: 0.6 } });
            audio.playSFX('correct');

            if (isLastQuestion) {
                setTimeout(() => audio.playSFX('victory'), 800);
            } else {
                audio.playSFX('applause');
            }

            setFeedback({
                type: 'correct',
                msg: RNG.getFlavor('correct') + ` +${xp} XP.${speedBonusMsg}${goldenMsg}${streakMsg}${sorpresaMsg}`,
                explanation: question.explanation || ""
            });
            setRoboTeam(null);
        } else {
            setWrongOptions(prev => [...prev, optionIndex]);
            if (navigator.vibrate) navigator.vibrate(200);

            const shieldProtected = !isRobo && activeJoker === 'shield';

            let xpLoss = 0;
            if (isLastQuestion && !isRobo && wagerConfirmed) {
                xpLoss = wager;
                setScores(prev => ({ ...prev, [team]: Math.max(0, (prev[team] || 0) - xpLoss) }));
            }

            setStreaks(prev => ({ ...prev, [team]: 0 }));

            if (!shieldProtected) {
                const setback = (isLastQuestion && !isRobo && wagerConfirmed) ? Math.round(wager / 2) : RNG.int(1, 3);
                const antes = { ...visualScores };
                const despues = Math.max(0, (visualScores[team] || 0) - setback);
                setVisualScores(prev => ({ ...prev, [team]: Math.max(0, (prev[team] || 0) - setback) }));
                if (isStage && setback > 0 && (visualScores[team] || 0) > 0) {
                    playMoment([
                        { state: { team, scores: antes, caption: `😬 Falló ${team}`, event: null, pendingTile: undefined }, hold: 700 },
                        { state: { scores: { ...antes, [team]: despues }, caption: `${team} retrocede ${setback} casilla${setback === 1 ? '' : 's'}` }, hold: 1700, sfx: 'boing' },
                    ]);
                }
            }

            const shieldMsg = shieldProtected ? " 🛡️ ¡El Escudo evitó penalizaciones!" : "";
            const wagerMsg = xpLoss > 0 ? ` Perdió ${xpLoss} XP.` : "";

            if (!isRobo && settings.rebote) {
                audio.playSFX('incorrect');
                setFeedback({ type: 'incorrect_temporary', msg: `¡Incorrecto para ${team}!${shieldMsg}${wagerMsg} Pasando al rebote...` });
                roboTimeoutRef.current = setTimeout(() => { roboTimeoutRef.current = null; startRoboPhase(); }, 1800);
            } else {
                audio.playSFX('incorrect_heavy');
                setFeedback({
                    type: 'incorrect',
                    msg: `¡Incorrecto! ${RNG.getFlavor('wrong')}${shieldMsg}${wagerMsg}`,
                    explanation: question.explanation || ""
                });
                setRoboTeam(null);
                if (isLastQuestion) setTimeout(() => audio.playSFX('lose'), 1200);
            }
        }
    };

    const exportResults = () => {
        const standings = Object.entries(scores)
            .sort((a, b) => b[1] - a[1])
            .map(([team, xp], i) => ({ posicion: i + 1, equipo: team, xp }));
        const blob = new Blob([JSON.stringify({ fecha: new Date().toISOString(), resultados: standings }, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `resultados-examen-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        audio.playSFX('correct');
    };

    const replaySameTeams = () => {
        resetScoreboards();
        setExam(buildExam(editedQuestions));
        setCurrentQuestion(0);
        setFeedback(null);
        setActiveTeam(null);
        setRoboTeam(null);
        setSetupPhase('game');
        audio.playSFX('intro');
        // currentQuestion pasa a 0 en este mismo ciclo: la "última" es la única.
        nextTurn(editedQuestions.length === 1);
    };

    const renderAvatar = (team, size = 24) => {
        const av = teamAvatars[team];
        if (isImageAvatar(av)) {
            return <img src={av} alt={team} style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover' }} />;
        }
        return <span style={{ fontSize: `${size * 0.8}px`, lineHeight: 1 }}>{av || '👤'}</span>;
    };

    const fmtClock = (secs) => {
        const t = Math.max(0, Math.ceil(secs));
        return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    };

    const toggleProjector = async () => {
        audio.playSFX('click');
        const next = !projectorMode;
        setProjectorMode(next);
        try {
            if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
                projFsRef.current = true;
            } else if (!next && document.fullscreenElement && projFsRef.current) {
                projFsRef.current = false;
                await document.exitFullscreen();
            }
        } catch {
            // Sin pantalla completa el escenario igual cubre toda la ventana.
        }
    };

    const showQuestionBlock = question && (activeTeam || roboTeam) && (!isLastQuestion || wagerConfirmed || roboTeam);

    // Projector mode: question + options take a wide main column with bigger
    // text; ranking and board collapse into a narrow side column.
    const dashStyle = isStage
        ? {
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.55fr) minmax(0, 1fr)',
            gridTemplateRows: 'auto minmax(0, 1fr) auto',
            gridTemplateAreas: '"main clock" "main board" "main rank"',
            gap: 'clamp(0.5rem, 1.2vw, 1.4rem)',
            alignItems: 'stretch'
        }
        : {
            display: 'grid',
            gridTemplateColumns: 'minmax(100px, 0.6fr) 2fr 1.6fr',
            gap: 'clamp(0.5rem, 1.2vw, 1.5rem)',
            alignItems: 'start'
        };
    const questionFont = isStage ? 'clamp(1.5rem, 3vw, 3.4rem)' : 'clamp(1.05rem, 2.1vw, 2rem)';
    const optionFont = isStage ? 'clamp(1.15rem, 2.1vw, 2.4rem)' : 'clamp(0.95rem, 1.5vw, 1.45rem)';

    return (
        <div className="grid">
            <div className={`card full-width${isStage ? ' exam-stage' : ''}`} style={{ gridColumn: 'span 2' }}>
                <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <h2>{isStage && currentQuestion >= 0 ? `Pregunta ${currentQuestion + 1} / ${exam.questions.length}` : setupPhase === 'upload' ? 'Preparar examen' : 'Examen grupal'}</h2>
                    <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                        <div style={{ position: 'relative' }}>
                            <button
                                className="btn"
                                aria-expanded={showMusicMenu}
                                onClick={() => {
                                    audio.unlock();
                                    audio.playSFX('click');
                                    setShowMusicMenu(!showMusicMenu);
                                }}
                            >
                                <Music size={16} aria-hidden /> Música
                            </button>
                            <AnimatePresence>
                                {showMusicMenu && (
                                    <motion.div
                                        initial={{ opacity: 0, y: -10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, y: -10 }}
                                        style={{ position: 'absolute', top: '100%', right: 0, marginTop: '10px', background: 'var(--bg)', border: '3px solid var(--line)', padding: '12px', borderRadius: '16px', zIndex: 1000, display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '230px', boxShadow: '0 15px 30px rgba(0,0,0,0.3)' }}
                                    >
                                        <div style={{ fontSize: '0.8rem', fontWeight: 'bold', marginBottom: '2px', color: 'var(--muted)' }}>Elegir pista:</div>
                                        {Object.entries(WAITING_TRACKS).map(([key, track]) => (
                                            <button key={key} style={{ padding: '8px', background: selectedTrack === key ? 'var(--primary)' : 'transparent', color: selectedTrack === key ? 'white' : 'var(--text)', border: 'none', borderRadius: '8px', cursor: 'pointer', textAlign: 'left', fontWeight: selectedTrack === key ? 'bold' : 'normal' }} onClick={() => { setSelectedTrack(key); audio.play(key); }}>
                                                {track.name}
                                            </button>
                                        ))}
                                        <div className="divider" style={{ margin: '6px 0' }}></div>
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                            <button className="btn btn-sm" onClick={toggleMute} aria-label={isMuted ? 'Activar sonido' : 'Silenciar'}>
                                                {isMuted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
                                            </button>
                                            <input
                                                type="range" min="0" max="1" step="0.05"
                                                value={isMuted ? 0 : (audio.volume ?? 0.7)}
                                                onChange={e => {
                                                    const v = parseFloat(e.target.value);
                                                    audio.changeVolume(v);
                                                    setIsMuted(v === 0);
                                                }}
                                                style={{ flex: 1 }}
                                            />
                                        </div>
                                        <button className="btn" style={{ padding: '6px', marginTop: '4px' }} onClick={() => { audio.stop(); }}>
                                            <Square size={14} aria-hidden /> Detener música
                                        </button>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                        {setupPhase === 'game' && (
                            <button className="btn danger" onClick={async () => {
                                if (await confirm('¿Cerrar el examen?', '¿Seguro que quieres cerrar el examen? Se perderá el progreso.')) {
                                    setExam(null);
                                    setSetupPhase('upload');
                                }
                            }}><X size={16} aria-hidden /> Cerrar examen</button>
                        )}
                        {setupPhase === 'game' && (
                            <button
                                className={`btn${projectorMode ? ' selected' : ''}`}
                                aria-pressed={projectorMode}
                                onClick={toggleProjector}
                            >
                                {projectorMode ? <><Minimize2 size={16} aria-hidden /> Salir de proyector</> : <><Maximize2 size={16} aria-hidden /> Modo proyector</>}
                            </button>
                        )}
                    </div>
                </div>

                {/* ===================== UPLOAD PHASE ===================== */}
                {setupPhase === 'upload' && (
                    <div>
                        <p className="muted" style={{ marginBottom: '0.5rem' }}>
                            Crea las preguntas con el editor o sube un archivo JSON. Juegan por equipos, con tablero, música y efectos.
                        </p>
                        <p className="exam-teams-line">
                            Equipos: <strong>{liveTeams.length}</strong> — {liveTeams.slice(0, 6).join(', ')}{liveTeams.length > 6 ? '…' : ''}
                            <span className="muted"> (se toman de la lista del Sorteo)</span>
                        </p>
                        <ol className="exam-steps" aria-label="Cómo funciona">
                            <li><strong>Preguntas</strong> — escríbelas en el editor, sube un JSON o usa el ejemplo</li>
                            <li><strong>Personajes</strong> — cada equipo elige uno (o al azar)</li>
                            <li><strong>¡A jugar!</strong> — «Asignar turno» y el equipo responde</li>
                        </ol>
                        <div className="row" style={{ margin: '15px 0', flexWrap: 'wrap', gap: '10px' }}>
                            <button className="btn good" onClick={playDemo}>
                                <Play size={16} aria-hidden /> Probar con un ejemplo
                            </button>
                            <input type="file" accept=".json" onChange={handleFileUpload} style={{ display: 'none' }} id="json-upload-input" />
                            <label htmlFor="json-upload-input" className="btn" style={{ cursor: 'pointer' }}>
                                <Upload size={16} aria-hidden /> Subir archivo JSON
                            </label>
                            <button className="btn primary" onClick={startEditing}>
                                <PencilRuler size={16} aria-hidden /> Diseñar examen
                            </button>
                            <button className="btn" onClick={() => setShowGuide(!showGuide)}>
                                {showGuide ? 'Ocultar guía' : 'Ver estructura JSON'}
                            </button>
                            <button className="btn" onClick={async () => {
                                const template = {
                                    questions: [
                                        { text: "¿Pregunta de ejemplo?", options: ["A", "B", "C", "D"], correctIndex: 0, explanation: "Retroalimentación opcional." }
                                    ]
                                };
                                try {
                                    await navigator.clipboard.writeText(JSON.stringify(template, null, 2));
                                    alert("Copiado al portapapeles", "Pega el código en un archivo .json");
                                } catch {
                                    alert("No se pudo copiar", "Tu navegador bloqueó el portapapeles. Usa «Ver estructura JSON» y copia el ejemplo a mano.");
                                }
                            }}>
                                <Copy size={16} aria-hidden /> Copiar plantilla
                            </button>
                        </div>

                        {savedExams.length > 0 && (
                            <div style={{ marginBottom: '1rem' }}>
                                <h3 style={{ marginBottom: '0.5rem' }}>Mis exámenes guardados</h3>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '240px', overflowY: 'auto' }}>
                                    {savedExams.map(ex => (
                                        <div key={ex.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '8px 12px', background: 'var(--bg-secondary)', border: '2px solid var(--line)', borderRadius: '12px', flexWrap: 'wrap' }}>
                                            <div style={{ flex: 1, minWidth: '140px' }}>
                                                <div style={{ fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ex.name}</div>
                                                <div className="muted" style={{ fontSize: '0.75rem' }}>{ex.count} pregunta(s)</div>
                                            </div>
                                            <button className="btn btn-sm good" onClick={() => playSavedExam(ex.id)}><Play size={14} aria-hidden /> Jugar</button>
                                            <button className="btn btn-sm" onClick={() => loadExamToEdit(ex.id)}><Pencil size={14} aria-hidden /> Editar</button>
                                            <button className="btn btn-sm danger" onClick={() => deleteSavedExam(ex.id, ex.name)} title="Borrar examen" aria-label={`Borrar ${ex.name}`}><Trash2 size={16} aria-hidden /></button>
                                        </div>
                                    ))}
                                </div>
                                <div className="divider"></div>
                            </div>
                        )}

                        {showGuide && (
                            <div className="smallout" style={{ textAlign: 'left', background: 'var(--bg-secondary)', border: '2px dashed var(--line)', color: 'var(--text)', padding: '1rem', borderRadius: '12px' }}>
                                <strong>Estructura requerida:</strong>
                                <pre style={{ fontSize: '12px', marginTop: '10px', color: 'var(--memphis-purple)', background: 'rgba(0,0,0,0.05)', padding: '10px', borderRadius: '8px' }}>
{`{
  "questions": [
    {
      "text": "¿Pregunta?",
      "image": "https://ejemplo.com/imagen.png",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "Retroalimentación de la pregunta."
    }
  ]
}`}
                                </pre>
                                <div style={{ marginTop: '8px' }}>El campo <strong>image</strong> es opcional (una URL, o añádela desde el editor para incrustarla y que funcione sin conexión).</div>
                            </div>
                        )}

                        <div className="paste-box">
                            <h3>Pegar preguntas como texto</h3>
                            <p className="muted">
                                Escribe la pregunta, una opción por línea con su letra y marca la correcta con <strong>*</strong>.
                                Separa cada pregunta con una línea en blanco. La línea «Explicación:» es opcional.
                            </p>
                            <textarea
                                rows={8}
                                value={pasteText}
                                onChange={e => setPasteText(e.target.value)}
                                placeholder={EJEMPLO_TEXTO}
                                aria-label="Preguntas en texto"
                            />
                            <div className="row" style={{ marginTop: '0.6rem' }}>
                                <button className="btn primary" onClick={importPasted} disabled={!pasteText.trim()}>
                                    <PencilRuler size={16} aria-hidden /> Revisar en el editor
                                </button>
                                <button className="btn" onClick={() => setPasteText(EJEMPLO_TEXTO)}>Usar ejemplo</button>
                            </div>
                        </div>

                        <div className="divider"></div>
                        <h3>Ajustes del juego</h3>
                        <div className="settings-grid">
                            <label className="check-row">
                                <input type="checkbox" checked={settings.timer} onChange={e => setSettings({ ...settings, timer: e.target.checked })} />
                                Temporizador ({settings.duration}s)
                            </label>
                            <label className="check-row">
                                <input type="checkbox" checked={settings.rebote} onChange={e => setSettings({ ...settings, rebote: e.target.checked })} />
                                Rebote a otro equipo si fallan
                            </label>
                            <label className="check-row">
                                <input type="checkbox" checked={settings.jokers} onChange={e => setSettings({ ...settings, jokers: e.target.checked })} />
                                Comodines (50/50, escudo, congelar)
                            </label>
                            <label className="check-row">
                                <input type="checkbox" checked={settings.suspense} onChange={e => setSettings({ ...settings, suspense: e.target.checked })} />
                                Suspenso (redoble)
                            </label>
                            <label className="check-row">
                                <input type="checkbox" checked={settings.quickMode} onChange={e => setSettings({ ...settings, quickMode: e.target.checked })} />
                                Modo rápido (sin tiempo)
                            </label>
                            <label className="check-row">
                                <input type="checkbox" checked={settings.shuffleQuestions} onChange={e => setSettings({ ...settings, shuffleQuestions: e.target.checked })} />
                                Barajar preguntas
                            </label>
                            <label className="check-row">
                                <input type="checkbox" checked={settings.shuffleOptions} onChange={e => setSettings({ ...settings, shuffleOptions: e.target.checked })} />
                                <span>
                                    Barajar respuestas
                                    <span className="setting-hint">Cambia el orden de A, B, C, D en cada pregunta</span>
                                </span>
                            </label>
                            {settings.timer && (
                                <div className="exam-duration">
                                    <input
                                        type="range" min="5" max="120" step="5"
                                        aria-label="Duración por pregunta"
                                        value={settings.duration}
                                        onChange={e => setSettings({ ...settings, duration: parseInt(e.target.value) })}
                                    />
                                    <span>{settings.duration} s</span>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* ===================== EDIT PHASE ===================== */}
                {setupPhase === 'edit' && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', marginTop: '1rem' }}>
                        <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                                <button className="btn" onClick={addQuestion}><Plus size={16} aria-hidden /> Añadir pregunta</button>
                                <button className="btn primary" onClick={saveAndStart}><Play size={16} aria-hidden /> Guardar y jugar</button>
                                <input
                                    type="text"
                                    value={examName}
                                    onChange={e => setExamName(e.target.value)}
                                    placeholder="Nombre del examen"
                                    style={{ minWidth: '150px' }}
                                />
                                <button className="btn" onClick={saveToLibrary} disabled={editedQuestions.length === 0}><Save size={16} aria-hidden /> Guardar en biblioteca</button>
                                <button className="btn" onClick={newExamDraft} title="Empezar un examen nuevo en blanco">🆕 Nuevo</button>
                                <button className="btn" onClick={exportExamJSON} disabled={editedQuestions.length === 0}><Download size={16} aria-hidden /> Exportar JSON</button>
                                <span className="pill" style={{ fontSize: '0.8rem' }}>{editedQuestions.length} pregunta{editedQuestions.length !== 1 ? 's' : ''}</span>
                            </div>
                            <button className="btn" onClick={() => setSetupPhase('upload')}><ArrowLeft size={16} aria-hidden /> Volver</button>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem', maxHeight: '60vh', overflowY: 'auto', paddingRight: '5px' }}>
                            {editedQuestions.map((q, qIdx) => (
                                <div key={qIdx} className="card" style={{ background: 'var(--bg-secondary)', border: '2px solid var(--line)', padding: '1rem', position: 'relative', marginBottom: '0.5rem' }}>
                                    <div className="row" style={{ justifyContent: 'space-between', marginBottom: '0.8rem', flexWrap: 'wrap', gap: '8px' }}>
                                        <h4 style={{ margin: 0, color: 'var(--primary)', fontWeight: 900 }}>Pregunta #{qIdx + 1}</h4>
                                        <div style={{ display: 'flex', gap: '6px' }}>
                                            <button className="btn" style={{ padding: '2px 8px', fontSize: '0.8rem' }} disabled={qIdx === 0} onClick={() => moveQuestion(qIdx, -1)} title="Subir">▲</button>
                                            <button className="btn" style={{ padding: '2px 8px', fontSize: '0.8rem' }} disabled={qIdx === editedQuestions.length - 1} onClick={() => moveQuestion(qIdx, 1)} title="Bajar">▼</button>
                                            <button className="btn" style={{ padding: '2px 8px', fontSize: '0.8rem' }} onClick={() => duplicateQuestion(qIdx)} title="Duplicar">⧉ Duplicar</button>
                                            {editedQuestions.length > 1 && (
                                                <button className="btn btn-sm danger" onClick={() => removeQuestion(qIdx)}>✕ Eliminar</button>
                                            )}
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.8rem' }}>
                                        <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Texto de la pregunta:</label>
                                        <input
                                            type="text"
                                            placeholder="Escribe la pregunta aquí..."
                                            value={q.text}
                                            onChange={e => updateQuestion(qIdx, 'text', e.target.value)}
                                            style={{ width: '100%', padding: '8px', border: '1px solid var(--line)', borderRadius: '8px', background: 'var(--bg)', color: 'var(--text)' }}
                                        />
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.8rem' }}>
                                        <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Imagen (opcional):</label>
                                        {q.image ? (
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                                <img src={q.image} alt="Vista previa" style={{ maxHeight: '90px', maxWidth: '160px', borderRadius: '8px', border: '2px solid var(--line)', objectFit: 'cover' }} />
                                                <button className="btn btn-sm danger" onClick={() => updateQuestion(qIdx, 'image', null)}>✕ Quitar imagen</button>
                                            </div>
                                        ) : (
                                            <div>
                                                <input type="file" accept="image/*" style={{ display: 'none' }} id={`q-img-${qIdx}`} onChange={e => handleQuestionImage(qIdx, e.target.files?.[0])} />
                                                <label htmlFor={`q-img-${qIdx}`} className="btn" style={{ cursor: 'pointer', padding: '4px 10px', fontSize: '0.8rem' }}><ImagePlus size={14} aria-hidden /> Añadir imagen</label>
                                            </div>
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.8rem' }}>
                                        <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Opciones (marca la correcta):</label>
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                            {q.options.map((opt, oIdx) => (
                                                <div key={oIdx} style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                                    <input
                                                        type="radio"
                                                        name={`correct-${qIdx}`}
                                                        checked={q.correctIndex === oIdx}
                                                        onChange={() => updateQuestion(qIdx, 'correctIndex', oIdx)}
                                                        style={{ cursor: 'pointer', width: '18px', height: '18px' }}
                                                    />
                                                    <input
                                                        type="text"
                                                        value={opt}
                                                        onChange={e => updateOption(qIdx, oIdx, e.target.value)}
                                                        style={{ flex: 1, padding: '6px 10px', border: '1px solid var(--line)', borderRadius: '6px', background: 'var(--bg)', color: 'var(--text)' }}
                                                    />
                                                    {q.options.length > 2 && (
                                                        <button className="btn btn-sm danger" onClick={() => removeOption(qIdx, oIdx)}>✕</button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                        {q.options.length < 4 && (
                                            <button className="btn" style={{ alignSelf: 'flex-start', marginTop: '5px', padding: '4px 10px', fontSize: '0.8rem' }} onClick={() => addOption(qIdx)}>
                                                <Plus size={14} aria-hidden /> Añadir opción
                                            </button>
                                        )}
                                    </div>

                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                        <label style={{ fontSize: '0.85rem', fontWeight: 'bold' }}>Explicación didáctica (opcional):</label>
                                        <textarea
                                            placeholder="Explica por qué esta es la respuesta correcta para retroalimentar a la clase..."
                                            value={q.explanation || ""}
                                            onChange={e => updateQuestion(qIdx, 'explanation', e.target.value)}
                                            rows="2"
                                            style={{ width: '100%', padding: '8px', border: '1px solid var(--line)', borderRadius: '8px', background: 'var(--bg)', color: 'var(--text)', resize: 'vertical' }}
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* ===================== AVATAR PHASE ===================== */}
                {setupPhase === 'avatar' && (
                    <AvatarSelector
                        teams={teams}
                        onBack={() => {
                            setExam(null);
                            setSetupPhase('upload');
                        }}
                        onComplete={(selections) => {
                            setTeamAvatars(selections);
                            setSetupPhase('game');
                            nextTurn();
                        }}
                    />
                )}

                {/* ===================== GAME PHASE ===================== */}
                {setupPhase === 'game' && exam && currentQuestion >= 0 && (
                    <div className="game-dashboard" style={dashStyle}>
                        {/* RANKING */}
                        <div className="card exam-rank" style={{ gridArea: isStage ? 'rank' : undefined, ...(isStage ? { maxHeight: '30vh', overflowY: 'auto' } : {}), padding: 'clamp(0.4rem, 1vw, 1rem)', marginBottom: 0, display: 'flex', flexDirection: 'column', gap: '0.4rem', border: '3px solid var(--line)' }}>
                            <h4 style={{ margin: '0 0 0.2rem 0', textTransform: 'uppercase', fontSize: isStage ? 'clamp(0.8rem, 1.1vw, 1.2rem)' : '0.65rem', opacity: 0.7 }}>🏆 Clasificación</h4>
                            <div style={{ display: 'grid', gridTemplateColumns: isStage && teams.length > 4 ? '1fr 1fr' : '1fr', gap: 'clamp(4px, 0.5vh, 8px)' }}>
                                <AnimatePresence>
                                    {Object.entries(scores)
                                        .sort((a, b) => b[1] - a[1])
                                        .map(([team], idx) => {
                                            const val = scores[team] || 0;
                                            const isActive = (roboTeam || activeTeam) === team;
                                            const racha = streaks[team] || 0;
                                            return (
                                                <motion.div key={team} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{
                                                    padding: isStage ? 'clamp(2px, 0.4vh, 6px) 10px' : 'clamp(3px, 0.6vh, 6px) 6px',
                                                    background: isActive ? 'var(--primary)' : 'var(--bg-secondary)',
                                                    color: isActive ? 'white' : 'var(--text)',
                                                    border: isActive ? '2px solid var(--text)' : '2px solid var(--line)',
                                                    borderRadius: '10px',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: isStage ? '10px' : '5px',
                                                    fontSize: isStage ? 'clamp(0.8rem, 2.1vh, 1.5rem)' : 'clamp(0.6rem, 1.1vw, 0.75rem)',
                                                    boxShadow: isActive ? '0 8px 12px rgba(0,0,0,0.2)' : 'none',
                                                    transition: 'background 0.3s ease, box-shadow 0.3s ease',
                                                    position: 'relative',
                                                    minWidth: 0
                                                }}>
                                                    <span style={{ display: 'flex', alignItems: 'center' }}>{renderAvatar(team, isStage ? 30 : 24)}</span>
                                                    {isStage ? (
                                                        <>
                                                            <div style={{ flex: 1, minWidth: 0, fontWeight: 900, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                                {idx + 1}. {team}{racha >= 2 ? ` 🔥${racha}` : ''}
                                                            </div>
                                                            <div style={{ fontWeight: 900, fontVariantNumeric: 'tabular-nums' }}>{val} XP</div>
                                                        </>
                                                    ) : (
                                                        <div style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                                            <div style={{ fontSize: '0.55rem', opacity: 0.7, fontWeight: 900 }}>RANK {idx + 1}</div>
                                                            <div style={{ fontWeight: 900 }}>{val} XP{racha >= 2 ? ` 🔥${racha}` : ''}</div>
                                                        </div>
                                                    )}
                                                    {isActive && <div className="pulse" style={{ width: '8px', height: '8px', background: 'white', borderRadius: '50%' }}></div>}
                                                </motion.div>
                                            );
                                        })}
                                </AnimatePresence>
                            </div>
                        </div>

                        {/* RELOJ (solo en el escenario): siempre a la vista junto al tablero */}
                        {isStage && settings.timer && !settings.quickMode && (
                            <div className={`exam-clock${isTimerActive && timeLeft <= 5 ? ' urgent' : ''}`} style={{ gridArea: 'clock' }}>
                                <div className="exam-clock-row">
                                    <span className="exam-clock-label">⏱️ Tiempo</span>
                                    <span className="exam-clock-digits" aria-live="off">{fmtClock(isTimerActive || timeLeft > 0 ? timeLeft : settings.duration)}</span>
                                    {isTimerActive && (
                                        <button className="btn exam-clock-plus" onClick={() => {
                                            audio.playSFX('click');
                                            setTimeLeft(prev => prev + 15);
                                        }}>
                                            +15s
                                        </button>
                                    )}
                                </div>
                                <div className="exam-clock-bar">
                                    <div style={{
                                        width: isTimerActive ? `${Math.min(100, (timeLeft / settings.duration) * 100)}%` : '0%',
                                        height: '100%',
                                        background: timeLeft <= 5 ? 'var(--error)' : 'var(--good)',
                                        transition: 'width 1s linear'
                                    }} />
                                </div>
                            </div>
                        )}

                        {/* TABLERO */}
                        <div style={{ gridArea: isStage ? 'board' : undefined, display: 'flex', flexDirection: 'column', gap: '0.4rem', minHeight: 0 }}>
                            <div className={isStage ? 'board-slot' : undefined}>
                            <div className={isStage ? 'board-frame' : undefined} style={isStage ? undefined : { background: 'var(--bg-secondary)', padding: '5px', borderRadius: '18px', border: '4px solid var(--line)', boxShadow: '0 10px 25px rgba(0,0,0,0.2)', width: '100%' }}>
                                <BoardGame
                                    teams={teams}
                                    totalSteps={100}
                                    scores={visualScores}
                                    avatars={teamAvatars}
                                    activeTeam={roboTeam || activeTeam}
                                    surprises={exam.surprises}
                                    opened={openedSurprises}
                                />
                            </div>
                            </div>
                            {!isStage && <div className="row" style={{ justifyContent: 'space-between', color: 'var(--text)', fontWeight: 'bold', fontSize: 'clamp(0.8rem, 1.3vw, 1.15rem)', padding: '0 0.2rem' }}>
                                <span>📺 Pregunta {currentQuestion + 1} / {exam.questions.length}</span>
                                <span style={{ color: 'var(--primary)' }}>{Math.round(((currentQuestion + 1) / exam.questions.length) * 100)}% Completado</span>
                            </div>}
                        </div>

                        {/* RIGHT: QUESTIONS & CONTROLS */}
                        <div className={isStage ? 'exam-main' : undefined} style={{ gridArea: isStage ? 'main' : undefined, display: 'flex', flexDirection: 'column', gap: 'clamp(0.35rem, 0.7vh, 1rem)', ...(isStage ? { minHeight: 0, overflow: 'hidden' } : {}) }}>
                            {settings.timer && !isStage && (
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                    <div className="timer-bar-container" style={{ flex: 1, height: 'clamp(10px, 1.5vh, 14px)', background: 'rgba(0,0,0,0.1)', border: '2px solid var(--line)', borderRadius: '8px', overflow: 'hidden' }}>
                                        <div className="timer-bar" style={{
                                            width: isTimerActive ? `${(timeLeft / settings.duration) * 100}%` : '0%',
                                            height: '100%',
                                            background: timeLeft <= 5 ? 'var(--error)' : 'var(--good)',
                                            transition: 'width 1s linear'
                                        }}></div>
                                    </div>
                                    {isTimerActive && (
                                        <button className="btn" style={{ padding: '4px 12px', fontSize: '0.8rem', fontWeight: 900, background: 'var(--bg-secondary)', borderColor: 'var(--primary)', color: 'var(--primary)' }} onClick={() => {
                                            audio.playSFX('click');
                                            setTimeLeft(prev => prev + 15);
                                        }}>
                                            +15s
                                        </button>
                                    )}
                                </div>
                            )}

                            {roboTeam && (
                                <div className="card shake" style={{ background: 'var(--warn)', color: '#000', textAlign: 'center', padding: 'clamp(0.4rem, 0.8vh, 1rem)', marginBottom: 0, border: '4px solid var(--line)', boxShadow: '0 10px 20px rgba(0,0,0,0.2)' }}>
                                    <h3 style={{ margin: 0, fontSize: 'clamp(0.75rem, 1.3vw, 0.9rem)' }}>🚨 ¡ROBO DE PUNTOS! 🚨</h3>
                                    <div style={{ fontSize: 'clamp(1rem, 1.8vw, 1.2rem)', fontWeight: 900 }}>{roboTeam}</div>
                                </div>
                            )}

                            {!roboTeam && !activeTeam && !feedback && (
                                <div className="card" style={{ textAlign: 'center', padding: 'clamp(0.6rem, 1.2vh, 1.5rem)', marginBottom: 0, background: 'var(--bg-secondary)', border: '4px dashed var(--primary)', boxShadow: '0 10px 20px rgba(0,0,0,0.1)' }}>
                                    <h3 style={{ margin: '0 0 0.5rem 0', color: 'var(--text)', fontSize: 'clamp(0.85rem, 1.4vw, 1rem)' }}>Siguiente participante</h3>
                                    <button className="btn primary" style={{ width: '100%', fontSize: 'clamp(1rem, 1.7vw, 1.2rem)', padding: 'clamp(0.5rem, 1vh, 1rem)' }} onClick={() => nextTurn()}>
                                        🎲 Asignar turno
                                    </button>
                                </div>
                            )}

                            {/* Gran Final wager */}
                            {isLastQuestion && activeTeam && !wagerConfirmed && !feedback && !roboTeam && (
                                <div className="card" style={{ background: 'var(--bg-secondary)', border: '4px solid var(--primary)', padding: '1rem', textAlign: 'center', boxShadow: '0 10px 25px rgba(0,0,0,0.2)' }}>
                                    <h3 style={{ margin: 0, color: 'var(--primary)', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 900 }}>🏆 LA GRAN FINAL 🏆</h3>
                                    <p style={{ fontSize: '0.85rem', margin: '10px 0', color: 'var(--text)' }}>
                                        Es la última pregunta. El equipo <strong>{activeTeam}</strong> tiene <strong>{scores[activeTeam] || 0} XP</strong>.
                                    </p>
                                    <div style={{ margin: '15px 0' }}>
                                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>¿Cuántos puntos deseas apostar?</label>
                                        <input
                                            type="range" min="0" max={scores[activeTeam] || 0}
                                            value={wager}
                                            onChange={e => setWager(parseInt(e.target.value))}
                                            style={{ width: '100%' }}
                                        />
                                        <div style={{ fontSize: '1.5rem', fontWeight: 900, color: 'var(--primary)', marginTop: '5px' }}>{wager} XP</div>
                                    </div>
                                    <button className="btn primary" style={{ width: '100%' }} onClick={() => {
                                        audio.playSFX('click');
                                        setWagerConfirmed(true);
                                        if (settings.timer && !settings.quickMode) {
                                            setTimeLeft(settings.duration);
                                            setIsTimerActive(true);
                                        }
                                    }}>
                                        Confirmar apuesta y ver pregunta
                                    </button>
                                </div>
                            )}

                            {/* Active team header + jokers */}
                            {!roboTeam && activeTeam && !feedback && (!isLastQuestion || wagerConfirmed) && (
                                <div className="card" style={{ background: 'var(--primary)', color: '#fff', border: '4px solid var(--line)', textAlign: isStage ? 'left' : 'center', padding: 'clamp(0.4rem, 0.8vh, 1rem)', marginBottom: 0, boxShadow: '0 15px 30px rgba(0,0,0,0.3)', ...(isStage ? { display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem 1.2rem' } : {}) }}>
                                    <div>
                                    <h3 style={{ margin: 0, textTransform: 'uppercase', letterSpacing: '2px', fontSize: 'clamp(0.7rem, 1.1vw, 0.95rem)' }}>🎙️ PREGUNTA AL AIRE</h3>
                                    <div style={{ fontSize: isStage ? 'clamp(1.3rem, 4.2vh, 3rem)' : 'clamp(1.3rem, 2vw, 2rem)', fontWeight: 900, lineHeight: 1.1 }}>{activeTeam}</div>
                                    {wagerConfirmed && (
                                        <div style={{ fontSize: '0.9rem', background: 'rgba(0,0,0,0.2)', padding: '4px', borderRadius: '8px', marginTop: '5px', fontWeight: 'bold' }}>Apuesta: {wager} XP</div>
                                    )}
                                    </div>
                                    {settings.jokers && (
                                        <div style={{ display: 'flex', flexDirection: isStage ? 'row' : 'column', flexWrap: 'wrap', gap: '5px', marginTop: isStage ? 0 : '10px' }}>
                                            {!usedJokers[activeTeam]?.fifty && (
                                                <button className="btn" style={{ width: isStage ? 'auto' : '100%', padding: isStage ? '8px 14px' : '6px 12px', fontSize: isStage ? 'clamp(0.75rem, 1.05vw, 1.05rem)' : '0.8rem', background: 'var(--bg-secondary)', color: 'var(--text)', borderColor: 'var(--line)', boxShadow: 'none' }} onClick={useFiftyFifty}>
                                                    🌓 50/50
                                                </button>
                                            )}
                                            {!usedJokers[activeTeam]?.shield && !activeJoker && (
                                                <button className="btn" style={{ width: isStage ? 'auto' : '100%', padding: isStage ? '8px 14px' : '6px 12px', fontSize: isStage ? 'clamp(0.75rem, 1.05vw, 1.05rem)' : '0.8rem', background: 'var(--bg-secondary)', color: 'var(--text)', borderColor: 'var(--line)', boxShadow: 'none' }} onClick={useShield}>
                                                    🛡️ Escudo (no retrocede)
                                                </button>
                                            )}
                                            {activeJoker === 'shield' && (
                                                <div style={{ fontSize: '0.8rem', color: '#ffeb3b', fontWeight: 'bold', marginTop: '5px' }}>🛡️ Escudo activo en este turno</div>
                                            )}
                                            {!usedJokers[activeTeam]?.freeze && settings.timer && isTimerActive && (
                                                <button className="btn" style={{ width: isStage ? 'auto' : '100%', padding: isStage ? '8px 14px' : '6px 12px', fontSize: isStage ? 'clamp(0.75rem, 1.05vw, 1.05rem)' : '0.8rem', background: 'var(--bg-secondary)', color: 'var(--text)', borderColor: 'var(--line)', boxShadow: 'none' }} onClick={useFreeze}>
                                                    ⏱️ Congelar tiempo
                                                </button>
                                            )}
                                            {!isTimerActive && usedJokers[activeTeam]?.freeze && (
                                                <div style={{ fontSize: '0.8rem', color: '#ffeb3b', fontWeight: 'bold', marginTop: '5px' }}>⏱️ Tiempo congelado en este turno</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Question + options */}
                            {showQuestionBlock && (
                                <div className="exam-content" style={isStage ? { marginTop: 0, flex: '1 1 auto', minHeight: 0, display: 'flex', flexDirection: 'column', gap: 'clamp(0.3rem, 0.8vh, 0.7rem)' } : { marginTop: 0 }}>
                                    {isGolden && (
                                        <motion.div
                                            className="golden-ribbon"
                                            initial={{ scale: 0.6, opacity: 0, rotate: -3 }}
                                            animate={{ scale: 1, opacity: 1, rotate: 0 }}
                                            transition={{ type: 'spring', stiffness: 260, damping: 14 }}
                                        >
                                            ⭐ PREGUNTA DORADA · ¡XP x2! ⭐
                                        </motion.div>
                                    )}
                                    <MaybeFit
                                        enabled={isStage}
                                        maxVw={0.04}
                                        className="exam-question"
                                        style={{ background: 'var(--bg-secondary)', lineHeight: 1.25, color: 'var(--text)', border: '3px solid var(--line)', boxShadow: '0 8px 16px rgba(0,0,0,0.1)', padding: 'clamp(0.7rem, 1.3vw, 1.4rem)', ...(isStage ? { flex: `${question.text.length + 60} 1 0`, minHeight: 0, marginBottom: 0 } : { fontSize: questionFont }) }}
                                    >
                                        {question.text}
                                    </MaybeFit>
                                    {question.image && (
                                        <img
                                            src={question.image}
                                            alt="Imagen de la pregunta"
                                            style={{
                                                display: 'block',
                                                margin: 'clamp(0.4rem, 0.7vh, 0.8rem) auto 0',
                                                maxWidth: '100%',
                                                maxHeight: isStage ? '22vh' : '30vh',
                                                flex: isStage ? '0 0 auto' : undefined,
                                                borderRadius: '12px',
                                                border: '3px solid var(--line)',
                                                objectFit: 'contain',
                                            }}
                                        />
                                    )}
                                    <MaybeFit enabled={isStage} maxVw={0.032} style={isStage ? { flex: `${question.options.reduce((n, o) => n + String(o).length, 0) + 80} 1 0`, minHeight: 0 } : undefined}>
                                    <div className="exam-options" style={{ gap: 'clamp(5px, 0.7vh, 10px)', marginTop: isStage ? 0 : 'clamp(0.4rem, 0.7vh, 1rem)' }}>
                                        {question.options.map((opt, i) => {
                                            const isResolved = feedback && feedback.type !== 'incorrect_temporary';
                                            let bg = 'var(--bg)';
                                            let fg = 'var(--text)';
                                            let border = '2px solid var(--line)';

                                            if (isResolved && i === question.correctIndex) {
                                                bg = 'var(--good)';
                                                fg = 'white';
                                                border = '2px solid var(--good)';
                                            } else if (wrongOptions.includes(i)) {
                                                bg = 'var(--error)';
                                                fg = 'white';
                                                border = '2px solid var(--error)';
                                            }

                                            return (
                                                <button
                                                    key={i}
                                                    disabled={!!feedback || isRevealing || hiddenOptions.includes(i) || wrongOptions.includes(i)}
                                                    className="btn exam-option"
                                                    style={{
                                                        visibility: hiddenOptions.includes(i) ? 'hidden' : 'visible',
                                                        width: '100%',
                                                        border,
                                                        background: bg,
                                                        color: fg,
                                                        padding: isStage ? '0.45em 0.7em' : 'clamp(9px, 1.3vh, 18px)',
                                                        fontSize: isStage ? '1em' : optionFont,
                                                        fontWeight: '700',
                                                        cursor: 'pointer',
                                                        boxShadow: '0 4px 10px rgba(0,0,0,0.1)',
                                                        transition: isStage ? 'background 0.2s ease, border-color 0.2s ease' : 'all 0.2s ease',
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        gap: isStage ? '0.5em' : '10px'
                                                    }}
                                                    onClick={() => answer(i, !!roboTeam)}
                                                >
                                                    <span style={{ opacity: 0.55, fontWeight: 900, fontSize: isStage ? '0.55em' : 'clamp(0.7rem, 1vw, 1rem)' }}>{i + 1}.</span>
                                                    <span style={{ flex: 1, textAlign: 'left' }}>{opt}</span>
                                                    {isResolved && i === question.correctIndex && <span style={{ fontWeight: 900 }}>✓</span>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    </MaybeFit>
                                    {!feedback && !isRevealing && (
                                        <button className="btn" style={{ width: '100%', marginTop: isStage ? 0 : '8px', minHeight: isStage ? '34px' : undefined, padding: isStage ? '4px' : undefined, flex: isStage ? '0 0 auto' : undefined, fontSize: '0.8rem', background: 'var(--bg-secondary)', color: 'var(--muted)', border: '2px dashed var(--line)' }} onClick={revealAnswer}>
                                            👁️ Revelar respuesta (sin puntos)
                                        </button>
                                    )}
                                    {!isStage && (
                                        <div style={{ marginTop: '6px', fontSize: '0.65rem', textAlign: 'center', color: 'var(--muted)' }}>
                                            Atajos: teclas 1-{question.options.length} para responder · Enter para continuar
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Resolved feedback */}
                            {feedback && feedback.type !== 'incorrect_temporary' && (
                                <div className={`smallout ${feedback.type}`} style={{
                                    background: feedback.type === 'correct' ? 'var(--good)' : feedback.type === 'revealed' ? 'var(--secondary)' : 'var(--error)',
                                    color: 'white',
                                    border: '4px solid var(--line)',
                                    boxShadow: '0 15px 40px rgba(0,0,0,0.3)',
                                    padding: 'clamp(0.6rem, 1.2vh, 1.5rem)',
                                    textAlign: 'center',
                                    ...(isStage ? { display: 'flex', flexDirection: 'column', flex: feedback.explanation ? '0 0 40%' : '0 0 auto', minHeight: 0, overflow: 'hidden' } : {})
                                }}>
                                    <MaybeFit enabled={isStage} maxVw={0.024} style={isStage ? { flex: '1 1 auto', minHeight: 0 } : undefined}>
                                    <div style={{ fontSize: isStage ? '1.2em' : 'clamp(1.1rem, 2vw, 1.8rem)', fontWeight: 900, marginBottom: '0.5rem' }}>{feedback.msg}</div>

                                    {question && (
                                        <div style={{ fontSize: isStage ? '1em' : 'clamp(1rem, 1.7vw, 1.5rem)', fontWeight: 800, background: 'rgba(0,0,0,0.22)', padding: 'clamp(8px, 1vw, 14px)', borderRadius: '10px', margin: '10px 0' }}>
                                            ✅ Respuesta correcta: {question.options[question.correctIndex]}
                                        </div>
                                    )}

                                    {feedback.explanation && (
                                        <div style={{ fontSize: isStage ? '0.85em' : 'clamp(0.95rem, 1.4vw, 1.3rem)', lineHeight: 1.35, background: 'rgba(0,0,0,0.2)', padding: 'clamp(10px, 1.1vw, 16px)', borderRadius: '8px', margin: '10px 0', textAlign: 'left', borderLeft: '4px solid white' }}>
                                            <strong>💡 Explicación:</strong> {feedback.explanation}
                                        </div>
                                    )}
                                    </MaybeFit>

                                    <button className="btn primary" style={{ background: 'var(--bg)', color: 'var(--text)', border: '2px solid var(--line)', width: '100%', fontSize: 'clamp(1rem, 1.5vw, 1.3rem)', padding: 'clamp(0.5rem, 1vh, 0.9rem)' }} onClick={advanceAfterFeedback}>
                                        {isLastQuestion ? '🏆 ¡Ver la gran final!' : 'Siguiente pregunta ➡'}
                                    </button>
                                </div>
                            )}

                            {/* Temporary "wrong, rebound coming" feedback */}
                            {feedback && feedback.type === 'incorrect_temporary' && (
                                <div className="card shake" style={{ background: 'var(--error)', color: 'white', textAlign: 'center', padding: '10px', border: '3px solid var(--line)', margin: 0 }}>
                                    <div style={{ fontWeight: 'bold' }}>{feedback.msg}</div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Zoom al tablero: aparece solo en el escenario cuando un equipo avanza o retrocede. */}
                <AnimatePresence>
                    {isStage && zoom && (
                        <motion.div
                            key="board-zoom"
                            className="board-zoom"
                            role="status"
                            aria-live="polite"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={clearZoom}
                        >
                            <motion.div
                                className="board-zoom-caption"
                                key={zoom.caption}
                                initial={{ scale: 0.8, opacity: 0, y: -10 }}
                                animate={{ scale: 1, opacity: 1, y: 0 }}
                                transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                            >
                                {zoom.caption}
                            </motion.div>
                            <motion.div
                                className="board-zoom-board"
                                initial={{ scale: 0.5, y: 60 }}
                                animate={{ scale: 1, y: 0 }}
                                transition={{ type: 'spring', stiffness: 220, damping: 20 }}
                            >
                                <BoardGame
                                    teams={teams}
                                    totalSteps={100}
                                    scores={zoom.scores || visualScores}
                                    avatars={teamAvatars}
                                    activeTeam={zoom.team}
                                    surprises={exam.surprises}
                                    opened={Object.fromEntries(Object.entries(openedSurprises).filter(([pos]) => Number(pos) !== zoom.pendingTile))}
                                />
                                <AnimatePresence>
                                    {zoom.event && (
                                        <motion.div
                                            key={zoom.event.id}
                                            className="board-zoom-event"
                                            initial={{ scale: 0, rotate: -25, opacity: 0 }}
                                            animate={{ scale: 1, rotate: 0, opacity: 1 }}
                                            exit={{ scale: 0.6, opacity: 0 }}
                                            transition={{ type: 'spring', stiffness: 240, damping: 11 }}
                                        >
                                            <span className="board-zoom-event-emoji">{zoom.event.emoji}</span>
                                            <span>{zoom.event.label}</span>
                                            <small>{zoom.event.detail}</small>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </motion.div>
                            <div className="board-zoom-hint">Toca o pulsa Enter para continuar</div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* ===================== RESULTS PHASE ===================== */}
                {exam && currentQuestion === -1 && (
                    <div style={{ textAlign: 'center', padding: '1rem' }}>
                        <h2 style={{ fontSize: '2.5rem', color: 'var(--primary)' }}>🏆 {RNG.getFlavor('final')}</h2>
                        <div className="podium" style={{ marginTop: '2rem' }}>
                            {Object.entries(scores)
                                .sort((a, b) => b[1] - a[1])
                                .map(([team, val], i) => (
                                    <div key={team} className="card" style={{
                                        margin: '10px 0',
                                        padding: '1rem',
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '1rem',
                                        justifyContent: 'center',
                                        background: i === 0 ? 'rgba(var(--primary-rgb), 0.1)' : 'transparent',
                                        borderColor: i === 0 ? 'var(--primary)' : 'var(--line)'
                                    }}>
                                        <span style={{ display: 'flex', alignItems: 'center' }}>{renderAvatar(team, 40)}</span>
                                        <div>
                                            <div style={{ fontSize: '1.2rem', fontWeight: 900 }}>
                                                {i === 0 ? '🥇 Primer lugar' : i === 1 ? '🥈 Segundo lugar' : i === 2 ? '🥉 Tercer lugar' : `#${i + 1}`}
                                            </div>
                                            <div style={{ fontSize: '1.5rem' }}>{team}</div>
                                            <div className="pill" style={{ display: 'inline-block', marginTop: '5px' }}>{val} XP</div>
                                        </div>
                                    </div>
                                ))}
                        </div>
                        <div className="row" style={{ justifyContent: 'center', gap: '10px', flexWrap: 'wrap', marginTop: '2rem' }}>
                            <button className="btn primary" onClick={replaySameTeams}><RotateCcw size={16} aria-hidden /> Jugar de nuevo (mismos equipos)</button>
                            <button className="btn" onClick={exportResults}><Download size={16} aria-hidden /> Exportar resultados</button>
                            <button className="btn" onClick={() => { setExam(null); setSetupPhase('upload'); }}>🆕 Nuevo examen</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default GroupExam;
