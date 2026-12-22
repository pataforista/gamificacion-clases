// Descarga un texto como archivo. Usa Blob (no data:) porque un respaldo con
// imágenes puede pesar varios MB y los navegadores limitan el largo de la URL.
export const descargar = (nombre, contenido, tipo) => {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const descargarCSV = (nombre, csv) => descargar(nombre, csv, 'text/csv;charset=utf-8');
export const descargarJSON = (nombre, datos) => descargar(nombre, JSON.stringify(datos, null, 2), 'application/json');

// Fecha local (no UTC: de noche, UTC ya es "mañana") en formato AAAA-MM-DD.
export const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
