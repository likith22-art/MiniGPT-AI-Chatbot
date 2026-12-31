import React from 'react';
import symbolSrc from '../assets/minigpt-symbol.png';

export default function LoadingScreen({ statusText = 'Initializing your AI workspace...' }) {
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0B1220] text-[#F8FAFC] transition-opacity duration-300"
      role="status"
      aria-label="Loading MiniGPT"
    >
      {/* Subtle radial glow behind symbol */}
      <div className="relative flex items-center justify-center mb-6">
        <div
          className="absolute w-40 h-40 rounded-full blur-3xl opacity-30 animate-pulse-soft"
          style={{
            background: 'radial-gradient(circle, #22D3EE 0%, #14B8A6 45%, #8B5CF6 100%)',
          }}
        />
        <img
          src={symbolSrc}
          alt="MiniGPT"
          className="relative w-24 h-24 object-contain animate-pulse-soft drop-shadow-[0_6px_28px_rgba(34,211,238,0.35)]"
        />
      </div>

      <h1 className="text-3xl font-extrabold tracking-tight mb-1.5">
        Mini<span className="text-[#22D3EE]">GPT</span>
      </h1>
      <p className="text-xs font-medium tracking-[0.22em] uppercase text-[#94A3B8] mb-8">
        Chat • Learn • Create
      </p>

      <div className="w-48 h-1 rounded-full bg-white/10 overflow-hidden mb-3">
        <div className="h-full w-full loading-bar rounded-full" />
      </div>
      <p className="text-xs text-[#94A3B8]">{statusText}</p>
    </div>
  );
}
