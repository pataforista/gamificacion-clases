import React, { useState, lazy, Suspense, useEffect, useMemo, useRef } from 'react';
import { usePersistence } from './hooks/usePersistence';
import { AudioProvider, useAudio } from './components/AudioContext';
import LiveClass from './components/LiveClass';
import RedCode from './components/RedCode';
import Welcome, { WELCOME_KEY } from './components/Welcome';
import { esListaDemo } from './utils/participacion';
import {
  Activity, Trophy, Shuffle, Users, Dices, ClipboardCheck, ListChecks, Save,
  Disc3, Grid3x3, Zap, Hand, CircleHelp, Lightbulb, LayoutGrid, X, Volume2, VolumeX,
} from 'lucide-react';

// Only the landing tab (LiveClass) is eagerly imported. Every other tab is
// lazy-loaded so heavy libraries (mathjs via rpg-dice-roller, gsap) stay out of
// the initial bundle and load on demand when their tab is opened.
const RPGDash = lazy(() => import('./components/RPGDash'));
const Roster = lazy(() => import('./components/Roster'));
const Backup = lazy(() => import('./components/Backup'));
const Dice = lazy(() => import('./components/Dice'));
const Picker = lazy(() => import('./components/Picker'));
const Teams = lazy(() => import('./components/Teams'));
const TouchOrder = lazy(() => import('./components/TouchOrder'));
const GroupExam = lazy(() => import('./components/GroupExam'));
const Ruleta = lazy(() => import('./components/Ruleta'));
const Mecanicas = lazy(() => import('./components/Mecanicas'));
const Bingo = lazy(() => import('./components/Bingo'));
const Trivia = lazy(() => import('./components/Trivia'));
const Help = lazy(() => import('./components/Help'));
import './index.css';

// Cada tema es una combinación de papel + tintas de impresión.
const THEMES = [
  { id: 'theme-prado', label: 'Prado' },
  { id: 'theme-lila', label: 'Lila' },
  { id: 'theme-kraft', label: 'Kraft' },
  { id: 'theme-neza', label: 'Neza' },
  { id: 'theme-noche', label: 'Noche' },
  { id: 'theme-memphis', label: 'Kawaii' },
];
const DEFAULT_THEME = 'theme-prado';

