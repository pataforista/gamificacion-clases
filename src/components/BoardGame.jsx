import { motion } from 'motion/react';
import React from 'react';

// Tablero de 100 casillas en serpentina. El tamaño de cada pieza sale de su
// propia clase (CSS con unidades cqw del tablero), así que el tablero se escala
// solo según su ancho real sin estilos calculados en el código.

// Pasteles que se rotan a lo largo del camino (clase .pastel-0 … .pastel-5).
const PASTEL_COUNT = 6;

// Pegatinas de cuaderno decoradas detrás del tablero (clase .sticker-0 … -5).
const STICKERS = [
  { e: '⭐' },
  { e: '🌸' },
  { e: '☁️' },
  { e: '💖' },
  { e: '✨' },
  { e: '🍬' },
];

// `surprises`: casillas (índice 0-99) con premio escondido; `opened`: { casilla: emoji }
// de las que ya se descubrieron.
const BoardGame = ({ teams = [], totalSteps = 100, scores = {}, avatars = {}, activeTeam = null, surprises = [], opened = {} }) => {
  const gridSize = 10;
  const tiles = Array.from({ length: totalSteps }, (_, i) => i);

  // Snake pattern calculation (Boustrophedon)
  const getPosition = (index) => {
    const row = Math.floor(index / gridSize);
    const col = index % gridSize;
    const isEvenRow = row % 2 === 0;
    const x = isEvenRow ? col : (gridSize - 1 - col);
    const y = gridSize - 1 - row;
    return { x, y };
  };

  const center = (index) => {
    const { x, y } = getPosition(index);
    return { cx: x * 10 + 5, cy: y * 10 + 5 };
  };

  // Build the winding dashed trail that threads every tile centre in order.
  const trail = tiles
    .map((t) => {
      const { cx, cy } = center(t);
      return `${cx},${cy}`;
    })
    .join(' ');

  return (
    <div className="board-root">
      {/* Scrapbook doodle stickers */}
      {STICKERS.map((s, i) => (
        <div key={`st-${i}`} aria-hidden className={`sticker sticker-${i}`}>
          {s.e}
        </div>
      ))}

      {/* Inner play area keeps a padded margin so the trail never clips */}
      <div className="board-area">
        {/* Winding trail behind the tiles */}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="board-trail">
          <polyline
            points={trail}
            fill="none"
            stroke="var(--line-soft)"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
          <polyline
            points={trail}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="0.5 5"
            opacity="0.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>

        {/* Grid Tiles */}
        {tiles.map((t) => {
          const { x, y } = getPosition(t);
          const isStart = t === 0;
          const isFinish = t === totalSteps - 1;
          const isMilestone = (t + 1) % 10 === 0 && !isFinish;
          const isSurprise = !isStart && !isFinish && surprises.includes(t);
          const surpriseOpen = isSurprise && opened[t];
          const pastel = Math.floor(t / 5) % PASTEL_COUNT;

          let extra = null;
          if (isStart) extra = '🏁';
          else if (isFinish) extra = '🏆';
          else if (isSurprise) extra = surpriseOpen || '❓';
          else if (isMilestone) extra = '⭐';

          const modifiers = [
            isStart && 'is-start',
            isFinish && 'is-finish',
            isMilestone && 'is-milestone',
            isSurprise && 'is-surprise',
            surpriseOpen && 'is-open',
            (isStart || isFinish || isMilestone) && 'is-marked',
          ].filter(Boolean).join(' ');

          return (
            <div key={t} className={`board-cell col-${x} row-${y}`}>
              <div className={`board-tile pastel-${pastel} ${modifiers}${isSurprise && !surpriseOpen ? ' surprise-tile' : ''}`}>
                {extra ? (
                  <span className={`tile-extra${isStart || isFinish ? ' is-big' : ''}`}>{extra}</span>
                ) : (
                  t + 1
                )}
                {isMilestone && <span className="tile-sub">{t + 1}</span>}
              </div>
            </div>
          );
        })}

        {/* Avatars as cute pin tokens */}
        {teams.map((team, idx) => {
          const score = scores[team] || 0;
          const clampedScore = Math.max(0, Math.min(totalSteps - 1, Math.floor(score)));
          const { x, y } = getPosition(clampedScore);
          const isActive = activeTeam === team;

          const posX = x * 10 + 5;
          const posY = y * 10 + 5;

          return (
            <motion.div
              key={team}
              layout
              initial={false}
              animate={{
                left: `${posX}%`,
                top: `${posY}%`,
                scale: isActive ? 1.25 : 1,
                zIndex: isActive ? 300 : 100 + idx,
              }}
              transition={{ type: 'spring', stiffness: 350, damping: 25 }}
              className="pin"
            >
              <motion.div
                animate={isActive ? { y: [0, -4, 0] } : {}}
                transition={{ repeat: Infinity, duration: 1.3, ease: 'easeInOut' }}
                className="pin-inner"
              >
                {isActive && <div className="pin-badge">TURNO</div>}
                <div className={`pin-token pin-accent-${idx % PASTEL_COUNT}${isActive ? ' is-active' : ''}`}>
                  {(avatars[team]?.startsWith('data:image') || avatars[team]?.includes('.png')) ? (
                    <img src={avatars[team]} alt={team} className="pin-img" />
                  ) : (
                    avatars[team] || '👤'
                  )}
                </div>
              </motion.div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
};

export default BoardGame;
