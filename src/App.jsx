import React, { useState, lazy, Suspense, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { usePersistence } from './hooks/usePersistence';
import { AudioProvider } from './components/AudioContext';
import LiveClass from './components/LiveClass';
import Welcome, { WELCOME_KEY } from './components/Welcome';
import {
  Activity, Trophy, Timer, Shuffle, Users, Dices, ClipboardCheck,
  Disc3, Grid3x3, Zap, Hand, CircleHelp, Lightbulb, LayoutGrid, X,
} from 'lucide-react';

// Only the landing tab (LiveClass) is eagerly imported. Every other tab is
// lazy-loaded so heavy libraries (mathjs via rpg-dice-roller, gsap) stay out of
// the initial bundle and load on demand when their tab is opened.
const RPGDash = lazy(() => import('./components/RPGDash'));
const FlowControl = lazy(() => import('./components/FlowControl'));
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

// Dos grupos: lo que se usa para conducir la clase y las dinámicas de juego.
const NAV_GROUPS = [
  {
    label: 'En clase',
    items: [
      { id: 'live', label: 'Clase en vivo', Icon: Activity },
      { id: 'control', label: 'Control de flujo', Icon: Timer },
      { id: 'picker', label: 'Sorteo', Icon: Shuffle },
      { id: 'teams', label: 'Equipos', Icon: Users },
      { id: 'mecanicas', label: 'Mecánicas', Icon: Lightbulb },
      { id: 'progreso', label: 'Progreso RPG', Icon: Trophy },
    ],
  },
  {
    label: 'Juegos',
    items: [
      { id: 'exam', label: 'Examen grupal', Icon: ClipboardCheck },
      { id: 'trivia', label: 'Trivia', Icon: Zap },
      { id: 'ruleta', label: 'Ruleta', Icon: Disc3 },
      { id: 'bingo', label: 'Bingo', Icon: Grid3x3 },
      { id: 'dice', label: 'Dado', Icon: Dices },
      { id: 'touch', label: 'Orden por toque', Icon: Hand },
    ],
  },
];
const HELP_TAB = { id: 'help', label: 'Ayuda', Icon: CircleHelp };
const ALL_TABS = [...NAV_GROUPS.flatMap(g => g.items), HELP_TAB];
const MODULE_IDS = ALL_TABS.map(t => t.id);
// En celular caben pocas pestañas abajo: las tres más usadas quedan fijas y
// el resto vive en la hoja «Más».
const MOBILE_PRIMARY = ['live', 'picker', 'exam'];
// Una frase por herramienta: qué hace, dicho para quien la abre por primera vez.
const TAB_HINTS = {
  live: 'Lo esencial para dar la clase: semáforo, turno al azar, dados y código rojo.',
  control: 'Pide silencio con un temporizador grande y elige al líder del día.',
  picker: 'Escribe aquí tu lista, un nombre por línea. Las demás herramientas la usan.',
  teams: 'Reparte tu lista en equipos al azar con un clic.',
  mecanicas: 'Solo para ti: te sugiere una dinámica para la diapositiva que estás mostrando.',
  progreso: 'Premia al grupo con XP, energía e insignias. Aquí también respaldas tus datos.',
  exam: 'Concurso por equipos con tablero. Pulsa «Probar con un ejemplo» para verlo en un minuto.',
  trivia: 'Preguntas rápidas con tiempo para un alumno elegido al azar.',
  ruleta: 'Gira frente al grupo para elegir tema, actividad o alumno.',
  bingo: 'Saca números sin repetir para un bingo en clase.',
  dice: 'Dados virtuales para puntos, retos o decisiones.',
  touch: 'En tableta o celular: cada quien pone un dedo y la app decide el orden.',
  help: 'Cómo usar cada herramienta, paso a paso.',
};
const MOBILE_SHORT = { live: 'En vivo', exam: 'Examen', control: 'Flujo', progreso: 'Progreso', touch: 'Toque' };

const App = () => {
  const { state, updateState } = usePersistence();
  const [activeTab, setActiveTab] = useState('live');
  const [visited, setVisited] = useState(() => new Set(['live']));
  const [moreOpen, setMoreOpen] = useState(false);
  const [showWelcome, setShowWelcome] = useState(() => {
    try { return localStorage.getItem(WELCOME_KEY) !== '1'; } catch { return false; }
  });
  const closeWelcome = (goTo) => {
    setShowWelcome(false);
    try { localStorage.setItem(WELCOME_KEY, '1'); } catch { /* sin almacenamiento */ }
    if (goTo) openTab(goTo);
  };
  const openTab = (id) => {
    setActiveTab(id);
    setMoreOpen(false);
    setVisited(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
  };
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('app-theme');
    return THEMES.some(t => t.id === saved) ? saved : DEFAULT_THEME;
  });
  const [globalTimer, setGlobalTimer] = useState(0);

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

  // Global Timer Sync for Overlay — single source of truth for red-code countdown
  useEffect(() => {
    if (!state.isRedCodeActive || !state.redCodeEndTime) {
      if (globalTimer !== 0) setGlobalTimer(0);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.ceil((state.redCodeEndTime - Date.now()) / 1000));
      setGlobalTimer(diff);
      if (diff === 0) {
        updateState({ isRedCodeActive: false, redCodeEndTime: null });
        if (navigator.vibrate) navigator.vibrate([400, 200, 400]);
      }
    };
    tick();
    const interval = setInterval(tick, 250);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.isRedCodeActive, state.redCodeEndTime]);

  // Keyboard Shortcuts (skip when typing in inputs or editable header)
  useEffect(() => {
    const handleKeyDown = (e) => {
      const t = e.target;
      if (!t) return;
      if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable) return;
      // Ctrl+R (recargar), Ctrl+1 (cambiar de pestaña del navegador) y una
      // tecla mantenida no deben tocar el semáforo ni el código rojo.
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

      // El Examen Grupal usa 1-9 para responder opciones: ahí las teclas
      // numéricas no deben cambiar el semáforo.
      const numericShortcutsEnabled = activeTab !== 'exam';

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
    return () => window.removeEventListener('keydown', onKey);
  }, [moreOpen]);

  const activeLabel = ALL_TABS.find(t => t.id === activeTab)?.label || '';

  const baseItems = state.pickerItems && state.pickerItems.length > 0
    ? state.pickerItems
    : ['Estudiante A', 'Estudiante B', 'Residente', 'Interno', 'Jefe'];
  // Los alumnos que no vinieron hoy no salen en ninguna herramienta.
  const ausentes = state.ausentes || [];
  const pickerItems = baseItems.filter(n => !ausentes.includes(n));

  const setPickerItems = (items) => updateState({ pickerItems: items });

  const renderModule = (id, isActive) => {
    switch (id) {
      case 'live': return <LiveClass pickerItems={pickerItems} />;
      case 'progreso': return <RPGDash theme={theme} updateTheme={updateTheme} />;
      case 'control': return <FlowControl pickerItems={pickerItems} />;
      case 'dice': return <Dice />;
      case 'touch': return <TouchOrder isActive={isActive} />;
      case 'picker': return <Picker items={state.pickerItems || []} onItemsChange={setPickerItems} />;
      case 'teams': return <Teams pickerItems={pickerItems} />;
      case 'exam': return <GroupExam pickerItems={pickerItems} isActive={isActive} />;
      case 'ruleta': return <Ruleta items={pickerItems} />;
      case 'mecanicas': return <Mecanicas pickerItems={pickerItems} />;
      case 'bingo': return <Bingo />;
      case 'trivia': return <Trivia pickerItems={pickerItems} isActive={isActive} />;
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
      onClick={(e) => {
        openTab(id);
        // En móvil la navegación se desliza: deja la pestaña elegida a la vista.
        e.currentTarget.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
      }}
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

        {/* Global Red Code Overlay */}
        <AnimatePresence>
          {state.isRedCodeActive && (
            <motion.div 
              initial={{ opacity: 0 }} 
              animate={{ opacity: 1 }} 
              exit={{ opacity: 0 }}
              className="red-code-overlay active"
            >
              <div className="red-code-label">ATENCIÓN PLENA</div>
              <div className="giant-timer">{globalTimer}</div>
              <button className="btn primary" onClick={() => updateState({ isRedCodeActive: false, redCodeEndTime: null })}>
                Cerrar Temporizador
              </button>
            </motion.div>
          )}
        </AnimatePresence>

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
            <span
              className="course-title editable-text"
              title="Haz clic para editar el nombre de la materia"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => updateState({ customTitle: e.target.innerText.trim() })}
            >
              {state.customTitle || "Nombre de la materia"}
            </span>
            <span
              className="subtitle editable-text"
              title="Haz clic para editar el subtítulo"
              contentEditable
              suppressContentEditableWarning
              onBlur={(e) => updateState({ customSubtitle: e.target.innerText.trim() })}
            >
              {state.customSubtitle || "Gamificación para la clase de medicina"}
            </span>
          </div>
          {/* El título grande nombra la herramienta abierta: así el proyector
              dice en qué estamos y no repite el nombre de la app. */}
          <h1 className="title">{activeLabel}</h1>
          {TAB_HINTS[activeTab] && <p className="module-hint">{TAB_HINTS[activeTab]}</p>}
        </header>

        <main>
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
                <Suspense fallback={<div className="card pulse" style={{ textAlign: 'center', padding: '2rem' }}>Cargando…</div>}>
                  {renderModule(id, id === activeTab)}
                </Suspense>
              </section>
            ))}
          </div>
        </main>
        </div>
        </div>
      </div>
    </AudioProvider>
  );
};

export default App;
