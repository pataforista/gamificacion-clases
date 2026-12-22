import React, { useState, useRef } from 'react';
import { Shuffle as ShuffleIcon, Maximize2, Minimize2, RotateCcw } from 'lucide-react';
import { RNG, RONDA_TURNOS } from '../utils/rng';
import { anotar } from '../utils/participacion';
import { useNotifications } from './NotificationContext';
import { useAudio } from './AudioContext';
import { usePersistence } from '../hooks/usePersistence';
import { useFullscreen } from '../hooks/useFullscreen';
import Shuffle from './Shuffle';

const Picker = ({ pickerItems = [] }) => {
    const { alert } = useNotifications();
    const { playSFX } = useAudio();
    const { updateState } = usePersistence();
    const fsRef = useRef(null);
    const { isFullscreen, toggle: toggleFullscreen } = useFullscreen(fsRef);
    const [result, setResult] = useState(null); // { nombre, vez }
    const [history, setHistory] = useState([]);
    const [, refrescar] = useState(0);

    const faltan = RNG.pendientes(pickerItems, RONDA_TURNOS);
    const total = pickerItems.length;

    const pickOne = async () => {
        if (total === 0) {
            await alert('Nadie disponible', 'Escribe la lista en Mi grupo, o revisa que no estén todos marcados como ausentes.');
            return;
        }
        const nombre = RNG.pickFair(pickerItems, RONDA_TURNOS);
        playSFX('boing');
        setResult(prev => ({ nombre, vez: (prev?.vez || 0) + 1 }));
        setHistory(prev => [nombre, ...prev].slice(0, 20));
        updateState(anotar(nombre, 'salidas'));
    };

    const nuevaRonda = () => {
        RNG.resetRonda(RONDA_TURNOS);
        setResult(null);
        refrescar(n => n + 1);
    };

    return (
        <div className="grid picker-grid">
            <div ref={fsRef} className="card card-main fs-card">
                <div className="card-head">
                    <h2>¿A quién le toca?</h2>
                    <button className="btn btn-sm" onClick={toggleFullscreen}>
                        {isFullscreen ? <><Minimize2 size={16} aria-hidden /> Salir</> : <><Maximize2 size={16} aria-hidden /> Proyector</>}
                    </button>
                </div>

                <div className="out picker-2" aria-live="polite">
                    {result ? (
                        <Shuffle
                            text={result.nombre}
                            key={result.vez}
                            shuffleTimes={5}
                            duration={0.5}
                            className="win-text picker-3"
                        />
                    ) : <span className="empty-hint">Pulsa «Elegir alumno»</span>}
                </div>

                <button className="btn primary liveclass-4" onClick={pickOne}>
                    <ShuffleIcon size={18} aria-hidden /> Elegir alumno
                </button>

                {total > 0 && (
                    <div className="round-line">
                        <span>
                            {faltan.length === 0
                                ? 'Ya pasaron todos. El siguiente sorteo abre otra ronda.'
                                : `Faltan ${faltan.length} de ${total} por pasar en esta ronda.`}
                        </span>
                        <button className="btn btn-sm" onClick={nuevaRonda} disabled={faltan.length === total}>
                            <RotateCcw size={14} aria-hidden /> Empezar ronda nueva
                        </button>
                    </div>
                )}
            </div>

            <div className="card card-quiet picker-7">
                <div className="card-head">
                    <h2>Quién ya pasó</h2>
                    {history.length > 0 && <button className="btn btn-sm" onClick={() => setHistory([])}>Vaciar</button>}
                </div>
                <div className="picker-8">
                    {history.length > 0 ? (
                        <ol className="history-ol">
                            {history.map((n, i) => <li key={history.length - i}>{n}</li>)}
                        </ol>
                    ) : (
                        <p className="muted">Aquí aparecen los últimos elegidos. El conteo por alumno está en Mi grupo → Participación.</p>
                    )}
                </div>
            </div>
        </div>
    );
};

export default Picker;
