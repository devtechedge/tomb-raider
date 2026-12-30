'use client';

import { modalBackdrop } from './shared';

export function PauseModal({
  onResume,
  onReloadCheckpoint,
  canReloadCheckpoint,
  onMap,
  onSettings,
  onRelics,
  onPhoto,
  onRestart,
  onTitle,
}: {
  onResume: () => void;
  onReloadCheckpoint: () => void;
  canReloadCheckpoint: boolean;
  onMap: () => void;
  onSettings: () => void;
  onRelics: () => void;
  onPhoto: () => void;
  onRestart: () => void;
  onTitle: () => void;
}) {
  return (
    <div className={modalBackdrop} role="dialog" aria-modal="true" aria-label="Game Paused">
      <div className="w-full max-w-sm bg-[#111519] border border-[#d6b272]/40 p-7 text-[#f2ece1]">
        <h2
          className="text-xl tracking-[0.22em] text-[#f4ede0] mb-6"
          style={{ fontFamily: 'var(--font-display), serif' }}
        >
          PAUSED
        </h2>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 text-xs font-semibold tracking-[0.2em] uppercase bg-[#d6b272] text-[#0d1014] hover:bg-[#e5c589] cursor-pointer"
          >
            Resume
          </button>
          <button
            type="button"
            disabled={!canReloadCheckpoint}
            onClick={onReloadCheckpoint}
            className={`w-full py-2.5 text-xs tracking-[0.18em] uppercase border ${
              canReloadCheckpoint
                ? 'border-[#52c7c2]/45 text-[#9debe6] hover:border-[#52c7c2] cursor-pointer'
                : 'border-[#f4ede0]/12 text-[#6e6559] cursor-not-allowed'
            }`}
          >
            Reload Last Checkpoint
          </button>
          <button
            type="button"
            onClick={onMap}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Zone Map &amp; Tracker (M)
          </button>
          <button
            type="button"
            onClick={onSettings}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Settings &amp; Difficulty
          </button>
          <button
            type="button"
            onClick={onRelics}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Chronicle Relics
          </button>
          <button
            type="button"
            onClick={onPhoto}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#d6b272]/35 text-[#f2ece1] hover:border-[#d6b272] cursor-pointer"
          >
            Photo Mode
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 text-xs tracking-[0.18em] uppercase border border-[#f4ede0]/20 text-[#d8ccb8] hover:border-[#d6b272] cursor-pointer"
          >
            Restart Expedition
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full py-2 text-xs tracking-[0.18em] uppercase text-[#a89c87] hover:text-[#f4ede0] cursor-pointer"
          >
            Return to Title
          </button>
        </div>
      </div>
    </div>
  );
}
