import React, { createContext, useContext, useState, useRef, useCallback, useMemo, useEffect } from 'react';

const AudioCtx = createContext();

export const useAudio = () => {
    const context = useContext(AudioCtx);
    if (!context) {
        throw new Error('useAudio debe usarse dentro de AudioProvider');
    }
    return context;
};

// Colección de canciones de espera/transición estables.
// Todas son locales (las sintetizadas se regeneran con
// `node scripts/generate-sounds.mjs`), así que funcionan offline
// desde la primera carga.
export const WAITING_TRACKS = {
    jeopardy: { name: 'Jeopardy Tema', url: '/sounds/Jeopardy-Theme.mp3' },
    cien_mexicanos: { name: '100 Mexicanos Dijeron', url: '/sounds/100-Mexicanos-dijieron-Tiempo-en-el-Relo.mp3' },
    fun: { name: 'Divertido', url: '/sounds/musica-divertida.mp3' },
    tension: { name: 'Tensión Máxima', url: '/sounds/musica-tension.mp3' },
    dance: { name: 'Energía', url: '/sounds/musica-energia.mp3' },
    thinking: { name: 'Pensando...', url: '/sounds/musica-pensando.mp3' },
};

export const GAME_SFX = {
  intro: '/sounds/musica intro para juego.mp3',
  correct: '/sounds/100-Mexicanos-Dijieron-Respuesta-Correct.mp3',
  correct_alt: '/sounds/buena.mp3',
  incorrect: '/sounds/error 2.mp3',
  incorrect_heavy: '/sounds/error.mp3',
  lose: '/sounds/sfx-lose.mp3',
  click: '/sounds/sfx-click.mp3',
  boing: '/sounds/sfx-boing.mp3',
  applause: '/sounds/aplausos.mp3',
  victory: '/sounds/100-Mexicanos-Dijeron-Musica-de-triunfo_Media.mp3',
  buzzer: '/sounds/sfx-buzzer.mp3',
  drumroll: '/sounds/sfx-drumroll.mp3',
  tick: '/sounds/sfx-tick.mp3',
};

// Cache for SFX elements to prevent memory leaks
const sfxCache = {};

const SONIDO_KEY = 'app-sonido';
const cargarSonido = () => {
    try {
        const g = JSON.parse(localStorage.getItem(SONIDO_KEY) || 'null');
        if (g && Number.isFinite(g.volume)) {
            return { volume: Math.max(0, Math.min(1, g.volume)), muted: g.muted === true };
        }
    } catch { /* sin almacenamiento */ }
    return { volume: 0.7, muted: false };
};

export const AudioProvider = ({ children }) => {
    const [{ volume, muted }, setSonido] = useState(cargarSonido);
    const [currentTrack, setCurrentTrack] = useState(null);
    const audioRef = useRef(null);
    if (audioRef.current === null) audioRef.current = new Audio();
    // El estado vigente también vive en refs: play/stop/playSFX no cambian de
    // identidad y nunca leen un volumen o una pista viejos.
    const trackRef = useRef(null);
    const nivelRef = useRef(muted ? 0 : volume);

    useEffect(() => {
        nivelRef.current = muted ? 0 : volume;
        audioRef.current.volume = nivelRef.current;
        try { localStorage.setItem(SONIDO_KEY, JSON.stringify({ volume, muted })); } catch { /* sin almacenamiento */ }
    }, [volume, muted]);

    const play = useCallback((trackKey, loop = true) => {
        const track = WAITING_TRACKS[trackKey];
        if (!track) {
            console.warn(`Track not found: ${trackKey}`);
            return;
        }
        const audio = audioRef.current;
        // Si ya está sonando, no reiniciar
        if (trackRef.current === trackKey && !audio.paused) return;

        audio.pause();
        audio.src = track.url;
        audio.volume = nivelRef.current;
        audio.loop = loop;
        audio.play()?.catch(err => console.warn('Audio play error:', err));
        trackRef.current = trackKey;
        setCurrentTrack(trackKey);
    }, []);

    const stop = useCallback(() => {
        const audio = audioRef.current;
        if (!audio.paused) audio.pause();
        audio.currentTime = 0;
        trackRef.current = null;
        setCurrentTrack(null);
    }, []);

    const changeVolume = useCallback((v) => {
        const vol = Math.max(0, Math.min(1, v));
        // Mover el control siempre quita el silencio; llevarlo a cero lo pone.
        setSonido(prev => (vol === 0 ? { ...prev, muted: true } : { volume: vol, muted: false }));
    }, []);

    const toggleMute = useCallback(() => setSonido(prev => ({ ...prev, muted: !prev.muted })), []);

    const playSFX = useCallback((sfxKey) => {
        const url = GAME_SFX[sfxKey];
        if (!url) {
            console.warn(`SFX not found: ${sfxKey}`);
            return;
        }
        if (nivelRef.current === 0) return;
        let sfx = sfxCache[url];
        if (!sfx) {
            sfx = new Audio(url);
            sfxCache[url] = sfx;
        }
        sfx.volume = nivelRef.current;
        sfx.currentTime = 0;
        sfx.play().catch(err => console.warn('SFX play error:', err));
    }, []);

    // Memoizado para que los consumidores no se re-ejecuten en cada render.
    const value = useMemo(() => ({
        currentTrack, volume, muted, play, playSFX, stop, changeVolume, toggleMute,
    }), [currentTrack, volume, muted, play, playSFX, stop, changeVolume, toggleMute]);

    return (
        <AudioCtx.Provider value={value}>
            {children}
        </AudioCtx.Provider>
    );
};
