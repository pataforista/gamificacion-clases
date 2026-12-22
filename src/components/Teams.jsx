import React, { useState } from 'react';
import { motion } from 'motion/react';
import { RefreshCw, Copy, Users, ClipboardCheck } from 'lucide-react';
import { useNotifications } from './NotificationContext';
import { usePersistence } from '../hooks/usePersistence';
import { RNG } from '../utils/rng';
import NumberInput from './NumberInput';

const MAX_EQUIPOS = 12;

const Teams = ({ pickerItems = [] }) => {
    const { alert, confirm, notify } = useNotifications();
    const { state, updateState } = usePersistence();
    const teams = state.equipos;
    const [modo, setModo] = useState('equipos'); // 'equipos' | 'personas'
    const [numEquipos, setNumEquipos] = useState(Math.max(2, Math.min(MAX_EQUIPOS, teams.length || 2)));
    const [porEquipo, setPorEquipo] = useState(4);

    const total = pickerItems.length;
    const cuantos = modo === 'equipos' ? numEquipos : Math.max(1, Math.ceil(total / porEquipo));
    const base = Math.floor(total / cuantos);
    const resto = total % cuantos;
    const resumen = total === 0
        ? 'Aún no hay alumnos en tu lista.'
        : cuantos > total
            ? `Solo hay ${total} alumno(s): baja el número de equipos.`
            : `${total} alumnos → ${resto === 0
                ? `${cuantos} equipo(s) de ${base}`
                : `${resto} equipo(s) de ${base + 1} y ${cuantos - resto} de ${base}`}.`;

    const generateTeams = async () => {
        if (total === 0) {
            await alert('Sin alumnos', 'Escribe la lista en Mi grupo, o revisa que no estén todos marcados como ausentes.');
            return;
        }
        if (cuantos > total) {
            await alert('Más equipos que alumnos', `Pediste ${cuantos} equipos pero solo hay ${total} alumno(s). Reduce el número de equipos.`);
            return;
        }
        if (cuantos > MAX_EQUIPOS) {
            await alert('Demasiados equipos', `Saldrían ${cuantos} equipos y el máximo es ${MAX_EQUIPOS}. Pon más personas en cada uno.`);
            return;
        }
        const nuevos = Array.from({ length: cuantos }, (_, i) => ({ nombre: teams[i]?.nombre || `Equipo ${i + 1}`, integrantes: [] }));
        RNG.shuffle(pickerItems).forEach((n, i) => nuevos[i % cuantos].integrantes.push(n));
        updateState({ equipos: nuevos });
    };

    const renombrar = (i, nombre) => updateState(prev => ({
        equipos: prev.equipos.map((t, j) => (j === i ? { ...t, nombre } : t)),
    }));

    const copyToClipboard = async () => {
        const text = teams.map(t => `${t.nombre.toUpperCase()}:\n${t.integrantes.map(m => `- ${m}`).join('\n')}`).join('\n\n');
        try {
            await navigator.clipboard.writeText(text);
            notify('Equipos copiados al portapapeles', 'achievement', '📋');
        } catch {
            await alert('No se pudo copiar', 'El navegador bloqueó el portapapeles. Selecciona los equipos en pantalla y cópialos a mano.');
        }
    };

    const limpiar = async () => {
        if (await confirm('Borrar equipos', '¿Borrar los equipos formados? Tu lista de alumnos no cambia.', 'Borrar equipos')) updateState({ equipos: [] });
    };

    const jugarExamen = () => {
        updateState({ examenFuente: 'equipos' });
        window.dispatchEvent(new CustomEvent('abrir-pestana', { detail: 'exam' }));
    };

    return (
        <div className="stack">
            <div className="card card-main">
                <h2>Formar equipos</h2>
                <div className="team-form">
                    <div className="seg" role="group" aria-label="Cómo repartir">
                        <button type="button" aria-pressed={modo === 'equipos'} onClick={() => setModo('equipos')}>Por número de equipos</button>
                        <button type="button" aria-pressed={modo === 'personas'} onClick={() => setModo('personas')}>Por personas en cada uno</button>
                    </div>
                    {modo === 'equipos' ? (
                        <label className="inline-field">
                            <NumberInput aria-label="Número de equipos" min={2} max={MAX_EQUIPOS} value={numEquipos} onChange={setNumEquipos} />
                            <span>equipos</span>
                        </label>
                    ) : (
                        <label className="inline-field">
                            <NumberInput aria-label="Personas por equipo" min={2} max={20} value={porEquipo} onChange={setPorEquipo} />
                            <span>personas</span>
                        </label>
                    )}
                    <button className="btn primary" onClick={generateTeams}>
                        {teams.length > 0 ? <><RefreshCw size={16} aria-hidden /> Repartir otra vez</> : <><Users size={16} aria-hidden /> Formar equipos</>}
                    </button>
                </div>
                <p className="muted compartido-10" role="status">{resumen}</p>
            </div>

            {teams.length > 0 && (
                <>
                    <div className="row team-next">
                        <button className="btn good" onClick={jugarExamen}><ClipboardCheck size={16} aria-hidden /> Jugar el examen con estos equipos</button>
                        <button className="btn" onClick={copyToClipboard}><Copy size={16} aria-hidden /> Copiar</button>
                        <button className="btn danger" onClick={limpiar}>Borrar equipos</button>
                    </div>
                    <div className="grid teams-3">
                        {teams.map((team, i) => (
                            <motion.div
                                key={i}
                                className="card team-card"
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.06 }}
                            >
                                <input
                                    type="text"
                                    className="team-title"
                                    aria-label={`Nombre del equipo ${i + 1}`}
                                    title="Haz clic para cambiar el nombre"
                                    maxLength={30}
                                    value={team.nombre}
                                    onChange={(e) => renombrar(i, e.target.value)}
                                    onBlur={(e) => { if (!e.target.value.trim()) renombrar(i, `Equipo ${i + 1}`); }}
                                />
                                <ul className="teams-5">
                                    {team.integrantes.map((m, j) => <li key={`${m}-${j}`} className="teams-6">{m}</li>)}
                                </ul>
                            </motion.div>
                        ))}
                    </div>
                </>
            )}
        </div>
    );
};

export default Teams;
