import React, { useEffect, useRef, useState } from 'react';
import { ChevronsRight, LayoutGrid, X } from 'lucide-react';

const KEY = 'menu-comprimido';
const leerFijado = () => { try { return localStorage.getItem(KEY) === '1'; } catch { return false; } };

// Pastilla flotante de celular. Se comprime en un botón redondo al bajar por la
// página y vuelve al subir; si se comprime a mano, se queda así hasta tocarla.
const MobileNav = ({ tabs, primary, short, activeTab, onOpen, moreOpen, onToggleMore }) => {
  const [fijado, setFijado] = useState(leerFijado);
  const [compacta, setCompacta] = useState(fijado);
  const navRef = useRef(null);
  const enfocar = useRef(false);

  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      // El rebote de iOS en los extremos no cuenta como desplazamiento.
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = Math.max(0, Math.min(window.scrollY, max));
      if (Math.abs(y - last) < 12) return;
      setCompacta(y > last || fijado);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [fijado]);

  // Al comprimir o abrir a mano, el foco sigue en el menú.
  useEffect(() => {
    if (!enfocar.current) return;
    enfocar.current = false;
    navRef.current?.querySelector('.active, .mnav-open')?.focus({ preventScroll: true });
  }, [compacta]);

  const comprimir = (valor) => {
    enfocar.current = true;
    setFijado(valor);
    setCompacta(valor);
    try { localStorage.setItem(KEY, valor ? '1' : '0'); } catch { /* sin almacenamiento */ }
  };

  const actual = tabs.find(t => t.id === activeTab);
  const nombre = (t) => short[t.id] || t.label;

  if (compacta && !moreOpen) {
    const { Icon } = actual;
    return (
      <nav ref={navRef} className="mobile-nav is-compact" aria-label="Herramientas (celular)">
        <button
          type="button"
          className="mnav-open"
          aria-expanded={false}
          aria-label={`Abrir menú (${actual.label})`}
          onClick={() => comprimir(false)}
        >
          <Icon size={22} strokeWidth={2} aria-hidden />
        </button>
      </nav>
    );
  }

  // Si la herramienta abierta vive en «Más», el botón la nombra.
  const other = primary.includes(activeTab) ? null : actual;
  const MoreIcon = moreOpen ? X : (other ? other.Icon : LayoutGrid);
  return (
    <nav ref={navRef} className="mobile-nav" aria-label="Herramientas (celular)">
      {primary.map(id => {
        const tab = tabs.find(t => t.id === id);
        return (
          <button
            key={id}
            type="button"
            className={`mnav-btn${activeTab === id ? ' active' : ''}`}
            aria-current={activeTab === id ? 'page' : undefined}
            onClick={() => onOpen(id)}
          >
            <tab.Icon size={20} strokeWidth={2} aria-hidden />
            <span>{nombre(tab)}</span>
          </button>
        );
      })}
      <button
        type="button"
        className={`mnav-btn${other && !moreOpen ? ' active' : ''}`}
        aria-expanded={moreOpen}
        aria-haspopup="dialog"
        onClick={onToggleMore}
      >
        <MoreIcon size={20} strokeWidth={2} aria-hidden />
        <span>{moreOpen ? 'Cerrar' : (other ? nombre(other) : 'Más')}</span>
      </button>
      {!moreOpen && (
        <button type="button" className="mnav-min" aria-label="Comprimir menú" onClick={() => comprimir(true)}>
          <ChevronsRight size={18} strokeWidth={2} aria-hidden />
        </button>
      )}
    </nav>
  );
};

export default MobileNav;
