import { useState, useEffect, useContext, createContext, useCallback } from 'react';

import { DEFAULT_MECANICAS, CATEGORIA_IDS, EXTRA_IDS, NIVELES } from '../data/mecanicas';
import { DEMO_LIST } from '../utils/participacion';
import { hoy } from '../utils/descargar';

const STORAGE_KEY = "quickrand_state";

const DEFAULT_STATE = {
    xp: 0,
    health: 100,
    badges: [],
    traffic: "green",
    rollHistory: [],
    pickerItems: DEMO_LIST,
    savedRosters: [], // [{ id, name, items: string[] }] — listas de clase guardadas
    redCodeEndTime: null,
    isRedCodeActive: false,
    customTitle: "",
    customSubtitle: "",
    rpgMode: "medical",
    mecanicas: DEFAULT_MECANICAS, // configuración del Sorteo de mecánicas
    lastReset: null,
    ausentes: [],            // alumnos que no vinieron hoy (no salen en el sorteo)
    ausentesFecha: null,     // día al que corresponden: al día siguiente se borran
    sonidoSilencio: true,    // música y aviso del temporizador de silencio
    currentLeader: "",       // líder del día
    equipos: [],             // [{ nombre, integrantes: string[] }] — último reparto
    examenFuente: 'auto',    // quién juega el examen: 'auto' | 'equipos' | 'lista'
    triviaQA: null,          // banco de trivia (null = preguntas de ejemplo)
    ruletaTexto: null,       // opciones propias de la ruleta (null = lista del grupo)
    bingo: { max: 30, sacados: [] },
    participacion: {},       // { [nombre]: { salidas, aciertos, fallos } }
    gruposRPG: {},           // progreso guardado de cada grupo que no está activo
    grupoActivo: 'General',  // grupo cuyo XP, energía e insignias están en pantalla
};

const num0 = (v) => (Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0);
const participacionSan = (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out = {};
    for (const [k, val] of Object.entries(v)) {
        if (val && typeof val === 'object') {
            out[k] = { salidas: num0(val.salidas), aciertos: num0(val.aciertos), fallos: num0(val.fallos) };
        }
    }
    return out;
};
const gruposSan = (v) => {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    const out = {};
    for (const [k, g] of Object.entries(v)) {
        if (g && typeof g === 'object') {
            out[k] = {
                xp: num0(g.xp),
                health: Math.min(100, Math.max(0, Number.isFinite(g.health) ? g.health : 100)),
                badges: Array.isArray(g.badges) ? g.badges.filter(b => typeof b === 'string') : [],
            };
        }
    }
    return out;
};

const equiposSan = (v) => (Array.isArray(v) ? v : [])
    .filter(e => e && typeof e === 'object' && typeof e.nombre === 'string' && Array.isArray(e.integrantes))
    .map(e => ({ nombre: e.nombre, integrantes: e.integrantes.filter(x => typeof x === 'string') }));

export const RANGOS_BINGO = [20, 30, 50, 75, 90];
const bingoSan = (v) => {
    const max = RANGOS_BINGO.includes(v?.max) ? v.max : 30;
    const nums = Array.isArray(v?.sacados) ? v.sacados.filter(n => Number.isInteger(n) && n >= 1 && n <= max) : [];
    return { max, sacados: [...new Set(nums)] };
};

// Las ausencias valen solo para el día en que se marcaron.
const ausentesDeHoy = (s) => (s.ausentesFecha === hoy() ? s.ausentes : []);

