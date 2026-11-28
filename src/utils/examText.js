// Convierte texto plano en preguntas del examen (para no tener que escribir JSON).
//
// Formato:
//   ¿Pregunta?
//   a) Opción
//   *b) Opción correcta
//   Explicación: texto opcional
//
// Las preguntas se separan con una línea en blanco. La correcta lleva * al
// principio o al final. Las letras a) b) c) d) y 1. 2. 3. 4. son opcionales.
const EXPLICACION = /^explicaci[oó]n\s*:\s*(.*)$/i;
const OPCION = /^([a-dA-D]|[1-4])[.)]\s+(.+)$/;

export const parseExamText = (texto) => {
  const bloques = String(texto || '')
    .replace(/\r/g, '')
    .split(/\n\s*\n/)
    .map((b) => b.split('\n').map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length);

  const questions = [];
  const errors = [];
  if (bloques.length === 0) return { questions, errors: ['Escribe al menos una pregunta.'] };

  bloques.forEach((lineas, i) => {
    const n = i + 1;
    const pregunta = lineas[0].replace(/^\d+\s*[.)]\s*/, '').trim();
    const options = [];
    let correctIndex = -1;
    let marcas = 0;
    let explanation = '';

    lineas.slice(1).forEach((raw) => {
      const ex = EXPLICACION.exec(raw);
      if (ex) { explanation = ex[1].trim(); return; }
      const marcada = /^\*|\*$/.test(raw);
      const limpia = raw.replace(/^\*\s*/, '').replace(/\s*\*$/, '');
      const m = OPCION.exec(limpia);
      const etiqueta = (m ? m[2] : limpia.replace(/^[-•]\s*/, '')).trim();
      if (!etiqueta) return;
      if (marcada) {
        marcas++;
        if (correctIndex === -1) correctIndex = options.length;
      }
      options.push(etiqueta);
    });

    if (!pregunta) errors.push(`La pregunta ${n} está vacía.`);
    else if (options.length < 2) errors.push(`La pregunta ${n} necesita al menos 2 opciones.`);
    else if (options.length > 4) errors.push(`La pregunta ${n} tiene más de 4 opciones.`);
    else if (correctIndex === -1) errors.push(`La pregunta ${n} no tiene la respuesta correcta marcada con *.`);
    else if (marcas > 1) errors.push(`La pregunta ${n} tiene más de una respuesta marcada con *.`);

    questions.push({ text: pregunta, options, correctIndex, explanation });
  });

  return { questions, errors };
};
