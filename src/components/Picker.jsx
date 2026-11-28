import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Trash2, Shuffle as ShuffleIcon, Save } from 'lucide-react';
import { RNG, cleanLines } from '../utils/rng';
import { sumarParticipacion, participacionCSV } from '../utils/participacion';
import { UserX, Download } from 'lucide-react';
import { useNotifications } from './NotificationContext';
import { usePersistence } from '../hooks/usePersistence';
import Shuffle from './Shuffle';
import AnimatedList from './AnimatedList';

const newRosterId = () => (crypto.randomUUID && crypto.randomUUID()) || `roster-${Date.now()}`;

const Picker = ({ onItemsChange, items = [] }) => {
    const { alert, confirm, notify } = useNotifications();
    const { state, updateState } = usePersistence();
    const savedRosters = state.savedRosters || [];
    const [rosterName, setRosterName] = useState('');
    const [inputText, setInputText] = useState(items.join('\n'));
    const [result, setResult] = useState(null);
    const [history, setHistory] = useState([]);
    const lastSyncRef = useRef(items.join('\n'));

    // Keep textarea in sync with shared roster when it changes elsewhere (p. ej.
    // al restaurar un respaldo). Se compara contra el texto LIMPIO: así un salto
    // de línea recién escrito (que aún no es un nombre) no se borra al teclear.
    useEffect(() => {
        const joined = items.join('\n');
        if (joined !== lastSyncRef.current && joined !== cleanLines(inputText).join('\n')) {
            setInputText(joined);
        }
        lastSyncRef.current = joined;
    }, [items, inputText]);

    const handleTextChange = (e) => {
        const text = e.target.value;
        setInputText(text);
        lastSyncRef.current = cleanLines(text).join('\n');
        if (onItemsChange) onItemsChange(cleanLines(text));
    };

    const saveRoster = async () => {
        const rosterItems = cleanLines(inputText);
        if (rosterItems.length === 0) {
            return await alert('Lista vacía', 'Escribe algunos nombres antes de guardar la lista.');
        }
        const name = rosterName.trim() || `Lista ${savedRosters.length + 1}`;
        const existing = savedRosters.find(r => r.name.toLowerCase() === name.toLowerCase());
        let next;
        if (existing) {
            const ok = await confirm('Actualizar lista', `Ya existe una lista llamada "${name}". ¿Reemplazar sus nombres por los actuales?`);
            if (!ok) return;
            next = savedRosters.map(r => (r.id === existing.id ? { ...r, items: rosterItems } : r));
        } else {
            next = [...savedRosters, { id: newRosterId(), name, items: rosterItems }];
        }
        updateState({ savedRosters: next });
        setRosterName('');
        notify(`Lista "${name}" guardada`, 'achievement', '📚');
    };

    const loadRoster = (r) => {
        const joined = r.items.join('\n');
        setInputText(joined);
        lastSyncRef.current = joined;
        if (onItemsChange) onItemsChange(r.items);
        setResult(null);
        notify(`Lista "${r.name}" activada`, 'achievement', '✅');
    };

    const deleteRoster = async (r) => {
        const ok = await confirm('Borrar lista', `¿Borrar la lista "${r.name}"? Esta acción no se puede deshacer.`);
        if (!ok) return;
        updateState({ savedRosters: savedRosters.filter(x => x.id !== r.id) });
    };

    const ausentes = state.ausentes || [];
    const toggleAusente = (nombre) => updateState(prev => {
        const lista = prev.ausentes || [];
        return { ausentes: lista.includes(nombre) ? lista.filter(x => x !== nombre) : [...lista, nombre] };
    });

    // Registro de participación: une la lista actual con los nombres que ya tienen historial.
    const part = state.participacion || {};
    const nombresPart = Array.from(new Set([...items, ...Object.keys(part)]));
    const filasPart = nombresPart.map(nombre => ({
        nombre,
        salidas: part[nombre]?.salidas || 0,
        aciertos: part[nombre]?.aciertos || 0,
        fallos: part[nombre]?.fallos || 0,
    }));

    const exportarParticipacion = () => {
        const blob = new Blob([participacionCSV(part, nombresPart)], { type: 'text/csv;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'participacion.csv';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const borrarParticipacion = async () => {
        const ok = await confirm('Borrar participación', '¿Borrar el registro de salidas, aciertos y fallos de todos los alumnos? No se puede deshacer.');
        if (ok) updateState({ participacion: {} });
    };

    const pickOne = async () => {
        const todos = cleanLines(inputText);
        const cleaned = todos.filter(n => !ausentes.includes(n));
        if (todos.length === 0) {
            return await alert("Faltan datos", "Escribe algunos nombres o términos primero para poder sortear.");
        }
        if (cleaned.length === 0) {
            return await alert("Nadie disponible", "Todos los nombres están marcados como ausentes hoy. Quita alguna marca para sortear.");
        }
        const key = RNG.keyFromItems("picker", cleaned);
        const chosen = RNG.pick(cleaned, key);
        setResult(chosen);
        setHistory((prev) => [chosen, ...prev].slice(0, 10));
        updateState(prev => ({ participacion: sumarParticipacion(prev.participacion, chosen, 'salidas') }));
    };

    return (
        <div className="grid">
            <div className="card card-main">
                <h2>Sorteo de participación</h2>
                <p className="muted ge-329a9c" >Ingresa los nombres de los alumnos o equipos para rifar turnos de forma justa.</p>
                
                <div className="row ge-329a9c" >
                    <button className="btn" onClick={() => {
                        const demoNames = ['Ana García', 'Luis Pérez', 'María Rodríguez', 'Juan C.', 'Elena S.', 'Dr. House'];
                        setInputText(demoNames.join('\n'));
                        lastSyncRef.current = demoNames.join('\n');
                        if (onItemsChange) onItemsChange(demoNames);
                    }}>
                        <Sparkles size={16} aria-hidden /> Cargar ejemplo
                    </button>
                    <button className="btn danger" onClick={async () => {
                        const ok = await confirm("Limpiar lista", "¿Borrar todos los nombres? Esta acción no se puede deshacer.");
                        if (!ok) return;
                        setInputText('');
                        lastSyncRef.current = '';
                        if (onItemsChange) onItemsChange([]);
                        setResult(null);
                    }}>
                        <Trash2 size={16} aria-hidden /> Limpiar todo
                    </button>
                </div>

                <label>Opciones (una por línea)</label>
                <textarea
                    aria-label="Lista de alumnos o equipos"
                    value={inputText}
                    onChange={handleTextChange}
                    rows={6} className="ge-5a91f7" 
                />

                <div className="absent-box">
                    <div className="absent-head">
                        <strong><UserX size={16} aria-hidden /> Hoy no vinieron</strong>
                        {ausentes.length > 0 && (
                            <button type="button" className="btn btn-sm" onClick={() => updateState({ ausentes: [] })}>Ya llegaron todos</button>
                        )}
                    </div>
                    {items.length === 0 ? (
                        <p className="muted">Escribe la lista para marcar a quien no vino. Esos alumnos no saldrán en el sorteo ni en las demás herramientas.</p>
                    ) : (
                        <div className="absent-chips">
                            {items.map(n => {
                                const ausente = ausentes.includes(n);
                                return (
                                    <button
                                        key={n}
                                        type="button"
                                        className={`absent-chip${ausente ? ' on' : ''}`}
                                        aria-pressed={ausente}
                                        onClick={() => toggleAusente(n)}
                                    >
                                        {ausente ? '✕ ' : ''}{n}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="divider"></div>

                <div className="row">
                    <button className="btn primary" onClick={pickOne}><ShuffleIcon size={16} aria-hidden /> Elegir alumno</button>
                    <button className="btn" onClick={() => setHistory([])} disabled={history.length === 0}>Limpiar historial</button>
                </div>

                <div className="out ge-6036d8" >
                    {result ? (
                        <Shuffle
                            text={result}
                            key={result}
                            shuffleTimes={5}
                            duration={0.5}
                            className="win-text ge-2f8df1"
                            
                        />
                    ) : "—"}
                </div>
            </div>

            <div className="card card-quiet">
                <h2>Mis listas de clase</h2>
                <p className="muted ge-329a9c" >Guarda varias listas (grupos) y cámbialas con un clic. Se guardan en este dispositivo.</p>
                <div className="row ge-c5f535" >
                    <input
                        type="text"
                        aria-label="Nombre de la lista"
                        value={rosterName}
                        onChange={e => setRosterName(e.target.value)}
                        placeholder="Nombre de la lista (ej. 2° A)" className="ge-d2dc0a" 
                    />
                    <button className="btn" onClick={saveRoster}><Save size={16} aria-hidden /> Guardar actual</button>
                </div>
                <div className="divider"></div>
                {savedRosters.length === 0 ? (
                    <div className="smallout">Aún no has guardado listas. Escribe nombres arriba y pulsa "Guardar actual".</div>
                ) : (
                    <div className="ge-60496a" >
                        {savedRosters.map(r => (
                            <div key={r.id} className="ge-9363df" >
                                <div className="ge-694287" >
                                    <div className="ge-09a651" >{r.name}</div>
                                    <div className="muted ge-199b58" >{r.items.length} alumno(s)</div>
                                </div>
                                <button className="btn btn-sm good" onClick={() => loadRoster(r)}>Cargar</button>
                                <button className="btn btn-sm danger" onClick={() => deleteRoster(r)} title="Borrar lista" aria-label={`Borrar ${r.name}`}><Trash2 size={16} aria-hidden /></button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="card ge-4a0bf3" >
                <h2>Historial reciente</h2>
                <div className="ge-14d95c" >
                    {history.length > 0 ? (
                        <AnimatedList
                            items={history}
                            displayScrollbar={false}
                            itemClassName="orderitem"
                        />
                    ) : (
                        <div className="smallout">Sin sorteos recientes.</div>
                    )}
                </div>
            </div>

            <div className="card card-quiet ge-493b1c" >
                <div className="row ge-7e5ee0" >
                    <h2 className="ge-1c244e" >Participación</h2>
                    <div className="row">
                        <button className="btn" onClick={exportarParticipacion} disabled={filasPart.length === 0}><Download size={16} aria-hidden /> Descargar CSV</button>
                        <button className="btn danger" onClick={borrarParticipacion} disabled={filasPart.length === 0}>Borrar registro</button>
                    </div>
                </div>
                <p className="muted ge-137d30" >
                    Cuántas veces salió cada alumno en el sorteo y en la trivia, y cuántos aciertos y fallos tuvo.
                </p>
                {filasPart.length === 0 ? (
                    <div className="smallout">Aún no hay sorteos registrados.</div>
                ) : (
                    <div className="table-wrap">
                        <table className="part-table">
                            <thead>
                                <tr><th>Alumno</th><th>Salidas</th><th>Aciertos</th><th>Fallos</th></tr>
                            </thead>
                            <tbody>
                                {filasPart.map(f => (
                                    <tr key={f.nombre}>
                                        <td>{f.nombre}{ausentes.includes(f.nombre) && <span className="pill absent-pill">ausente hoy</span>}</td>
                                        <td>{f.salidas}</td>
                                        <td>{f.aciertos}</td>
                                        <td>{f.fallos}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Picker;
