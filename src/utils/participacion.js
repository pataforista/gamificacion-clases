// Registro de participación por alumno: cuántas veces salió en el sorteo y en
// la trivia, y cuántos aciertos y fallos tuvo en la trivia.
const VACIO = { salidas: 0, aciertos: 0, fallos: 0 };

export const sumarParticipacion = (part = {}, nombre, campo) => {
  const actual = { ...VACIO, ...(part[nombre] || {}) };
  return { ...part, [nombre]: { ...actual, [campo]: actual[campo] + 1 } };
};

// Lista que trae la app antes de que el docente escriba la suya. Sus nombres no
// son alumnos: no deben quedar en el registro de participación.
export const DEMO_LIST = ['Opción A', 'Opción B', 'Opción C', 'Opción D'];
export const esListaDemo = (items) =>
  Array.isArray(items) && items.length === DEMO_LIST.length && items.every((n, i) => n === DEMO_LIST[i]);

// Cambio de estado listo para `updateState`: anota uno o varios campos a la vez.
export const anotar = (nombre, ...campos) => (prev) => {
  if (!nombre || esListaDemo(prev.pickerItems)) return {};
  return { participacion: campos.reduce((p, c) => sumarParticipacion(p, nombre, c), prev.participacion || {}) };
};

const csvCell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

// CSV con BOM para que Excel lea bien los acentos.
export const csvDe = (filas) => '\uFEFF' + filas.map((f) => f.map(csvCell).join(',')).join('\n');

export const participacionCSV = (part = {}, nombres = []) => {
  const filas = [
    ['alumno', 'salidas', 'aciertos', 'fallos'],
    ...nombres.map((n) => {
      const p = { ...VACIO, ...(part[n] || {}) };
      return [n, p.salidas, p.aciertos, p.fallos];
    }),
  ];
  return csvDe(filas);
};
