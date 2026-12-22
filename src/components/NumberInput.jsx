import React, { useState } from 'react';

// Campo numérico que deja escribir con naturalidad: mientras se teclea admite
// vacío, «-» o un número a medias, y solo avisa al padre con valores válidos.
// (Un input controlado que corrige en cada tecla no deja escribir «-2» ni «12».)
const NumberInput = ({ value, onChange, min = -Infinity, max = Infinity, ...rest }) => {
  const [borrador, setBorrador] = useState(null);

  const alEscribir = (e) => {
    const texto = e.target.value;
    const n = parseInt(texto, 10);
    if (Number.isNaN(n) || n < min) { setBorrador(texto); return; }
    setBorrador(null);
    onChange(Math.min(max, n));
  };

  const alSalir = () => {
    if (borrador === null) return;
    const n = parseInt(borrador, 10);
    if (!Number.isNaN(n)) onChange(Math.max(min, Math.min(max, n)));
    setBorrador(null);
  };

  return (
    <input
      type="number"
      min={Number.isFinite(min) ? min : undefined}
      max={Number.isFinite(max) ? max : undefined}
      value={borrador ?? value}
      onChange={alEscribir}
      onBlur={alSalir}
      {...rest}
    />
  );
};

export default NumberInput;
