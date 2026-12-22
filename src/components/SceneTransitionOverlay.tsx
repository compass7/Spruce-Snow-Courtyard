import { Mountain, Snowflake, Sparkles, Trees } from 'lucide-react';
import { useAppModeStore } from '../store/useAppModeStore';

/**
 * GPU-composited atmospheric alpine frost & starlight mist veil that masks the
 * midpoint world swap and glides seamlessly alongside the 3D camera choreography.
 */
export function SceneTransitionOverlay() {
  const transitionPhase = useAppModeStore((s) => s.transitionPhase);
  const targetScene = useAppModeStore((s) => s.targetScene);
  const needsFrostSweep = useAppModeStore((s) => s.needsFrostSweep);

  const isGoingToSki = targetScene === 'ski';
  const isRising = transitionPhase === 'out';
  const isDissolving = transitionPhase === 'in';
  const isActive = transitionPhase !== 'idle';

  return (
    <div
      aria-hidden={!isActive}
      className={`fixed inset-0 z-40 flex items-center justify-center transition-all will-change-[opacity,transform] ${
        isActive ? 'pointer-events-auto' : 'pointer-events-none'
      }`}
      style={{
        opacity: isRising ? 1 : 0,
        transform: isRising ? 'scale(1)' : isDissolving ? 'scale(1.04)' : 'scale(1.02)',
        transitionDuration: isRising ? '460ms' : '600ms',
        transitionTimingFunction: isRising
          ? 'cubic-bezier(0.32, 0.02, 0.25, 1)'
          : 'cubic-bezier(0.16, 1, 0.3, 1)',
      }}
    >
      {/* Layered Luminous Alpine Mist & Frosted Pine-Emerald / Ice-Blue Gradient */}
      <div
        className="absolute inset-0 backdrop-blur-xl"
        style={{
          background: isGoingToSki
            ? needsFrostSweep
              ? 'radial-gradient(circle at 50% 45%, rgba(224, 244, 255, 0.94) 0%, rgba(125, 185, 224, 0.92) 48%, rgba(12, 34, 52, 0.97) 100%)'
              : 'radial-gradient(circle at 50% 45%, rgba(226, 240, 250, 0.90) 0%, rgba(44, 88, 120, 0.92) 52%, rgba(7, 32, 25, 0.97) 100%)'
            : 'radial-gradient(circle at 50% 45%, rgba(28, 72, 64, 0.92) 0%, rgba(10, 32, 42, 0.95) 54%, rgba(7, 16, 29, 0.98) 100%)',
        }}
      />

      {/* Subtle Frost / Starlight Shimmer Rim */}
      <div
        className="absolute inset-0"
        style={{
          background: isGoingToSki
            ? 'radial-gradient(ellipse at 50% 35%, rgba(255, 255, 255, 0.32), transparent 64%)'
            : 'radial-gradient(ellipse at 50% 40%, rgba(235, 208, 132, 0.20), transparent 62%)',
        }}
      />

      {/* Minimalist Destination Crest */}
      <div
        className="relative z-10 flex flex-col items-center text-center px-6 transition-all duration-500"
        style={{
          transform: isRising ? 'translateY(0px)' : 'translateY(-10px)',
        }}
      >
        <div
          className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 border backdrop-blur-md shadow-lg ${
            isGoingToSki
              ? 'bg-[#072019]/55 border-[#ebd084]/45 text-[#f5e3b0]'
              : 'bg-[#072019]/65 border-[#ebd084]/40 text-[#ebd084]'
          }`}
        >
          {isGoingToSki ? (
            <>
              <Mountain className="w-3.5 h-3.5" />
              <span className="text-[11px] font-medium uppercase tracking-[0.28em]">
                ALPENSTERN · SWISS ALPS · 3,180 M
              </span>
              <Snowflake className="w-3.5 h-3.5" />
            </>
          ) : (
            <>
              <Trees className="w-3.5 h-3.5" />
              <span className="text-[11px] font-medium uppercase tracking-[0.28em]">
                NORDIC PINE · AURORA VALLEY
              </span>
              <Sparkles className="w-3.5 h-3.5" />
            </>
          )}
        </div>

        <div
          className={`mt-3 text-2xl sm:text-3xl font-semibold tracking-[0.18em] ${
            isGoingToSki
              ? 'text-[#072019] drop-shadow-[0_2px_16px_rgba(255,255,255,0.65)]'
              : 'text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.55)]'
          }`}
        >
          {isGoingToSki
            ? needsFrostSweep
              ? '寒霜降临 · 阿尔卑斯星松雪道'
              : '前往阿尔卑斯 · 星松雪道'
            : '返回云杉雪院'}
        </div>

        <div className="mt-4 h-[2px] w-28 overflow-hidden rounded-full bg-white/25">
          <div
            className={`h-full w-2/3 rounded-full animate-pulse ${
              isGoingToSki ? 'bg-[#072019]/75' : 'bg-[#ebd084]'
            }`}
          />
        </div>
      </div>
    </div>
  );
}