// Un respaldo importado o un localStorage dañado con tipos inesperados (p. ej.
// `badges` que no es lista) tumbaría la app en cada arranque, porque el estado
// se vuelve a guardar tal cual. Se corrigen los tipos campo por campo.
const sanitize = (raw) => {
    const s = { ...DEFAULT_STATE, ...(raw && typeof raw === 'object' ? raw : {}) };
    const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
    const strList = (v) => (Array.isArray(v) ? v.filter(x => typeof x === 'string' || typeof x === 'number').map(String) : []);
    s.xp = Math.max(0, num(s.xp, 0));
    s.health = Math.min(100, Math.max(0, num(s.health, 100)));
    s.badges = strList(s.badges);
    s.pickerItems = strList(s.pickerItems);
    s.rollHistory = Array.isArray(s.rollHistory) ? s.rollHistory.filter(h => h && typeof h === 'object') : [];
    s.savedRosters = Array.isArray(s.savedRosters)
        ? s.savedRosters
            .filter(r => r && typeof r === 'object' && typeof r.name === 'string')
            .map(r => ({ ...r, id: r.id || `roster-${r.name}`, items: strList(r.items) }))
        : [];
    if (!['green', 'yellow', 'red'].includes(s.traffic)) s.traffic = 'green';
    if (!['medical', 'general'].includes(s.rpgMode)) s.rpgMode = 'medical';
    const mec = s.mecanicas && typeof s.mecanicas === 'object' ? s.mecanicas : {};
    const sub = (v, validos, d) => (Array.isArray(v) ? v.filter(x => validos.includes(x)) : d);
    s.mecanicas = {
        nivel: Object.keys(NIVELES).includes(mec.nivel) ? mec.nivel : DEFAULT_MECANICAS.nivel,
        categorias: sub(mec.categorias, CATEGORIA_IDS, DEFAULT_MECANICAS.categorias),
        extras: sub(mec.extras, EXTRA_IDS, DEFAULT_MECANICAS.extras),
        pensarAntes: typeof mec.pensarAntes === 'boolean' ? mec.pensarAntes : DEFAULT_MECANICAS.pensarAntes,
    };
    s.ausentes = ausentesDeHoy({ ausentesFecha: s.ausentesFecha, ausentes: strList(s.ausentes) });
    s.sonidoSilencio = s.sonidoSilencio !== false;
    s.currentLeader = typeof s.currentLeader === 'string' ? s.currentLeader : '';
    s.equipos = equiposSan(s.equipos);
    if (!['auto', 'equipos', 'lista'].includes(s.examenFuente)) s.examenFuente = 'auto';
    if (typeof s.ruletaTexto !== 'string') s.ruletaTexto = null;
    s.bingo = bingoSan(s.bingo);
    s.participacion = participacionSan(s.participacion);
    s.gruposRPG = gruposSan(s.gruposRPG);
    s.grupoActivo = typeof s.grupoActivo === 'string' && s.grupoActivo.trim() ? s.grupoActivo.trim().slice(0, 40) : 'General';
    s.customTitle = typeof s.customTitle === 'string' ? s.customTitle : '';
    s.customSubtitle = typeof s.customSubtitle === 'string' ? s.customSubtitle : '';
    if (typeof s.triviaQA !== 'string') s.triviaQA = null;
    // Un "código rojo" que ya venció (p. ej. se cerró la pestaña a mitad) no
    // debe reaparecer al abrir la app.
    if (!s.isRedCodeActive || !num(s.redCodeEndTime, 0) || s.redCodeEndTime < Date.now()) {
        s.isRedCodeActive = false;
        s.redCodeEndTime = null;
    }
    return s;
};

const loadInitial = () => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (!saved) return { ...DEFAULT_STATE, lastReset: new Date().toISOString() };
        return sanitize(JSON.parse(saved));
    } catch {
        return { ...DEFAULT_STATE, lastReset: new Date().toISOString() };
    }
};

const PersistenceContext = createContext(null);

export const PersistenceProvider = ({ children }) => {
    const [state, setState] = useState(loadInitial);

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch (err) {
            console.warn("Persistence save failed:", err);
        }
    }, [state]);

    // Si la app se queda abierta de un día para otro, las ausencias de ayer se
    // quitan al volver a ella.
    useEffect(() => {
        const revisar = () => {
            if (document.visibilityState !== 'visible') return;
            setState(prev => (prev.ausentes.length > 0 && prev.ausentesFecha !== hoy() ? { ...prev, ausentes: [] } : prev));
        };
        document.addEventListener('visibilitychange', revisar);
        return () => document.removeEventListener('visibilitychange', revisar);
    }, []);

    // Acepta un objeto o una función (prev => cambios) para actualizar a partir
    // del estado más reciente, sin depender de una copia vieja.
    const updateState = useCallback((updates) => {
        setState((prev) => ({ ...prev, ...(typeof updates === 'function' ? updates(prev) : updates) }));
    }, []);

    // Reemplaza el estado completo desde un respaldo importado. Se fusiona sobre
    // los valores por defecto para tolerar respaldos antiguos a los que les
    // falten claves nuevas (y descartar cualquier clave desconocida sobrante).
    const importState = useCallback((incoming) => {
        if (!incoming || typeof incoming !== 'object') return;
        setState(sanitize({
            ...incoming,
            lastReset: incoming.lastReset || new Date().toISOString(),
        }));
    }, []);

    // Reinicia SOLO el progreso del grupo activo. Lista, participación, banco de
    // trivia, equipos y demás grupos no se tocan.
    const resetProgress = useCallback(() => {
        setState((prev) => {
            const activo = prev.grupoActivo || 'General';
            const vacio = { xp: 0, health: 100, badges: [] };
            return {
                ...prev,
                ...vacio,
                gruposRPG: { ...(prev.gruposRPG || {}), [activo]: vacio },
                lastReset: new Date().toISOString(),
            };
        });
    }, []);

    return (
        <PersistenceContext.Provider value={{ state, updateState, resetProgress, importState }}>
            {children}
        </PersistenceContext.Provider>
    );
};

export function usePersistence() {
    const ctx = useContext(PersistenceContext);
    if (!ctx) {
        throw new Error("usePersistence debe usarse dentro de PersistenceProvider");
    }
    return ctx;
}
