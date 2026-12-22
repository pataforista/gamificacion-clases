// Foto del progreso del grupo activo, para guardarla en gruposRPG antes de cambiar.
export const guardarGrupoActivo = (s) => ({
    ...(s.gruposRPG || {}),
    [s.grupoActivo || 'General']: { xp: s.xp, health: s.health, badges: s.badges },
});
