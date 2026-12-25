import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Music, Volume2, VolumeX, Square, X, Maximize2, Minimize2, Upload, PencilRuler, Copy, Play, Users, ClipboardPaste, Eye, Pencil, Trash2, Plus, Save, Download, ArrowLeft, ImagePlus, RotateCcw } from 'lucide-react';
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
import { descargarCSV, descargarJSON, hoy } from '../utils/descargar';
import { csvDe, esListaDemo } from '../utils/participacion';
import { usePersistence } from '../hooks/usePersistence';

// Proporción de altura de pregunta y opciones en el escenario: el largo del texto,
// redondeado a decenas (clases .grow-N en index.css).
const bucketGrow = (v) => Math.min(1000, Math.round(v / 10) * 10);

// Ajustes del juego: se recuerdan entre sesiones de este navegador.
const AJUSTES_KEY = 'examen-ajustes';
const AJUSTES_DEFAULT = {
    timer: true,
    rebote: true,
    jokers: true,
    suspense: true,
    duration: 25,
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
        // «Modo rápido» era lo mismo que jugar sin temporizador.
        if (guardados.quickMode === true) out.timer = false;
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

const PLANTILLA_JSON = `{
  "questions": [
    {
      "text": "¿Pregunta?",
      "image": "https://ejemplo.com/imagen.png",
      "options": ["A", "B", "C", "D"],
      "correctIndex": 0,
      "explanation": "Retroalimentación de la pregunta."
    }
  ]
}`;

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

// Un tablero con más fichas que estas ya no se lee en el proyector.
const MAX_EQUIPOS = 12;
const EQUIPOS_EJEMPLO = ['Equipo 1', 'Equipo 2', 'Equipo 3', 'Equipo 4'];

// Con lo que abre el editor la primera vez: enseña cómo va llena una pregunta.
const PREGUNTA_MODELO = {
    text: "¿Cuál es el órgano más grande del cuerpo humano?",
    options: ["El corazón", "El hígado", "La piel", "Los pulmones"],
    correctIndex: 2,
    explanation: "La piel es el órgano más grande del cuerpo humano, cubriendo toda la superficie externa.",
};
const firma = (name, questions) => JSON.stringify([name, questions]);

const PREGUNTA_VACIA = () => ({ text: "", options: ["Opción A", "Opción B", "Opción C", "Opción D"], correctIndex: 0, explanation: "" });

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
    const { state, updateState } = usePersistence();

    // ¿Quién juega? Los equipos formados en «Equipos» o, si no hay, cada nombre
    // de la lista. Sin lista propia se usan equipos de ejemplo.
    const equiposFormados = useMemo(
        () => state.equipos.filter(e => e.integrantes.length > 0), [state.equipos]);
    const usaEquipos = equiposFormados.length > 0 && state.examenFuente !== 'lista';
    const liveTeams = useMemo(() => dedupeTeamNames(
        usaEquipos ? equiposFormados.map((e, i) => e.nombre.trim() || `Equipo ${i + 1}`)
            : pickerItems.length === 0 || esListaDemo(pickerItems) ? EQUIPOS_EJEMPLO
                : pickerItems
    ), [usaEquipos, equiposFormados, pickerItems]);
    const integrantesVivos = useMemo(() => (usaEquipos
        ? Object.fromEntries(liveTeams.map((n, i) => [n, equiposFormados[i].integrantes]))
        : {}), [usaEquipos, liveTeams, equiposFormados]);
    const [integrantes, setIntegrantes] = useState({}); // fijados al empezar la partida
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
    const [showPaste, setShowPaste] = useState(false);
    const [showMusicMenu, setShowMusicMenu] = useState(false);
    const musicMenuRef = useRef(null);
    // El panel de música se cierra tocando fuera o con Esc.
    useEffect(() => {
        if (!showMusicMenu) return undefined;
        const onDown = (e) => { if (!musicMenuRef.current?.contains(e.target)) setShowMusicMenu(false); };
        const onKey = (e) => { if (e.key === 'Escape') setShowMusicMenu(false); };
        document.addEventListener('pointerdown', onDown);
        window.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('pointerdown', onDown);
            window.removeEventListener('keydown', onKey);
        };
    }, [showMusicMenu]);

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

    const [editedQuestions, setEditedQuestions] = useState([PREGUNTA_MODELO]);
    // Última versión guardada (o recién abierta) del editor, para avisar antes
    // de perder cambios.
    const [guardado, setGuardado] = useState(() => firma('', [PREGUNTA_MODELO]));
    const hayCambios = firma(examName, editedQuestions) !== guardado;
    const abrirPreguntas = (questions, name = '', id = null, yaGuardado = true) => {
        setEditedQuestions(questions);
        setExamName(name);
        setCurrentExamId(id);
        setGuardado(yaGuardado ? firma(name, questions) : '');
    };
    const puedeReemplazar = async () => !hayCambios || confirm(
        'Hay preguntas sin guardar',
        'Si continúas se pierden las preguntas que escribiste y no guardaste en tus exámenes.',
        'Continuar sin guardar',
    );

    const [teamAvatars, setTeamAvatars] = useState({});
    const [setupPhase, setSetupPhase] = useState('upload'); // upload, edit, avatar, game
    const inMatch = setupPhase === 'avatar' || setupPhase === 'game';
    const teams = inMatch && lockedTeams ? lockedTeams : liveTeams;
    useEffect(() => {
        setLockedTeams(inMatch ? liveTeams : null);
        if (inMatch) setIntegrantes(integrantesVivos);
        // Sólo al entrar o salir de la partida, no con cada cambio de la lista.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [inMatch]);
    const [projectorMode, setProjectorMode] = useState(false); // escenario a pantalla completa para proyectar
    const [openedSurprises, setOpenedSurprises] = useState({}); // { casilla: emoji } de las ya descubiertas
    const [streaks, setStreaks] = useState({}); // aciertos seguidos por equipo
    const [zoom, setZoom] = useState(null); // momento de zoom al tablero: { team, scores, caption, event, pendingTile }
    const zoomTimers = useRef([]);
    const projFsRef = useRef(false); // true si el escenario pidió pantalla completa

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
    // Cambia al empezar o cerrar una partida: lo que quedó esperando (el redoble
    // de suspenso, un aplauso) comprueba que siga siendo la misma.
    const partidaRef = useRef(0);

    const validateExamJSON = (data) => {
        if (!data || !data.questions || !Array.isArray(data.questions)) {
            throw new Error("El archivo debe contener una lista llamada 'questions'.");
        }
        if (data.questions.length === 0) {
            throw new Error("La lista 'questions' no puede estar vacía.");
        }
        data.questions.forEach((q, idx) => {
            if (!q || typeof q.text !== 'string' || !q.text.trim()) {
                throw new Error(`La pregunta ${idx + 1} no tiene un texto válido.`);
            }
            if (!q.options || !Array.isArray(q.options) || q.options.length < 2) {
                throw new Error(`La pregunta ${idx + 1} debe tener al menos 2 opciones.`);
            }
            const vacia = q.options.findIndex(o => String(o ?? '').trim() === '');
            if (vacia !== -1) {
                throw new Error(`La opción ${vacia + 1} de la pregunta ${idx + 1} está vacía.`);
            }
            if (!Number.isInteger(q.correctIndex) || q.correctIndex < 0 || q.correctIndex >= q.options.length) {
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
        partidaRef.current++;
        RNG.resetRonda('examen');
        RNG.resetRonda('rebote');
        setIsRevealing(false);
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

    // Un solo camino para arrancar, vengan de donde vengan las preguntas.
    const empezarPartida = (questions) => {
        setExam(buildExam(questions));
        setCurrentQuestion(0);
        setFeedback(null);
        setActiveTeam(null);
        setRoboTeam(null);
        resetScoreboards();
        audio.playSFX('intro');
        setSetupPhase('avatar');
    };

    const cerrarPartida = () => {
        partidaRef.current++;
        setIsRevealing(false);
        setFeedback(null);
        setActiveTeam(null);
        setRoboTeam(null);
        clearZoom();
        setExam(null);
        setSetupPhase('upload');
    };

    // Recargar o cerrar la ventana a media partida, o con preguntas sin guardar,
    // pide confirmación al navegador.
    const enRiesgo = hayCambios || (setupPhase === 'game' && currentQuestion !== -1);
    useEffect(() => {
        if (!enRiesgo) return undefined;
        const avisar = (e) => { e.preventDefault(); e.returnValue = ''; };
        window.addEventListener('beforeunload', avisar);
        return () => window.removeEventListener('beforeunload', avisar);
    }, [enRiesgo]);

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

    // ---- Jokers ----
    const useFiftyFifty = () => {
        if (!question || !activeTeam || isRevealing) return;
        const incorrect = question.options.map((_, i) => i).filter(i => i !== question.correctIndex);
        const toHide = RNG.shuffle(incorrect).slice(0, Math.min(2, incorrect.length));
        setHiddenOptions(toHide);
        setUsedJokers(prev => ({ ...prev, [activeTeam]: { ...(prev[activeTeam] || emptyJokers()), fifty: true } }));
        audio.playSFX('click');
    };

    const useShield = () => {
        if (!activeTeam || isRevealing) return;
        setActiveJoker('shield');
        setUsedJokers(prev => ({ ...prev, [activeTeam]: { ...(prev[activeTeam] || emptyJokers()), shield: true } }));
        audio.playSFX('click');
        if (navigator.vibrate) navigator.vibrate(60);
    };

    const useFreeze = () => {
        if (!activeTeam || isRevealing) return;
        stopTimer();
        setUsedJokers(prev => ({ ...prev, [activeTeam]: { ...(prev[activeTeam] || emptyJokers()), freeze: true } }));
        audio.playSFX('boing');
        if (navigator.vibrate) navigator.vibrate(60);
    };

    // ---- Editor ----
    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        // Permite volver a elegir el mismo archivo tras corregirlo.
        e.target.value = '';
        if (!file) return;
        let data;
        try {
            data = JSON.parse(await file.text());
            validateExamJSON(data);
        } catch (err) {
            audio.playSFX('incorrect');
            const msg = err instanceof SyntaxError ? 'El archivo no es un JSON válido. Revisa el formato o pega las preguntas como texto.' : err.message;
            await alert("Error en el archivo", msg);
            return;
        }
        if (!(await puedeReemplazar())) return;
        // Subido, pero todavía no está en «Mis exámenes».
        abrirPreguntas(data.questions, file.name.replace(/\.json$/i, ''), null, false);
        empezarPartida(data.questions);
    };

    const addQuestion = () => {
        setEditedQuestions(prev => [
            ...prev,
            PREGUNTA_VACIA(),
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
            validateExamJSON({ questions: editedQuestions });
        } catch (err) {
            audio.playSFX('incorrect');
            await alert("Falta algo en el examen", err.message);
            return;
        }
        // Que no se pueda guardar no debe impedir jugar: el aviso ya se mostró.
        if (hayCambios || !currentExamId) await saveToLibrary();
        empezarPartida(editedQuestions);
    };

    const exportExamJSON = () => {
        try {
            const data = { questions: editedQuestions };
            validateExamJSON(data);
            descargarJSON(`${(examName.trim() || 'examen').replace(/[\\/:*?"<>|]/g, '-')}-${hoy()}.json`, data);
            audio.playSFX('correct');
        } catch (err) {
            audio.playSFX('incorrect');
            alert("Error al exportar", err.message || "Las preguntas tienen errores y no se pueden exportar.");
        }
    };

    const playDemo = async () => {
        if (!(await puedeReemplazar())) return;
        abrirPreguntas(DEMO_QUESTIONS, 'Examen de ejemplo');
        empezarPartida(DEMO_QUESTIONS);
    };

    // Pegar preguntas en texto: se revisan en el editor antes de jugar.
    const importPasted = async () => {
        const { questions, errors } = parseExamText(pasteText);
        if (errors.length > 0) {
            audio.playSFX('incorrect');
            return await alert('Revisa el texto', errors.slice(0, 3).join(' '));
        }
        if (!(await puedeReemplazar())) return;
        abrirPreguntas(questions, '', null, false);
        setPasteText('');
        audio.playSFX('click');
        setSetupPhase('edit');
    };

    const startEditing = () => {
        audio.playSFX('click');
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
            setGuardado(firma(saved.name, editedQuestions));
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
            if (rec.id !== currentExamId || !hayCambios) {
                if (!(await puedeReemplazar())) return;
                abrirPreguntas(rec.questions, rec.name, rec.id);
            }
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
            if (!(await puedeReemplazar())) return;
            abrirPreguntas(rec.questions, rec.name, rec.id);
            empezarPartida(rec.questions);
        } catch (err) {
            await alert('No se puede jugar', err.message || 'El examen guardado tiene errores.');
        }
    };

    const deleteSavedExam = async (id, name) => {
        const ok = await confirm('Borrar examen', `¿Borrar el examen "${name}"? No se puede deshacer.`, 'Borrar examen');
        if (!ok) return;
        try {
            await deleteExam(id);
            if (currentExamId === id) { setCurrentExamId(null); setGuardado(''); }
            await refreshExams();
        } catch (err) {
            await alert('Error', err.message || 'No se pudo borrar el examen.');
        }
    };

    const newExamDraft = async () => {
        if (!(await puedeReemplazar())) return;
        abrirPreguntas([PREGUNTA_VACIA()]);
        audio.playSFX('click');
    };

    // ---- Gameplay ----
    const nextTurn = async (isLast = isLastQuestion) => {
        if (teams.length === 0) {
            return await alert("Sin equipos", "Forma equipos en la pestaña Equipos o escribe tu lista en Mi grupo.");
        }

        setActiveJoker(null);
        setWrongOptions([]);
        setHiddenOptions([]);
        setWagerConfirmed(false);
        setWager(0);
        setFeedback(null);
        setRoboTeam(null);

        audio.play(selectedTrack);
        const chosen = RNG.pickFair(teams, 'examen');
        setActiveTeam(chosen);

        if (settings.timer && !isLast) {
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

        const robo = RNG.pickFair(otherTeams, 'rebote');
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
            const partida = partidaRef.current;
            await new Promise(r => setTimeout(r, 1500));
            if (partida !== partidaRef.current) return;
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

    const sonarLuego = (sfx, ms) => {
        const partida = partidaRef.current;
        setTimeout(() => { if (partida === partidaRef.current) audioRef.current.playSFX(sfx); }, ms);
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
            const partida = partidaRef.current;
            await new Promise(r => setTimeout(r, 2500));
            if (partida !== partidaRef.current) return;
            setIsRevealing(false);
        }

        if (isCorrect) {
            let xp = isRobo ? 5 : 10;
            let speedBonusMsg = "";

            if (!isRobo && settings.timer && timeLeft >= (settings.duration - 7)) {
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
                    const other = others[RNG.int(0, others.length - 1)];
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
                sonarLuego('victory', 800);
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
                if (isLastQuestion) sonarLuego('lose', 1200);
            }
        }
    };

    const exportResults = () => {
        const filas = Object.entries(scores)
            .sort((a, b) => b[1] - a[1])
            .map(([team, xp], i) => [i + 1, team, xp, (integrantes[team] || []).join(', ')]);
        descargarCSV(`resultados-examen-${hoy()}.csv`, csvDe([['lugar', 'equipo', 'xp', 'integrantes'], ...filas]));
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
            return <img src={av} alt={team} className={`avatar-img av-${size}`} />;
        }
        return <span className={`avatar-emoji av-${size}`}>{av || '👤'}</span>;
    };

    const fraseFinal = useMemo(() => RNG.getFlavor('final'), []);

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


    return (
        <div className="grid">
            <div className={`card full-width exam-card${isStage ? ' exam-stage' : ''}`}>
                <div className="row exam-head">
                    <h2>{isStage && currentQuestion >= 0 ? `Pregunta ${currentQuestion + 1} / ${exam.questions.length}` : setupPhase === 'upload' ? 'Preparar examen' : 'Examen grupal'}</h2>
                    <div className="groupexam-1" >
                        <div className="groupexam-2" ref={musicMenuRef}>
                            <button
                                className="btn"
                                aria-expanded={showMusicMenu}
                                onClick={() => {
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
                                        exit={{ opacity: 0, y: -10 }} className="groupexam-3" 
                                    >
                                        <div className="groupexam-4" >Elegir pista:</div>
                                        {Object.entries(WAITING_TRACKS).map(([key, track]) => (
                                            <button key={key} className={`track-btn${selectedTrack === key ? ' is-selected' : ''}`} onClick={() => { setSelectedTrack(key); audio.play(key); }}>
                                                {track.name}
                                            </button>
                                        ))}
                                        <div className="divider groupexam-5" ></div>
                                        <div className="groupexam-6" >
                                            <button className="btn btn-sm" onClick={audio.toggleMute} aria-label={audio.muted ? 'Activar sonido' : 'Silenciar'}>
                                                {audio.muted ? <VolumeX size={16} aria-hidden /> : <Volume2 size={16} aria-hidden />}
                                            </button>
                                            <input
                                                type="range" min="0" max="1" step="0.05"
                                                aria-label="Volumen"
                                                value={audio.muted ? 0 : audio.volume}
                                                onChange={e => audio.changeVolume(parseFloat(e.target.value))} className="compartido-11" 
                                            />
                                        </div>
                                        <button className="btn groupexam-7"  onClick={() => { audio.stop(); }}>
                                            <Square size={14} aria-hidden /> Detener música
                                        </button>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                        {setupPhase === 'game' && (
                            <button className="btn danger" onClick={async () => {
                                if (currentQuestion === -1 || await confirm('¿Cerrar el examen?', 'La partida se pierde. Las preguntas se conservan.', 'Cerrar examen')) cerrarPartida();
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
                    <div className="exam-setup">
                        <section className="setup-step" aria-labelledby="paso-equipos">
                            <h3 id="paso-equipos"><span className="step-num" aria-hidden>1</span> ¿Quién juega?</h3>
                            {equiposFormados.length > 0 && (
                                <div className="seg" role="group" aria-label="Quién juega">
                                    <button type="button" aria-pressed={usaEquipos} onClick={() => updateState({ examenFuente: 'equipos' })}>
                                        Mis equipos ({equiposFormados.length})
                                    </button>
                                    <button type="button" aria-pressed={!usaEquipos} onClick={() => updateState({ examenFuente: 'lista' })}>
                                        Cada alumno por su cuenta
                                    </button>
                                </div>
                            )}
                            <p className="exam-teams-line">
                                <strong>{liveTeams.length}</strong> en juego: {liveTeams.slice(0, 6).join(', ')}{liveTeams.length > 6 ? '…' : ''}
                            </p>
                            {liveTeams.length > MAX_EQUIPOS && (
                                <p className="field-warn" role="status">
                                    Son demasiados para el tablero (se ve bien hasta con {MAX_EQUIPOS}). Reparte al grupo en equipos.
                                </p>
                            )}
                                <button
                                    type="button"
                                    className={`btn${liveTeams.length > MAX_EQUIPOS ? ' primary' : ''}`}
                                    onClick={() => window.dispatchEvent(new CustomEvent('abrir-pestana', { detail: 'teams' }))}
                                >
                                    <Users size={16} aria-hidden /> {equiposFormados.length > 0 ? 'Cambiar equipos' : 'Formar equipos'}
                                </button>
                        </section>

                        <details className="setup-step">
                            <summary>
                                <h3><span className="step-num" aria-hidden>2</span> Ajustes del juego</h3>
                                <span className="muted">
                                    {[
                                        settings.timer ? `${settings.duration} s por pregunta` : 'sin tiempo',
                                        settings.rebote && 'rebote',
                                        settings.jokers && 'comodines',
                                        settings.suspense && 'suspenso',
                                    ].filter(Boolean).join(' · ')}
                                </span>
                            </summary>
                            <div className="settings-grid">
                                {[
                                    ['timer', 'Temporizador', 'Tiempo límite para responder'],
                                    ['rebote', 'Rebote', 'Si un equipo falla, otro puede responder'],
                                    ['jokers', 'Comodines', '50/50, escudo y congelar, uno de cada por equipo'],
                                    ['suspense', 'Suspenso (redoble)', 'Pausa con tambores antes del resultado'],
                                    ['shuffleQuestions', 'Barajar preguntas', 'Cambia el orden de las preguntas'],
                                    ['shuffleOptions', 'Barajar respuestas', 'Cambia el orden de A, B, C, D en cada pregunta'],
                                ].map(([clave, nombre, ayuda]) => (
                                    <label className="check-row" key={clave}>
                                        <input type="checkbox" checked={settings[clave]} onChange={e => setSettings({ ...settings, [clave]: e.target.checked })} />
                                        <span>{nombre}<span className="setting-hint">{ayuda}</span></span>
                                    </label>
                                ))}
                                {settings.timer && (
                                    <div className="exam-duration">
                                        <span>Tiempo:</span>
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
                        </details>

                        <section className="setup-step" aria-labelledby="paso-preguntas">
                            <h3 id="paso-preguntas"><span className="step-num" aria-hidden>3</span> Elige las preguntas y juega</h3>

                            {savedExams.length > 0 && (
                                <div className="groupexam-10" role="group" aria-label="Mis exámenes">
                                    {savedExams.map(ex => (
                                        <div key={ex.id} className="groupexam-11">
                                            <div className="groupexam-12">
                                                <div className="compartido-16">{ex.name}</div>
                                                <div className="muted compartido-17">{ex.count} pregunta(s)</div>
                                            </div>
                                            <button className="btn btn-sm primary" onClick={() => playSavedExam(ex.id)}><Play size={14} aria-hidden /> Jugar</button>
                                            <button className="btn btn-sm" onClick={() => loadExamToEdit(ex.id)}><Pencil size={14} aria-hidden /> Editar</button>
                                            <button className="btn btn-sm danger" onClick={() => deleteSavedExam(ex.id, ex.name)} aria-label={`Borrar ${ex.name}`}><Trash2 size={16} aria-hidden /></button>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="row exam-sources">
                                <button className={`btn${savedExams.length === 0 ? ' primary' : ''}`} onClick={startEditing}>
                                    <PencilRuler size={16} aria-hidden /> {hayCambios ? 'Seguir con mi borrador' : 'Escribir preguntas'}
                                </button>
                                <button className={`btn${showPaste ? ' selected' : ''}`} aria-expanded={showPaste} onClick={() => setShowPaste(v => !v)}>
                                    <ClipboardPaste size={16} aria-hidden /> Pegar como texto
                                </button>
                                <input type="file" accept=".json,application/json" onChange={handleFileUpload} className="file-hidden" id="json-upload-input" />
                                <label htmlFor="json-upload-input" className="btn compartido-15">
                                    <Upload size={16} aria-hidden /> Subir archivo
                                </label>
                                <button className="btn good" onClick={playDemo}>
                                    <Play size={16} aria-hidden /> Probar con un ejemplo
                                </button>
                            </div>

                            {showPaste && (
                                <div className="paste-box">
                                    <p className="muted">
                                        Una opción por línea con su letra, y <strong>*</strong> en la correcta.
                                        Deja una línea en blanco entre preguntas. «Explicación:» es opcional.
                                    </p>
                                    <textarea
                                        rows={10}
                                        value={pasteText}
                                        onChange={e => setPasteText(e.target.value)}
                                        placeholder={EJEMPLO_TEXTO}
                                        aria-label="Preguntas en texto"
                                    />
                                    <div className="row groupexam-16">
                                        <button className="btn primary" onClick={importPasted} disabled={!pasteText.trim()}>
                                            <PencilRuler size={16} aria-hidden /> Revisar en el editor
                                        </button>
                                        <button className="btn" onClick={() => setPasteText(EJEMPLO_TEXTO)}>Usar ejemplo</button>
                                    </div>
                                </div>
                            )}

                            <details className="more-options">
                                <summary>¿Qué archivo puedo subir?</summary>
                                <p className="muted">
                                    Un examen exportado desde esta app, o un archivo .json con esta estructura.
                                    «correctIndex» empieza en 0; «image» y «explanation» son opcionales.
                                </p>
                                <pre className="groupexam-14" tabIndex={0} aria-label="Ejemplo de archivo">{PLANTILLA_JSON}</pre>
                                <button className="btn btn-sm" onClick={async () => {
                                    try {
                                        await navigator.clipboard.writeText(PLANTILLA_JSON);
                                        notify('Plantilla copiada', 'achievement', '📋');
                                    } catch {
                                        await alert("No se pudo copiar", "Tu navegador bloqueó el portapapeles. Selecciona el ejemplo y cópialo a mano.");
                                    }
                                }}>
                                    <Copy size={14} aria-hidden /> Copiar plantilla
                                </button>
                            </details>
                        </section>
                    </div>
                )}

                {/* ===================== EDIT PHASE ===================== */}
                {setupPhase === 'edit' && (
                    <div className="groupexam-17" >
                        <div className="editor-bar">
                            <button className="btn" onClick={() => setSetupPhase('upload')}><ArrowLeft size={16} aria-hidden /> Volver</button>
                            <input
                                type="text"
                                value={examName}
                                onChange={e => setExamName(e.target.value)}
                                aria-label="Nombre del examen"
                                placeholder="Nombre del examen"
                                className="groupexam-20"
                            />
                            <button className="btn" onClick={saveToLibrary} disabled={editedQuestions.length === 0}><Save size={16} aria-hidden /> Guardar</button>
                            <button className="btn primary" onClick={saveAndStart}><Play size={16} aria-hidden /> Guardar y jugar</button>
                        </div>
                        <div className="editor-sub">
                            <span className="muted" role="status">
                                {editedQuestions.length} pregunta{editedQuestions.length !== 1 ? 's' : ''} · {hayCambios ? 'cambios sin guardar' : currentExamId ? 'guardado' : 'nuevo'}
                            </span>
                            <button className="btn btn-sm" onClick={newExamDraft}><Plus size={14} aria-hidden /> Examen en blanco</button>
                            <button className="btn btn-sm" onClick={exportExamJSON} disabled={editedQuestions.length === 0}><Download size={14} aria-hidden /> Exportar archivo</button>
                        </div>

                        <div className="groupexam-21" >
                            {editedQuestions.map((q, qIdx) => (
                                <div key={qIdx} className="card groupexam-22" >
                                    <div className="row groupexam-23" >
                                        <h4 className="groupexam-24" >Pregunta #{qIdx + 1}</h4>
                                        <div className="groupexam-25" >
                                            <button className="btn groupexam-26"  disabled={qIdx === 0} onClick={() => moveQuestion(qIdx, -1)} title="Subir" aria-label={`Subir la pregunta ${qIdx + 1}`}>▲</button>
                                            <button className="btn groupexam-26"  disabled={qIdx === editedQuestions.length - 1} onClick={() => moveQuestion(qIdx, 1)} title="Bajar" aria-label={`Bajar la pregunta ${qIdx + 1}`}>▼</button>
                                            <button className="btn groupexam-26"  onClick={() => duplicateQuestion(qIdx)} title="Duplicar">⧉ Duplicar</button>
                                            {editedQuestions.length > 1 && (
                                                <button className="btn btn-sm danger" onClick={() => removeQuestion(qIdx)}>✕ Eliminar</button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="groupexam-27" >
                                        <label className="groupexam-28" >Texto de la pregunta:</label>
                                        <input
                                            type="text"
                                            aria-label={`Texto de la pregunta ${qIdx + 1}`}
                                            placeholder="Escribe la pregunta aquí..."
                                            value={q.text}
                                            onChange={e => updateQuestion(qIdx, 'text', e.target.value)} className="groupexam-29" 
                                        />
                                    </div>

                                    <div className="groupexam-27" >
                                        <label className="groupexam-28" >Imagen (opcional):</label>
                                        {q.image ? (
                                            <div className="groupexam-30" >
                                                <img src={q.image} alt="Vista previa" className="groupexam-31"  />
                                                <button className="btn btn-sm danger" onClick={() => updateQuestion(qIdx, 'image', null)}>✕ Quitar imagen</button>
                                            </div>
                                        ) : (
                                            <div>
                                                <input type="file" accept="image/*" className="file-hidden" id={`q-img-${qIdx}`} onChange={e => handleQuestionImage(qIdx, e.target.files?.[0])} />
                                                <label htmlFor={`q-img-${qIdx}`} className="btn groupexam-32" ><ImagePlus size={14} aria-hidden /> Añadir imagen</label>
                                            </div>
                                        )}
                                    </div>

                                    <div className="groupexam-27" >
                                        <label className="groupexam-28" >Opciones (marca la correcta):</label>
                                        <div className="compartido-19" >
                                            {q.options.map((opt, oIdx) => (
                                                <div key={oIdx} className="groupexam-33" >
                                                    <input
                                                        type="radio"
                                                        name={`correct-${qIdx}`}
                                                        aria-label={`Marcar la opción ${oIdx + 1} como correcta`}
                                                        checked={q.correctIndex === oIdx}
                                                        onChange={() => updateQuestion(qIdx, 'correctIndex', oIdx)} className="groupexam-34" 
                                                    />
                                                    <input
                                                        type="text"
                                                        value={opt}
                                                        aria-label={`Opción ${oIdx + 1} de la pregunta ${qIdx + 1}`}
                                                        onFocus={e => { if (/^Opción [A-D]$/.test(e.target.value)) e.target.select(); }}
                                                        onChange={e => updateOption(qIdx, oIdx, e.target.value)} className="groupexam-35" 
                                                    />
                                                    {q.options.length > 2 && (
                                                        <button className="btn btn-sm danger" aria-label={`Quitar la opción ${oIdx + 1}`} onClick={() => removeOption(qIdx, oIdx)}>✕</button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                        {q.options.length < 4 && (
                                            <button className="btn groupexam-36"  onClick={() => addOption(qIdx)}>
                                                <Plus size={14} aria-hidden /> Añadir opción
                                            </button>
                                        )}
                                    </div>

                                    <div className="groupexam-37" >
                                        <label className="groupexam-28" >Explicación didáctica (opcional):</label>
                                        <textarea
                                            aria-label={`Explicación de la pregunta ${qIdx + 1}`}
                                            placeholder="Explica por qué esta es la respuesta correcta para retroalimentar a la clase..."
                                            value={q.explanation || ""}
                                            onChange={e => updateQuestion(qIdx, 'explanation', e.target.value)}
                                            rows="2" className="groupexam-38" 
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                        <button className="btn add-question" onClick={addQuestion}><Plus size={16} aria-hidden /> Añadir pregunta</button>
                    </div>
                )}

                {/* ===================== AVATAR PHASE ===================== */}
                {setupPhase === 'avatar' && (
                    <AvatarSelector
                        teams={teams}
                        onBack={cerrarPartida}
                        onComplete={(selections) => {
                            setTeamAvatars(selections);
                            setSetupPhase('game');
                            nextTurn();
                        }}
                    />
                )}

                {/* ===================== GAME PHASE ===================== */}
                {setupPhase === 'game' && exam && currentQuestion >= 0 && (
                    <div className={`game-dashboard${isStage ? ' is-stage' : ''}`}>
                        {/* RANKING */}
                        <div className={`card exam-rank${isStage ? ' is-stage' : ''}`}>
                            <h4 className={`exam-rank-title${isStage ? ' is-stage' : ''}`}>🏆 Clasificación</h4>
                            <div className={`exam-rank-list${isStage && teams.length > 4 ? ' two-cols' : ''}`}>
                                <AnimatePresence>
                                    {Object.entries(scores)
                                        .sort((a, b) => b[1] - a[1])
                                        .map(([team], idx) => {
                                            const val = scores[team] || 0;
                                            const isActive = (roboTeam || activeTeam) === team;
                                            const racha = streaks[team] || 0;
                                            return (
                                                <motion.div key={team} layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`exam-rank-item${isStage ? ' is-stage' : ''}${isActive ? ' is-active' : ''}`}>
                                                    <span className="exam-rank-avatar">{renderAvatar(team, isStage ? 30 : 24)}</span>
                                                    {isStage ? (
                                                        <>
                                                            <div className="exam-rank-name is-stage">
                                                                {idx + 1}. {team}{racha >= 2 ? ` 🔥${racha}` : ''}
                                                            </div>
                                                            <div className="exam-rank-xp">{val} XP</div>
                                                        </>
                                                    ) : (
                                                        <div className="exam-rank-name">
                                                            <div className="exam-rank-label">{idx + 1}. {team}</div>
                                                            <div className="exam-rank-xp">{val} XP{racha >= 2 ? ` 🔥${racha}` : ''}</div>
                                                        </div>
                                                    )}
                                                    {isActive && <div className="pulse exam-rank-dot"></div>}
                                                </motion.div>
                                            );
                                        })}
                                </AnimatePresence>
                            </div>
                        </div>

                        {/* RELOJ (solo en el escenario): siempre a la vista junto al tablero */}
                        {isStage && settings.timer && (
                            <div className={`exam-clock${isTimerActive && timeLeft <= 5 ? ' urgent' : ''}`}>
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
                                    <div
                                        className={`exam-clock-fill w-${isTimerActive ? Math.round(Math.min(100, (timeLeft / settings.duration) * 100)) : 0}${timeLeft <= 5 ? ' is-urgent' : ''}`}
                                    />
                                </div>
                            </div>
                        )}

                        {/* TABLERO */}
                        <div className="exam-board-col">
                            <div className={isStage ? 'board-slot' : undefined}>
                            <div className={isStage ? 'board-frame' : 'board-plain'}>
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
                            {!isStage && <div className="row exam-progress-line">
                                <span>📺 Pregunta {currentQuestion + 1} / {exam.questions.length}</span>
                                <span className="groupexam-39" >{Math.round(((currentQuestion + 1) / exam.questions.length) * 100)}% Completado</span>
                            </div>}
                        </div>

                        {/* RIGHT: QUESTIONS & CONTROLS */}
                        <div className={`exam-main-col${isStage ? ' exam-main' : ''}`}>
                            {settings.timer && !isStage && (
                                <div className="groupexam-40" >
                                    <div className="timer-bar-container exam-timer-track">
                                        <div className={`timer-bar w-${isTimerActive ? Math.round(Math.min(100, (timeLeft / settings.duration) * 100)) : 0}${timeLeft <= 5 ? ' is-urgent' : ''}`}></div>
                                    </div>
                                    {isTimerActive && (
                                        <button className="btn groupexam-41"  onClick={() => {
                                            audio.playSFX('click');
                                            setTimeLeft(prev => prev + 15);
                                        }}>
                                            +15s
                                        </button>
                                    )}
                                </div>
                            )}

                            {roboTeam && (
                                <div className="card shake groupexam-42" >
                                    <h3 className="groupexam-43" >🚨 ¡ROBO DE PUNTOS! 🚨</h3>
                                    <div className="groupexam-44" >{roboTeam}</div>
                                    {integrantes[roboTeam] && <div className="team-members">{integrantes[roboTeam].join(' · ')}</div>}
                                </div>
                            )}

                            {!roboTeam && !activeTeam && !feedback && (
                                <div className="card groupexam-45" >
                                    <h3 className="groupexam-46" >Siguiente participante</h3>
                                    <button className="btn primary groupexam-47"  onClick={() => nextTurn()}>
                                        🎲 Asignar turno
                                    </button>
                                </div>
                            )}

                            {/* Gran Final wager */}
                            {isLastQuestion && activeTeam && !wagerConfirmed && !feedback && !roboTeam && (
                                <div className="card groupexam-48" >
                                    <h3 className="groupexam-49" >🏆 LA GRAN FINAL 🏆</h3>
                                    <p className="groupexam-50" >
                                        Es la última pregunta. El equipo <strong>{activeTeam}</strong> tiene <strong>{scores[activeTeam] || 0} XP</strong>.
                                    </p>
                                    {(scores[activeTeam] || 0) > 0 ? (
                                        <div className="groupexam-51">
                                            <label className="groupexam-52" htmlFor="apuesta">¿Cuántos puntos quieren apostar? Si aciertan los ganan; si fallan los pierden.</label>
                                            <input
                                                id="apuesta"
                                                type="range" min="0" max={scores[activeTeam]}
                                                value={wager}
                                                onChange={e => setWager(parseInt(e.target.value))} className="compartido-13"
                                            />
                                            <div className="groupexam-53">{wager} XP</div>
                                        </div>
                                    ) : (
                                        <p className="groupexam-50">Aún no tienen puntos para apostar: juegan por el premio normal.</p>
                                    )}
                                    <button className="btn primary compartido-13"  onClick={() => {
                                        audio.playSFX('click');
                                        setWagerConfirmed(true);
                                        if (settings.timer) {
                                            setTimeLeft(settings.duration);
                                            setIsTimerActive(true);
                                        }
                                    }}>
                                        {(scores[activeTeam] || 0) > 0 ? 'Confirmar apuesta y ver pregunta' : 'Ver la pregunta'}
                                    </button>
                                </div>
                            )}

                            {/* Active team header + jokers */}
                            {!roboTeam && activeTeam && !feedback && (!isLastQuestion || wagerConfirmed) && (
                                <div className={`card active-team${isStage ? ' is-stage' : ''}`}>
                                    <div>
                                    <h3 className="groupexam-54" >🎙️ PREGUNTA AL AIRE</h3>
                                    <div className={`team-name${isStage ? ' is-stage' : ''}`}>{activeTeam}</div>
                                    {integrantes[activeTeam] && !isStage && <div className="team-members">{integrantes[activeTeam].join(' · ')}</div>}
                                    {wagerConfirmed && (
                                        <div className="groupexam-55" >Apuesta: {wager} XP</div>
                                    )}
                                    </div>
                                    {settings.jokers && !isRevealing && (
                                        <div className={`jokers${isStage ? ' is-stage' : ''}`}>
                                            {!usedJokers[activeTeam]?.fifty && (
                                                <button className={`btn joker-btn${isStage ? ' is-stage' : ''}`} onClick={useFiftyFifty}>
                                                    🌓 50/50
                                                </button>
                                            )}
                                            {!usedJokers[activeTeam]?.shield && !activeJoker && (
                                                <button className={`btn joker-btn${isStage ? ' is-stage' : ''}`} onClick={useShield}>
                                                    🛡️ Escudo (no retrocede)
                                                </button>
                                            )}
                                            {activeJoker === 'shield' && (
                                                <div className="groupexam-56" >🛡️ Escudo activo en este turno</div>
                                            )}
                                            {!usedJokers[activeTeam]?.freeze && settings.timer && isTimerActive && (
                                                <button className={`btn joker-btn${isStage ? ' is-stage' : ''}`} onClick={useFreeze}>
                                                    ⏱️ Congelar tiempo
                                                </button>
                                            )}
                                            {!isTimerActive && usedJokers[activeTeam]?.freeze && (
                                                <div className="groupexam-56" >⏱️ Tiempo congelado en este turno</div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Question + options */}
                            {showQuestionBlock && (
                                <div className={`exam-content${isStage ? ' is-stage' : ''}`}>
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
                                        className={`exam-question exam-question-box${isStage ? ` is-stage grow-${bucketGrow(question.text.length + 60)}` : ''}`}
                                    >
                                        {question.text}
                                    </MaybeFit>
                                    {question.image && (
                                        <img
                                            src={question.image}
                                            alt="Imagen de la pregunta"
                                            className={`exam-img${isStage ? ' is-stage' : ''}`}
                                        />
                                    )}
                                    <MaybeFit enabled={isStage} maxVw={0.032} className={isStage ? `fit-stage grow-${bucketGrow(question.options.reduce((n, o) => n + String(o).length, 0) + 80)}` : undefined}>
                                    <div className={`exam-options${isStage ? ' is-stage' : ''}`}>
                                        {question.options.map((opt, i) => {
                                            const isResolved = feedback && feedback.type !== 'incorrect_temporary';

                                            return (
                                                <button
                                                    key={i}
                                                    disabled={!!feedback || isRevealing || hiddenOptions.includes(i) || wrongOptions.includes(i)}
                                                    className={`btn exam-option${isStage ? ' is-stage' : ''}${isResolved && i === question.correctIndex ? ' is-correct' : wrongOptions.includes(i) ? ' is-wrong' : ''}${hiddenOptions.includes(i) ? ' is-hidden' : ''}`}
                                                    onClick={() => answer(i, !!roboTeam)}
                                                >
                                                    <span className={`opt-index${isStage ? ' is-stage' : ''}`}>{i + 1}.</span>
                                                    <span className="groupexam-57" >{opt}</span>
                                                    {isResolved && i === question.correctIndex && <span className="compartido-2" >✓</span>}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    </MaybeFit>
                                    {!feedback && !isRevealing && (
                                        <button className={`btn reveal-btn${isStage ? ' is-stage' : ''}`} onClick={revealAnswer}>
                                            <Eye size={16} aria-hidden /> Revelar respuesta (sin puntos)
                                        </button>
                                    )}
                                    {!isStage && (
                                        <div className="groupexam-58" >
                                            Atajos: teclas 1-{question.options.length} para responder · Enter para continuar
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Resolved feedback */}
                            {feedback && feedback.type !== 'incorrect_temporary' && (
                                <div className={`smallout feedback-box ${feedback.type}${isStage ? ' is-stage' : ''}${isStage && feedback.explanation ? ' has-expl' : ''}`}>
                                    <MaybeFit enabled={isStage} maxVw={0.024} className={isStage ? 'fb-fit' : undefined}>
                                    <div className={`fb-msg${isStage ? ' is-stage' : ''}`}>{feedback.msg}</div>

                                    {question && (
                                        <div className={`fb-answer${isStage ? ' is-stage' : ''}`}>
                                            ✅ Respuesta correcta: {question.options[question.correctIndex]}
                                        </div>
                                    )}

                                    {feedback.explanation && (
                                        <div className={`fb-expl${isStage ? ' is-stage' : ''}`}>
                                            <strong>💡 Explicación:</strong> {feedback.explanation}
                                        </div>
                                    )}
                                    </MaybeFit>

                                    <button className="btn primary groupexam-59"  onClick={advanceAfterFeedback}>
                                        {isLastQuestion ? '🏆 ¡Ver la gran final!' : 'Siguiente pregunta ➡'}
                                    </button>
                                </div>
                            )}

                            {/* Temporary "wrong, rebound coming" feedback */}
                            {feedback && feedback.type === 'incorrect_temporary' && (
                                <div className="card shake groupexam-60" >
                                    <div className="groupexam-61" >{feedback.msg}</div>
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
                    <div className="groupexam-62" >
                        <h2 className="groupexam-63" >🏆 {fraseFinal}</h2>
                        <div className="podium groupexam-64" >
                            {Object.entries(scores)
                                .sort((a, b) => b[1] - a[1])
                                .map(([team, val], i) => (
                                    <div key={team} className={`card podium-row${i === 0 ? ' is-first' : ''}`}>
                                        <span className="groupexam-65" >{renderAvatar(team, 40)}</span>
                                        <div>
                                            <div className="groupexam-66" >
                                                {i === 0 ? '🥇 Primer lugar' : i === 1 ? '🥈 Segundo lugar' : i === 2 ? '🥉 Tercer lugar' : `#${i + 1}`}
                                            </div>
                                            <div className="groupexam-67" >{team}</div>
                                            <div className="pill groupexam-68" >{val} XP</div>
                                        </div>
                                    </div>
                                ))}
                        </div>
                        <div className="row groupexam-69" >
                            <button className="btn primary" onClick={replaySameTeams}><RotateCcw size={16} aria-hidden /> Jugar de nuevo (mismos equipos)</button>
                            <button className="btn" onClick={exportResults}><Download size={16} aria-hidden /> Descargar resultados</button>
                            <button className="btn" onClick={cerrarPartida}><ArrowLeft size={16} aria-hidden /> Volver a preparar</button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default GroupExam;