// El menú sigue el orden de una clase: antes (preparar), durante (conducir y
// jugar) y después (dar seguimiento).
const NAV_GROUPS = [
  {
    label: 'Preparar',
    items: [
      { id: 'grupo', label: 'Mi grupo', Icon: ListChecks },
      { id: 'teams', label: 'Equipos', Icon: Users },
    ],
  },
  {
    label: 'En clase',
    items: [
      { id: 'live', label: 'Clase en vivo', Icon: Activity },
      { id: 'picker', label: 'Sorteo', Icon: Shuffle },
      { id: 'mecanicas', label: 'Mecánicas', Icon: Lightbulb },
    ],
  },
  {
    label: 'Juegos',
    items: [
      { id: 'exam', label: 'Examen grupal', Icon: ClipboardCheck },
      { id: 'trivia', label: 'Trivia', Icon: Zap },
      { id: 'ruleta', label: 'Ruleta', Icon: Disc3 },
      { id: 'bingo', label: 'Bingo', Icon: Grid3x3 },
      { id: 'dice', label: 'Dados', Icon: Dices },
      { id: 'touch', label: 'Orden por toque', Icon: Hand },
    ],
  },
  {
    label: 'Seguimiento',
    items: [
      { id: 'progreso', label: 'Progreso RPG', Icon: Trophy },
      { id: 'respaldo', label: 'Respaldo', Icon: Save },
    ],
  },
];
const HELP_TAB = { id: 'help', label: 'Ayuda', Icon: CircleHelp };
const ALL_TABS = [...NAV_GROUPS.flatMap(g => g.items), HELP_TAB];
const MODULE_IDS = ALL_TABS.map(t => t.id);
// En celular caben pocas pestañas abajo: las más usadas quedan fijas y el
// resto vive en la hoja «Más».
const MOBILE_PRIMARY = ['grupo', 'live', 'picker', 'exam'];
// Herramientas que toman los nombres de la lista del grupo.
const USAN_LISTA = ['live', 'picker', 'teams', 'mecanicas', 'trivia', 'ruleta'];
// Una frase por herramienta: qué hace, dicho para quien la abre por primera vez.
const TAB_HINTS = {
  grupo: 'Tu lista de alumnos: la usan todas las herramientas. Marca aquí quién no vino.',
  teams: 'Reparte tu lista en equipos al azar y juega el examen con ellos.',
  live: 'Lo esencial para dar la clase: semáforo, silencio, turno al azar y dados.',
  picker: 'Elige al azar quién participa. Nadie repite hasta que pasen todos.',
  mecanicas: 'Solo para ti: te sugiere una dinámica para la diapositiva que estás mostrando.',
  exam: 'Concurso por equipos con tablero. Pulsa «Probar con un ejemplo» para verlo en un minuto.',
  trivia: 'Preguntas rápidas con tiempo para un alumno elegido al azar.',
  ruleta: 'Gira frente al grupo para elegir tema, actividad o alumno.',
  bingo: 'Saca números sin repetir para un bingo en clase.',
  dice: 'Dados virtuales para puntos, retos o decisiones.',
  touch: 'En tableta o celular: cada quien pone un dedo y la app decide el orden.',
  progreso: 'Premia al grupo con XP, energía e insignias.',
  respaldo: 'Guarda todo en un archivo o pásalo a otra computadora.',
  help: 'Cómo usar cada herramienta, paso a paso.',
};
const MOBILE_SHORT = { grupo: 'Grupo', live: 'En vivo', exam: 'Examen', progreso: 'Progreso', touch: 'Toque' };

const tabDeURL = () => {
  const id = window.location.hash.slice(1);
  return MODULE_IDS.includes(id) ? id : 'live';
};

// Texto que se edita sobre el propio rótulo. Enter termina, vacío recupera el
// texto de ejemplo y lo pegado entra sin formato.
const EditableText = ({ value, placeholder, label, className, onSave }) => {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.textContent = value || placeholder; }, [value, placeholder]);
  return (
    <span
      ref={ref}
      className={`${className} editable-text`}
      role="textbox"
      aria-label={label}
      tabIndex={0}
      title={`${label}: haz clic para editar`}
      contentEditable
      suppressContentEditableWarning
      onKeyDown={(e) => {
        if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); }
        if (e.key === 'Escape') { e.currentTarget.textContent = value || placeholder; e.currentTarget.blur(); }
      }}
      onPaste={(e) => {
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain').replace(/\s+/g, ' '));
      }}
      onBlur={(e) => {
        const texto = e.currentTarget.textContent.trim();
        const limpio = texto === placeholder ? '' : texto;
        e.currentTarget.textContent = limpio || placeholder;
        if (limpio !== value) onSave(limpio);
      }}
    />
  );
};

const SoundToggle = () => {
  const { muted, toggleMute } = useAudio();
  const Icon = muted ? VolumeX : Volume2;
  return (
    <button type="button" className="tab sound-toggle" aria-pressed={!muted} aria-label="Sonido de la app" onClick={toggleMute}>
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span>{muted ? 'Sin sonido' : 'Sonido'}</span>
    </button>
  );
};

