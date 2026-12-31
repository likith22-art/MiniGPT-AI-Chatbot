import React from 'react';
import symbolSrc from '../assets/minigpt-symbol.png';

/**
 * Official MiniGPT Brand Logo — uses the real infinity + glowing cube symbol asset.
 */
export default function BrandLogo({
  size = 32,
  showWordmark = true,
  showTagline = false,
  className = '',
  wordmarkClassName = '',
}) {
  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <img
        src={symbolSrc}
        alt="MiniGPT Logo"
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className="object-contain shrink-0 drop-shadow-[0_2px_10px_rgba(34,211,238,0.22)]"
        draggable={false}
      />
      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span
            className={`font-extrabold tracking-tight text-[var(--text-primary)] ${
              wordmarkClassName || 'text-[1.15rem]'
            }`}
          >
            Mini<span className="text-[#14B8A6] dark:text-[#22D3EE]">GPT</span>
          </span>
          {showTagline && (
            <span className="mt-1 text-[10px] font-medium tracking-[0.14em] uppercase text-[var(--text-muted)]">
              Chat • Learn • Create
            </span>
          )}
        </div>
      )}
    </div>
  );
}
