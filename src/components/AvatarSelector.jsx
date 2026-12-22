import React, { useState } from 'react';
import { SPRITE_CATEGORIES, ALL_SPRITES, isEmojiAvatar } from '../utils/sprites';
import { RNG } from '../utils/rng';

const AvatarSelector = ({ teams = [], onComplete, onBack }) => {
  const [selections, setSelections] = useState({});
  const [activeTeamIdx, setActiveTeamIdx] = useState(0);
  const [categoryId, setCategoryId] = useState(SPRITE_CATEGORIES[0].id);

  const handleSelect = (pokemonPath) => {
    const team = teams[activeTeamIdx];
    const newSelections = { ...selections, [team]: pokemonPath };
    setSelections(newSelections);

    if (activeTeamIdx < teams.length - 1) {
      setActiveTeamIdx(prev => prev + 1);
    }
  };

  // Atajo para no detener la clase: un personaje distinto para cada equipo.
  const randomAll = () => {
    const pool = RNG.shuffle(ALL_SPRITES.filter(s => !isEmojiAvatar(s)));
    const picks = {};
    teams.forEach((t, i) => { picks[t] = pool[i % pool.length]; });
    onComplete(picks);
  };

  const currentTeam = teams[activeTeamIdx];

  if (!currentTeam) {
    return (
      <div className="card avatarselector-1" >
        <h2>Sin equipos</h2>
        <p className="muted">Forma equipos en la pestaña Equipos o escribe tu lista en Mi grupo, y vuelve a empezar.</p>
        {onBack && <button className="btn" onClick={onBack}>Volver</button>}
      </div>
    );
  }

  const category = SPRITE_CATEGORIES.find(c => c.id === categoryId) || SPRITE_CATEGORIES[0];
  const currentPick = selections[currentTeam];

  return (
    <div className="card avatarselector-2" >
      <h2 className="avatarselector-3" >¡Elige tu personaje!</h2>
      <div className="divider"></div>
      
      <div className="avatarselector-4" >
        <div className="avatarselector-5" >
          Equipo: <span className="avatarselector-6" >{currentTeam}</span>
        </div>
        <div className="pill">Paso {activeTeamIdx + 1} de {teams.length}</div>
        <div className="avatarselector-7" >
          <button type="button" className="btn good" onClick={randomAll}>
            🎲 Personajes al azar y empezar
          </button>
        </div>
      </div>

      <div className="avatarselector-8" >
        {SPRITE_CATEGORIES.map(c => (
          <button
            key={c.id}
            className={`btn cat-btn${c.id === category.id ? ' primary' : ''}`}
            onClick={() => setCategoryId(c.id)}
          >
            {c.label} <span className="avatarselector-9" >({c.items.length})</span>
          </button>
        ))}
      </div>

      <div className="avatarselector-10" >
        {category.items.map((path) => {
          // Un avatar tomado por OTRO equipo no se puede repetir (siempre alcanzan:
          // hay muchos más avatares que equipos posibles).
          const isMine = currentPick === path;
          const isTaken = !isMine && teams.length <= ALL_SPRITES.length && Object.values(selections).includes(path);
          const isEmoji = isEmojiAvatar(path);
          return (
            <button
              key={path}
              className={`btn avatar-btn${isTaken ? ' is-taken' : ''}${isMine ? ' is-mine' : ''}${isEmoji ? ' is-emoji' : ''}`}
              disabled={isTaken}
              aria-pressed={isMine}
              onClick={() => handleSelect(path)}
            >
              {isEmoji ? path : <img src={path} alt={`Personaje ${path.split('/').pop().replace(/\.\w+$/, '')}`} loading="lazy" className="avatarselector-11"  />}
            </button>
          );
        })}
      </div>

      <div className="divider"></div>
      
      <div className="compartido-1" >
        <div className="avatarselector-12" >
          {onBack && <button className="btn" onClick={onBack}>Cancelar</button>}
          <button className="btn" onClick={() => setActiveTeamIdx(Math.max(0, activeTeamIdx - 1))} disabled={activeTeamIdx === 0}>Anterior</button>
          <button className="btn" onClick={() => setActiveTeamIdx(Math.min(teams.length - 1, activeTeamIdx + 1))} disabled={activeTeamIdx >= teams.length - 1 || !currentPick}>Siguiente</button>
        </div>
        <button 
            className="btn primary" 
            disabled={Object.keys(selections).length < teams.length}
            onClick={() => onComplete(selections)}
        >
          ¡Comenzar examen!
        </button>
      </div>

      {Object.keys(selections).length > 0 && (
          <div className="avatarselector-13" >
              {teams.map(t => {
                  const sel = selections[t];
                  if (!sel) return null;
                  const isEmoji = isEmojiAvatar(sel);
                  return (
                      <div key={t} className="pill avatarselector-14" >
                          <span className="compartido-2" >{t}:</span>
                          {isEmoji ? (
                              <span className="avatarselector-15" >{sel}</span>
                          ) : (
                              <img src={sel} width="20" height="20" className="avatarselector-16"  alt="Avatar" />
                          )}
                      </div>
                  );
              })}
          </div>
      )}
    </div>
  );
};

export default AvatarSelector;
