import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Trash2, Save, UserX, Download, Shuffle } from 'lucide-react';
import { cleanLines } from '../utils/rng';
import { participacionCSV, esListaDemo } from '../utils/participacion';
import { descargarCSV, hoy } from '../utils/descargar';
import { useNotifications } from './NotificationContext';
import { usePersistence } from '../hooks/usePersistence';

const EJEMPLO = ['Ana García', 'Luis Pérez', 'María Rodríguez', 'Juan C.', 'Elena S.', 'Dr. House'];

const newRosterId = () => (crypto.randomUUID && crypto.randomUUID()) || `roster-${Date.now()}`;
const irA = (id) => window.dispatchEvent(new CustomEvent('abrir-pestana', { detail: id }));

// Mi grupo: el único lugar donde se escribe la lista. Asistencia, listas
// guardadas y participación viven aquí porque hablan de las mismas personas.
const Roster = () => {
    const { alert, confirm, notify } = useNotifications();
    const { state, updateState } = usePersistence();
    const items = state.pickerItems;
    const { savedRosters, ausentes, participacion } = state;
    const demo = esListaDemo(items);

    const [rosterName, setRosterName] = useState('');
    const [verTodos, setVerTodos] = useState(false);
    // Con la lista de ejemplo el cuadro arranca vacío: nadie tiene que borrarla.
    const [inputText, setInputText] = useState(() => (demo ? '' : items.join('\n')));
    const lastSyncRef = useRef(items);

    // Si la lista cambia desde fuera (al restaurar un respaldo), el cuadro la
    // sigue. Lo que se teclea aquí no vuelve a entrar: así un salto de línea
    // recién escrito, que aún no es un nombre, no se borra.
    useEffect(() => {
        if (items === lastSyncRef.current) return;
        lastSyncRef.current = items;
        setInputText(esListaDemo(items) ? '' : items.join('\n'));
    }, [items]);

    const setLista = (texto) => {
        const nombres = cleanLines(texto);
        lastSyncRef.current = nombres;
        setInputText(texto);
        updateState({ pickerItems: nombres });
    };

    const repetidos = demo ? [] : [...new Set(items.filter((n, i) => items.indexOf(n) !== i))];
    const unicos = demo ? [] : [...new Set(items)];
    const ausentesAqui = unicos.filter(n => ausentes.includes(n));

    const toggleAusente = (nombre) => updateState(prev => ({
        ausentesFecha: hoy(),
        ausentes: prev.ausentes.includes(nombre)
            ? prev.ausentes.filter(x => x !== nombre)
            : [...prev.ausentes, nombre],
    }));

    const saveRoster = async (e) => {
        e.preventDefault();
        const nombres = cleanLines(inputText);
        if (nombres.length === 0) {
            await alert('Lista vacía', 'Escribe algunos nombres antes de guardar la lista.');
            return;
        }
        const name = rosterName.trim() || `Lista ${savedRosters.length + 1}`;
        const existing = savedRosters.find(r => r.name.toLowerCase() === name.toLowerCase());
        if (existing) {
            const ok = await confirm('Actualizar lista', `Ya existe una lista llamada "${name}". ¿Reemplazar sus nombres por los actuales?`, 'Reemplazar');
            if (!ok) return;
        }
        updateState(prev => ({
            savedRosters: existing
                ? prev.savedRosters.map(r => (r.id === existing.id ? { ...r, items: nombres } : r))
                : [...prev.savedRosters, { id: newRosterId(), name, items: nombres }],
        }));
        setRosterName('');
        notify(`Lista "${name}" guardada`, 'achievement', '📚');
    };

    const esActiva = (r) => r.items.length === items.length && r.items.every((n, i) => n === items[i]);

    const loadRoster = async (r) => {
        // La lista escrita y sin guardar se perdería al cargar otra.
        const sinGuardar = items.length > 0 && !demo && !savedRosters.some(esActiva);
        if (sinGuardar && !(await confirm('Cambiar de lista', `La lista actual (${items.length} nombres) no está guardada y se reemplazará por "${r.name}".`, 'Cambiar'))) return;
        setLista(r.items.join('\n'));
        notify(`Lista "${r.name}" activada`, 'achievement', '✅');
    };

    const deleteRoster = async (r) => {
        if (!(await confirm('Borrar lista', `¿Borrar la lista guardada "${r.name}"? No se puede deshacer.`, 'Borrar lista'))) return;
        updateState(prev => ({ savedRosters: prev.savedRosters.filter(x => x.id !== r.id) }));
    };

    const limpiar = async () => {
        if (await confirm('Limpiar lista', '¿Borrar todos los nombres? Las listas guardadas se conservan.', 'Borrar nombres')) setLista('');
    };

    // Participación: por defecto, solo la lista activa. Los registros de otros
    // grupos siguen guardados y se muestran si se piden.
    const deOtros = Object.keys(participacion).filter(n => !unicos.includes(n));
    const nombresPart = verTodos ? [...unicos, ...deOtros] : unicos;

    const borrarParticipacion = async () => {
        const quienes = verTodos ? 'todos los grupos' : 'los alumnos de esta lista';
        if (!(await confirm('Borrar participación', `¿Borrar las salidas, aciertos y fallos de ${quienes}? No se puede deshacer.`, 'Borrar registro'))) return;
        updateState(prev => ({
            participacion: Object.fromEntries(Object.entries(prev.participacion).filter(([n]) => !nombresPart.includes(n))),
        }));
    };

    return (
        <div className="grid roster-grid">
            <div className="card card-main">
                <div className="card-head">
                    <h2>Lista de alumnos</h2>
                    {!demo && items.length > 0 && <span className="pill">{items.length} nombre{items.length === 1 ? '' : 's'}</span>}
                </div>
                <label htmlFor="lista-grupo">Un nombre por línea. Puedes pegarla desde Excel o Word.</label>
                <textarea
                    id="lista-grupo"
                    aria-label="Lista de alumnos"
                    value={inputText}
                    onChange={(e) => setLista(e.target.value)}
                    rows={10}
                    placeholder={'Ana García\nLuis Pérez\nMaría Rodríguez'}
                    className="picker-1"
                />
                {repetidos.length > 0 && (
                    <p className="field-warn" role="status">
                        Nombre repetido: {repetidos.join(', ')}. Agrega un apellido para distinguirlos.
                    </p>
                )}
                <div className="row card-actions">
                    <button className="btn primary" onClick={() => irA('picker')} disabled={demo || items.length === 0}>
                        <Shuffle size={16} aria-hidden /> Ir al sorteo
                    </button>
                    {(demo || items.length === 0) ? (
                        <button className="btn" onClick={() => setLista(EJEMPLO.join('\n'))}>
                            <Sparkles size={16} aria-hidden /> Cargar ejemplo
                        </button>
                    ) : (
                        <button className="btn danger" onClick={limpiar}><Trash2 size={16} aria-hidden /> Limpiar lista</button>
                    )}
                </div>
            </div>

            <div className="roster-side">
                <div className="card">
                    <div className="card-head">
                        <h2><UserX size={20} aria-hidden /> ¿Quién no vino hoy?</h2>
                        {ausentesAqui.length > 0 && (
                            <button type="button" className="btn btn-sm" onClick={() => updateState({ ausentes: [] })}>Ya llegaron todos</button>
                        )}
                    </div>
                    {unicos.length === 0 ? (
                        <p className="muted">Escribe la lista y toca a quien faltó: no saldrá en ninguna herramienta. Mañana las marcas se borran solas.</p>
                    ) : (
                        <>
                            <p className="muted roster-hint">Toca a quien faltó: no saldrá en ninguna herramienta. Mañana las marcas se borran solas.</p>
                            <div className="absent-chips">
                                {unicos.map(n => {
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
                        </>
                    )}
                </div>

                <div className="card card-quiet">
                    <h2>Listas guardadas</h2>
                    <form className="row picker-4" onSubmit={saveRoster}>
                        <input
                            type="text"
                            aria-label="Nombre de la lista"
                            value={rosterName}
                            onChange={e => setRosterName(e.target.value)}
                            placeholder="Nombre de la lista (ej. 2° A)"
                            className="compartido-11"
                        />
                        <button type="submit" className="btn"><Save size={16} aria-hidden /> Guardar lista</button>
                    </form>
                    {savedRosters.length === 0 ? (
                        <p className="muted compartido-10">Si das clase a varios grupos, guarda cada lista y cámbiala con un clic.</p>
                    ) : (
                        <div className="compartido-19 compartido-10">
                            {savedRosters.map(r => {
                                const activa = esActiva(r);
                                return (
                                    <div key={r.id} className="picker-5">
                                        <div className="picker-6">
                                            <div className="compartido-16">{r.name}</div>
                                            <div className="muted compartido-17">{r.items.length} alumno(s)</div>
                                        </div>
                                        {activa
                                            ? <span className="pill">En uso</span>
                                            : <button className="btn btn-sm good" onClick={() => loadRoster(r)} aria-label={`Usar ${r.name}`}>Usar</button>}
                                        <button className="btn btn-sm danger" onClick={() => deleteRoster(r)} aria-label={`Borrar ${r.name}`}><Trash2 size={16} aria-hidden /></button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>

            <div className="card card-quiet picker-9">
                <div className="row compartido-4">
                    <h2 className="compartido-5">Participación</h2>
                    <div className="row">
                        <button className="btn" onClick={() => descargarCSV('participacion.csv', participacionCSV(participacion, nombresPart))} disabled={nombresPart.length === 0}><Download size={16} aria-hidden /> Descargar CSV</button>
                        <button className="btn danger" onClick={borrarParticipacion} disabled={!nombresPart.some(n => participacion[n])}>Borrar registro</button>
                    </div>
                </div>
                <p className="muted picker-10">
                    Cuántas veces le tocó participar a cada quien (Sorteo, Clase en vivo, Trivia y Mecánicas) y cómo le fue en la trivia.
                </p>
                {deOtros.length > 0 && (
                    <label className="check-row">
                        <input type="checkbox" checked={verTodos} onChange={e => setVerTodos(e.target.checked)} />
                        Incluir {deOtros.length} nombre(s) de otras listas
                    </label>
                )}
                {nombresPart.length === 0 ? (
                    <div className="smallout">Escribe tu lista para empezar el registro.</div>
                ) : (
                    <div className="table-wrap">
                        <table className="part-table">
                            <thead>
                                <tr><th>Alumno</th><th>Salidas</th><th>Aciertos</th><th>Fallos</th></tr>
                            </thead>
                            <tbody>
                                {nombresPart.map(n => (
                                    <tr key={n}>
                                        <td>{n}{ausentes.includes(n) && <span className="pill absent-pill">ausente hoy</span>}</td>
                                        <td>{participacion[n]?.salidas || 0}</td>
                                        <td>{participacion[n]?.aciertos || 0}</td>
                                        <td>{participacion[n]?.fallos || 0}</td>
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

export default Roster;
