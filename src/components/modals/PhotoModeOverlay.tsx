'use client';

import { Camera } from 'lucide-react';
import type { HudSnapshot } from '../../game/types';

export function PhotoModeOverlay({
  filter,
  onSetFilter,
  onCaptureScreenshot,
  onExit,
}: {
  filter: HudSnapshot['photoFilter'];
  onSetFilter: (f: HudSnapshot['photoFilter']) => void;
  onCaptureScreenshot: () => void;
  onExit: () => void;
}) {
  return (
    <div className="fixed inset-x-0 bottom-6 z-20 flex justify-center pointer-events-none px-4">
      <div className="flex flex-wrap items-center justify-center gap-2.5 px-4 py-2.5 bg-[#0d1014]/88 border border-[#d6b272]/40 pointer-events-auto">
        <span className="text-[11px] tracking-[0.18em] uppercase text-[#d6b272] mr-1">Photo Mode</span>
        {(['natural', 'golden', 'monochrome', 'indigo'] as HudSnapshot['photoFilter'][]).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => onSetFilter(f)}
            className={`px-2.5 py-1 text-[10px] tracking-wider uppercase cursor-pointer ${
              filter === f ? 'bg-[#d6b272] text-[#0d1014] font-semibold' : 'text-[#d8ccb8] hover:text-[#f4ede0]'
            }`}
          >
            {f}
          </button>
        ))}
        <button
          type="button"
          onClick={onCaptureScreenshot}
          className="ml-1 flex items-center gap-1.5 px-3 py-1 text-[10px] font-semibold tracking-wider uppercase bg-[#52c7c2] text-[#0d1014] hover:bg-[#6bd8d3] cursor-pointer"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Capture</span>
        </button>
        <button
          type="button"
          onClick={onExit}
          className="px-3 py-1 text-[10px] tracking-wider uppercase border border-[#f4ede0]/30 text-[#f4ede0] cursor-pointer"
        >
          Exit (P)
        </button>
      </div>
    </div>
  );
}
