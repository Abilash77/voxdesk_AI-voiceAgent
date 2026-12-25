import React from 'react';

interface VoiceOrbProps {
  state: 'idle' | 'connecting' | 'listening' | 'speaking' | 'muted' | 'error';
  level: number; // 0..1 RMS amplitude
  avatarUrl?: string;
  agentName: string;
}

export const VoiceOrb: React.FC<VoiceOrbProps> = ({ state, level, avatarUrl, agentName }) => {
  const dynamicScale =
    state === 'speaking'
      ? 1 + level * 0.22
      : state === 'listening'
        ? 1 + level * 0.14
        : 1;

  const ringColor =
    state === 'speaking'
      ? 'border-blue-500/60 dark:border-blue-400/70'
      : state === 'listening'
        ? 'border-emerald-500/50 dark:border-emerald-400/60'
        : state === 'connecting'
          ? 'border-amber-500/50'
          : state === 'error'
            ? 'border-red-500/50'
            : 'border-slate-300/60 dark:border-slate-700/70';

  const coreGradient =
    state === 'speaking'
      ? 'from-blue-600 via-indigo-500 to-cyan-500'
      : state === 'listening'
        ? 'from-emerald-600 via-teal-500 to-blue-600'
        : state === 'connecting'
          ? 'from-amber-500 via-blue-500 to-indigo-600'
          : state === 'muted'
            ? 'from-slate-500 via-slate-600 to-slate-700'
            : state === 'error'
              ? 'from-red-600 via-rose-600 to-slate-700'
              : 'from-slate-700 via-slate-800 to-blue-900 dark:from-blue-950 dark:via-slate-800 dark:to-slate-900';

  return (
    <div className="relative w-52 h-52 flex items-center justify-center select-none">
      {/* Outer reactive ring */}
      <div
        className={`absolute inset-2 rounded-full border transition-transform duration-100 ${ringColor} ${
          state === 'connecting' ? 'orb-spin-slow border-dashed' : ''
        }`}
        style={{
          transform: `scale(${1 + level * 0.28})`,
          opacity: state === 'idle' ? 0.45 : 0.85,
        }}
      />

      {/* Secondary echo halo */}
      <div
        className={`absolute inset-7 rounded-full border transition-transform duration-150 ${ringColor}`}
        style={{
          transform: `scale(${1 + level * 0.16})`,
          opacity: state === 'idle' ? 0.35 : 0.65,
        }}
      />

      {/* Ambient glow */}
      {(state === 'speaking' || state === 'listening') && (
        <div
          className={`absolute inset-10 rounded-full blur-2xl transition-opacity duration-200 ${
            state === 'speaking' ? 'bg-blue-500/35' : 'bg-emerald-500/25'
          }`}
          style={{ opacity: 0.4 + level * 0.55 }}
        />
      )}

      {/* Core Orb */}
      <div
        className={`relative w-32 h-32 rounded-full bg-gradient-to-br ${coreGradient} p-1 shadow-xl transition-transform duration-100 ${
          state === 'idle' ? 'orb-breathe' : ''
        }`}
        style={{ transform: `scale(${dynamicScale})` }}
      >
        <div className="w-full h-full rounded-full overflow-hidden bg-slate-900 flex items-center justify-center relative">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={agentName}
              referrerPolicy="no-referrer"
              className={`w-full h-full object-cover transition-opacity duration-200 ${
                state === 'muted' ? 'opacity-50 grayscale' : 'opacity-90'
              }`}
            />
          ) : (
            <span className="text-3xl font-semibold text-white tracking-tight">
              {agentName.slice(0, 2).toUpperCase()}
            </span>
          )}
          {/* Subtle scrim overlay */}
          <div
            className={`absolute inset-0 transition-opacity duration-200 ${
              state === 'speaking'
                ? 'bg-blue-600/20'
                : state === 'listening'
                  ? 'bg-emerald-600/15'
                  : 'bg-slate-950/20'
            }`}
          />
        </div>
      </div>
    </div>
  );
};