const App = () => {
  const { state, updateState } = usePersistence();
  const [activeTab, setActiveTab] = useState(tabDeURL);
  const [visited, setVisited] = useState(() => new Set([tabDeURL()]));
  const [moreOpen, setMoreOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => {
    try { return localStorage.getItem(WELCOME_KEY) !== '1'; } catch { return false; }
  });
  const closeWelcome = (goTo) => {
    setShowWelcome(false);
    try { localStorage.setItem(WELCOME_KEY, '1'); } catch { /* sin almacenamiento */ }
    if (goTo) openTab(goTo);
  };
  const mostrar = (id) => {
    setActiveTab(id);
    setMoreOpen(false);
    setVisited(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
    window.scrollTo(0, 0);
  };
  // La pestaña queda en la dirección: recargar no te saca de donde estabas y el
  // botón «Atrás» del navegador vuelve a la herramienta anterior.
  const openTab = (id) => {
    if (tabDeURL() !== id || !window.location.hash) window.history.pushState(null, '', `#${id}`);
    mostrar(id);
  };
  useEffect(() => {
    const onPop = () => mostrar(tabDeURL());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('app-theme');
    return THEMES.some(t => t.id === saved) ? saved : DEFAULT_THEME;
  });

  const updateTheme = (requested) => {
    // Un respaldo antiguo puede traer un tema que ya no existe.
    const newTheme = THEMES.some(t => t.id === requested) ? requested : DEFAULT_THEME;
    setTheme(newTheme);
    localStorage.setItem('app-theme', newTheme);
  };

  useEffect(() => {
    THEMES.forEach(t => document.body.classList.remove(t.id));
    document.body.classList.add(theme);
  }, [theme]);

  // Keyboard Shortcuts (skip when typing in inputs or editable header)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const t = e.target;
      if (!t) return;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
      // Con un diálogo delante, las teclas no deben mover lo que está detrás.
      if (!state.isRedCodeActive && document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
      // Ctrl+R (recargar), Ctrl+1 (cambiar de pestaña del navegador) y una
      // tecla mantenida no deben tocar el semáforo ni el código rojo.
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      // El Examen Grupal usa 1-9 para responder opciones: ahí las teclas
      // numéricas no deben cambiar el semáforo.
      const numericShortcutsEnabled = activeTab !== 'exam' && !state.isRedCodeActive;

      switch(e.key.toLowerCase()) {
        case '1': if (numericShortcutsEnabled) updateState({ traffic: 'green' }); break;
        case '2': if (numericShortcutsEnabled) updateState({ traffic: 'yellow' }); break;
        case '3': if (numericShortcutsEnabled) updateState({ traffic: 'red' }); break;
        case 'r':
          if (state.isRedCodeActive) {
            updateState({ isRedCodeActive: false, redCodeEndTime: null });
          } else {
            const endTime = Date.now() + (30 * 1000);
            updateState({ traffic: 'red', isRedCodeActive: true, redCodeEndTime: endTime });
          }
          break;
        default: break;
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.isRedCodeActive, updateState, activeTab]);

  // Otros módulos (aviso de Clase en vivo, Ayuda) pueden abrir una pestaña
  // o la bienvenida sin conocer el estado de App.
  useEffect(() => {
    const onOpen = (e) => { if (MODULE_IDS.includes(e.detail)) openTab(e.detail); };
    const onWelcome = () => setShowWelcome(true);
    window.addEventListener('abrir-pestana', onOpen);
    window.addEventListener('abrir-bienvenida', onWelcome);
    return () => {
      window.removeEventListener('abrir-pestana', onOpen);
      window.removeEventListener('abrir-bienvenida', onWelcome);
    };
    // openTab sólo usa setters de estado, estables entre renders.
  }, []);

  useEffect(() => {
    if (!moreOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMoreOpen(false); };
    window.addEventListener('keydown', onKey);
    // Con la hoja abierta, deslizar no debe mover la página de atrás.
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [moreOpen]);

  const activeLabel = ALL_TABS.find(t => t.id === activeTab)?.label || '';
  useEffect(() => { document.title = `${activeLabel} · Herramientas didácticas`; }, [activeLabel]);

  // Los alumnos que no vinieron hoy no salen en ninguna herramienta.
  const lista = state.pickerItems;
  const pickerItems = useMemo(() => lista.filter(n => !state.ausentes.includes(n)), [lista, state.ausentes]);
  const sinLista = lista.length === 0 || esListaDemo(lista);
  const numAusentes = lista.length - pickerItems.length;
  // El temporizador de silencio tapa la pantalla: los juegos con reloj se pausan.
  const libre = !state.isRedCodeActive;

  const renderModule = (id, isActive) => {
    switch (id) {
      case 'live': return <LiveClass pickerItems={pickerItems} />;
      case 'progreso': return <RPGDash />;
      case 'grupo': return <Roster />;
      case 'respaldo': return <Backup theme={theme} updateTheme={updateTheme} />;
      case 'dice': return <Dice />;
      case 'touch': return <TouchOrder isActive={isActive} />;
      case 'picker': return <Picker pickerItems={pickerItems} />;
      case 'teams': return <Teams pickerItems={pickerItems} />;
      case 'exam': return <GroupExam pickerItems={pickerItems} isActive={isActive && libre} />;
      case 'ruleta': return <Ruleta items={pickerItems} />;
      case 'mecanicas': return <Mecanicas pickerItems={pickerItems} />;
      case 'bingo': return <Bingo />;
      case 'trivia': return <Trivia pickerItems={pickerItems} isActive={isActive && libre} />;
      case 'help': return <Help />;
      default: return null;
    }
  };

  const renderTab = ({ id, label, Icon }) => (
    <button
      key={id}
      className={`tab ${activeTab === id ? 'active' : ''}`}
      aria-current={activeTab === id ? 'page' : undefined}
      title={TAB_HINTS[id]}
      onClick={() => openTab(id)}
    >
      <Icon size={18} strokeWidth={2} aria-hidden />
      <span>{label}</span>
    </button>
  );

  return (
    <AudioProvider>
      <div className={`app-container ${theme}`}>
        {/* Floating Traffic Bar */}
        <div className={`floating-traffic-bar active-${state.traffic}`} />

        <div className="app-shell">
        <aside className="sidebar">
          <div className="brand" aria-label="Herramientas didácticas">
            <svg className="pulse-mark" viewBox="0 0 44 22" aria-hidden>
              <path d="M1 12h10l3-6 4 13 5-17 3 10h3l2-3 2 3h10" />
            </svg>
            <span className="brand-name">Herramientas didácticas</span>
          </div>

          <nav aria-label="Herramientas">
            {NAV_GROUPS.map(group => (
              <div className="nav-group" key={group.label}>
                <div className="nav-group-label">{group.label}</div>
                {group.items.map(renderTab)}
              </div>
            ))}
          </nav>

          <div className="sidebar-foot">
            {renderTab(HELP_TAB)}
            <SoundToggle />
            <label className="theme-picker">
              <span>Tema</span>
              <select value={theme} onChange={(e) => updateTheme(e.target.value)} aria-label="Tema visual">
                {THEMES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </label>
          </div>
        </aside>

        {showWelcome && <Welcome onClose={closeWelcome} />}

        {/* Navegación de celular (oculta en escritorio por CSS). */}
        <nav className="mobile-nav" aria-label="Herramientas (celular)">
          {MOBILE_PRIMARY.map(id => {
            const { label, Icon } = ALL_TABS.find(t => t.id === id);
            return (
              <button
                key={id}
                type="button"
                className={`mnav-btn${activeTab === id ? ' active' : ''}`}
                aria-current={activeTab === id ? 'page' : undefined}
                onClick={() => openTab(id)}
              >
                <Icon size={20} strokeWidth={2} aria-hidden />
                <span>{MOBILE_SHORT[id] || label}</span>
              </button>
            );
          })}
          {(() => {
            // Si la herramienta abierta vive en «Más», el botón la nombra.
            const other = MOBILE_PRIMARY.includes(activeTab) ? null : ALL_TABS.find(t => t.id === activeTab);
            const Icon = moreOpen ? X : (other ? other.Icon : LayoutGrid);
            return (
              <button
                type="button"
                className={`mnav-btn${other && !moreOpen ? ' active' : ''}`}
                aria-expanded={moreOpen}
                aria-haspopup="dialog"
                onClick={() => setMoreOpen(o => !o)}
              >
                <Icon size={20} strokeWidth={2} aria-hidden />
                <span>{moreOpen ? 'Cerrar' : (other ? (MOBILE_SHORT[other.id] || other.label) : 'Más')}</span>
              </button>
            );
          })()}
        </nav>
        {moreOpen && (
          <div className="more-sheet" role="dialog" aria-modal="true" aria-label="Todas las herramientas">
            <button type="button" className="more-backdrop" aria-label="Cerrar" onClick={() => setMoreOpen(false)} />
            <div className="more-panel">
              {[...NAV_GROUPS, { label: 'Otros', items: [HELP_TAB] }].map(group => (
                <div key={group.label}>
                  <div className="more-group-label">{group.label}</div>
                  <div className="more-grid">
                    {group.items.map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        type="button"
                        className={`more-item${activeTab === id ? ' active' : ''}`}
                        aria-current={activeTab === id ? 'page' : undefined}
                        onClick={() => openTab(id)}
                      >
                        <Icon size={22} strokeWidth={2} aria-hidden />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="workspace">
        <header className="topbar">
          <div className="course-line">
            <EditableText
              className="course-title"
              label="Nombre de la materia"
              placeholder="Nombre de la materia"
              value={state.customTitle}
              onSave={(customTitle) => updateState({ customTitle })}
            />
            <EditableText
              className="subtitle"
              label="Subtítulo"
              placeholder="Gamificación para la clase de medicina"
              value={state.customSubtitle}
              onSave={(customSubtitle) => updateState({ customSubtitle })}
            />
            {!sinLista && (
              <button type="button" className="roster-chip" onClick={() => openTab('grupo')} title="Ver mi grupo">
                <Users size={15} aria-hidden />
                {pickerItems.length} presente{pickerItems.length === 1 ? '' : 's'}
                {numAusentes > 0 && ` · ${numAusentes} ausente${numAusentes === 1 ? '' : 's'}`}
              </button>
            )}
          </div>
          {/* El título grande nombra la herramienta abierta: así el proyector
              dice en qué estamos y no repite el nombre de la app. */}
          <h1 className="title">{activeLabel}</h1>
          {TAB_HINTS[activeTab] && <p className="module-hint">{TAB_HINTS[activeTab]}</p>}
        </header>

        <main>
          {sinLista && USAN_LISTA.includes(activeTab) && (
            <div className="first-step" role="note">
              <div>
                <strong>Primer paso: escribe la lista de tu grupo.</strong>
                <span>{lista.length === 0 ? ' Tu lista está vacía y esta herramienta la necesita.' : ' Ahora mismo se usan nombres de ejemplo.'}</span>
              </div>
              <button type="button" className="btn primary" onClick={() => openTab('grupo')}>Ir a Mi grupo</button>
            </div>
          )}
          <div className="content">
            {/* Los módulos ya abiertos se quedan montados (sólo se ocultan): así
                cambiar de pestaña a mitad de un examen, un bingo o un sorteo de
                equipos no borra el progreso. Cada uno se carga la primera vez
                que se visita. */}
            {MODULE_IDS.filter(id => visited.has(id)).map(id => (
              <section
                key={id}
                className="module-pane"
                hidden={id !== activeTab}
                aria-hidden={id !== activeTab}
              >
                <Suspense fallback={<div className="card pulse app-1" >Cargando…</div>}>
                  {renderModule(id, id === activeTab)}
                </Suspense>
              </section>
            ))}
          </div>
        </main>
        </div>
        </div>
        {/* Va al final: su efecto de música corre después de que el juego
            abierto apague la suya. */}
        <RedCode />
      </div>
    </AudioProvider>
  );
};

export default App;
