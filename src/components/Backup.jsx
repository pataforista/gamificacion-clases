import React from 'react';
import { Download, Upload } from 'lucide-react';
import { usePersistence } from '../hooks/usePersistence';
import { useNotifications } from './NotificationContext';
import { listExams, getExam, saveExam } from '../utils/examStore';
import { descargarJSON, hoy } from '../utils/descargar';
import { guardarGrupoActivo } from '../utils/grupos';

const Backup = ({ theme, updateTheme }) => {
    const { state, importState } = usePersistence();
    const { notify, confirm, alert } = useNotifications();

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
            if (!(await confirm('Exámenes no incluidos', 'El navegador no dejó leer tus exámenes guardados. ¿Exportar el respaldo sin ellos?', 'Exportar sin exámenes'))) return;
        }
        const backup = {
            app: 'medclass-pro',
            type: 'backup',
            version: 2,
            exportedAt: new Date().toISOString(),
            state: { ...state, gruposRPG: guardarGrupoActivo(state) },
            examenes,
            theme: theme || localStorage.getItem('app-theme'),
        };
        descargarJSON(`herramientas-didacticas-respaldo-${hoy()}.json`, backup);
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
            'Se reemplazarán la lista, el progreso, la participación, los títulos y el tema actuales por los del archivo. Tus exámenes guardados se conservan y se agregan los del respaldo.',
            'Restaurar'
        );
        if (!ok) return;

        importState(incoming);
        if (data && data.theme && updateTheme) updateTheme(data.theme);
        let examenes = 0;
        let fallidos = 0;
        if (Array.isArray(data.examenes)) {
            for (const ex of data.examenes) {
                if (!ex || typeof ex.id !== 'string' || typeof ex.name !== 'string' || !Array.isArray(ex.questions)) continue;
                try {
                    await saveExam({ id: ex.id, name: ex.name, questions: ex.questions });
                    examenes++;
                } catch { fallidos++; }
            }
            window.dispatchEvent(new Event('examenes-cambiaron'));
        }
        notify(examenes ? `Respaldo restaurado (${examenes} examen(es))` : 'Respaldo restaurado', 'achievement', '✅');
        if (fallidos > 0) await alert('Restauración incompleta', `No se pudieron guardar ${fallidos} examen(es) en este navegador. Lo demás se restauró.`);
    };

    return (
        <div className="grid">
            <div className="card card-main">
                <h2>Guardar una copia</h2>
                <p className="backup-text">
                    Descarga un archivo con tu lista, listas guardadas, participación, progreso, equipos,
                    preguntas de trivia y exámenes. Hazlo de vez en cuando: si se borran los datos del navegador, es la única copia.
                </p>
                <button className="btn primary" onClick={exportData}><Download size={16} aria-hidden /> Exportar respaldo</button>
            </div>
            <div className="card">
                <h2>Restaurar una copia</h2>
                <p className="backup-text">
                    Elige un archivo de respaldo para recuperar tus datos o pasarlos a esta computadora.
                    Antes de reemplazar algo se te pedirá confirmar.
                </p>
                <input type="file" accept=".json,application/json" onChange={importData} className="file-hidden" id="rpg-import-input" />
                <label htmlFor="rpg-import-input" className="btn compartido-15"><Upload size={16} aria-hidden /> Importar respaldo</label>
            </div>
            <p className="muted picker-9">
                Tus datos viven solo en este navegador: no hay cuenta ni servidor. En otra computadora, o en modo incógnito, no aparecen hasta que importas el archivo.
            </p>
        </div>
    );
};

export default Backup;
