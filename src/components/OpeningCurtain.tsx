import { useEffect, useRef, useState } from 'react';

interface OpeningCurtainProps {
  /** Reported real warmup progress from 0 to 100 */
  warmupProgress: number;
  /** True once WebGL shaders for both worlds have finished pre-compiling */
  warmedUp: boolean;
  /** Called once the fade-out transition has completed and the curtain can unmount */
  onExited: () => void;
}

interface SnowflakeSpec {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  drift: string;
}

const SNOWFLAKES: SnowflakeSpec[] = [
  { id: 0, left: '6%', size: 3, duration: '8.5s', delay: '-1.2s', opacity: 0.45, drift: '14px' },
  { id: 1, left: '13%', size: 5, duration: '11s', delay: '-4.5s', opacity: 0.65, drift: '-18px' },
  { id: 2, left: '21%', size: 2.5, duration: '7.8s', delay: '-2.1s', opacity: 0.38, drift: '12px' },
  { id: 3, left: '28%', size: 4, duration: '9.6s', delay: '-6.0s', opacity: 0.55, drift: '-14px' },
  { id: 4, left: '36%', size: 3, duration: '10.4s', delay: '-0.8s', opacity: 0.48, drift: '16px' },
  { id: 5, left: '44%', size: 5.5, duration: '12.2s', delay: '-5.2s', opacity: 0.62, drift: '-20px' },
  { id: 6, left: '52%', size: 2.5, duration: '8.2s', delay: '-3.4s', opacity: 0.4, drift: '10px' },
  { id: 7, left: '60%', size: 4.5, duration: '10.8s', delay: '-7.1s', opacity: 0.58, drift: '-16px' },
  { id: 8, left: '68%', size: 3, duration: '9.1s', delay: '-1.9s', opacity: 0.44, drift: '15px' },
  { id: 9, left: '75%', size: 5, duration: '11.5s', delay: '-4.0s', opacity: 0.68, drift: '-18px' },
  { id: 10, left: '83%', size: 3.5, duration: '8.9s', delay: '-6.3s', opacity: 0.5, drift: '14px' },
  { id: 11, left: '91%', size: 4, duration: '10.1s', delay: '-2.8s', opacity: 0.54, drift: '-12px' },
  { id: 12, left: '17%', size: 2, duration: '7.4s', delay: '-5.5s', opacity: 0.35, drift: '10px' },
  { id: 13, left: '48%', size: 3.5, duration: '9.4s', delay: '-0.4s', opacity: 0.5, drift: '-12px' },
  { id: 14, left: '79%', size: 2.5, duration: '8.0s', delay: '-3.9s', opacity: 0.42, drift: '12px' },
  { id: 15, left: '95%', size: 3, duration: '9.8s', delay: '-1.5s', opacity: 0.46, drift: '-15px' },
];

const STARS = [
  { cx: 12, cy: 14, r: 1.1, delay: '0s', dur: '3.2s' },
  { cx: 24, cy: 9, r: 1.4, delay: '0.7s', dur: '4.1s' },
  { cx: 35, cy: 19, r: 0.9, delay: '1.3s', dur: '3.6s' },
  { cx: 47, cy: 8, r: 1.2, delay: '0.4s', dur: '3.8s' },
  { cx: 61, cy: 13, r: 1.5, delay: '1.1s', dur: '4.4s' },
  { cx: 74, cy: 10, r: 1.0, delay: '0.2s', dur: '3.4s' },
  { cx: 86, cy: 17, r: 1.3, delay: '1.6s', dur: '3.9s' },
  { cx: 18, cy: 28, r: 0.9, delay: '0.9s', dur: '3.5s' },
  { cx: 82, cy: 29, r: 1.0, delay: '1.8s', dur: '4.0s' },
  { cx: 68, cy: 24, r: 0.85, delay: '0.5s', dur: '3.3s' },
  { cx: 31, cy: 31, r: 0.85, delay: '1.4s', dur: '3.7s' },
  { cx: 92, cy: 11, r: 1.1, delay: '0.8s', dur: '4.2s' },
];

function getStatusText(percent: number): string {
  if (percent >= 100) return '欢迎进入云杉雪院';
  if (percent >= 72) return '正在渲染极光与星夜…';
  if (percent >= 36) return '正在点亮云杉圣诞灯饰…';
  return '正在铺设冬日雪景…';
}

export function OpeningCurtain({
  warmupProgress,
  warmedUp,
  onExited,
}: OpeningCurtainProps) {
  const [displayProgress, setDisplayProgress] = useState(0);
  const [fadingOut, setFadingOut] = useState(false);

  const progressRef = useRef(0);
  const warmupProgressRef = useRef(warmupProgress);
  const warmedUpRef = useRef(warmedUp);
  const mountTimeRef = useRef(performance.now());
  const completeTriggeredRef = useRef(false);

  warmupProgressRef.current = warmupProgress;
  warmedUpRef.current = warmedUp;

  useEffect(() => {
    let rafId = 0;
    let holdTimer = 0;
    let exitTimer = 0;
    let lastTime = performance.now();

    const MIN_DURATION_MS = 1150;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const elapsed = now - mountTimeRef.current;
      const isWarmed = warmedUpRef.current;
      const reported = warmupProgressRef.current;

      // Smooth target curve: never stalls while WebGL compiles, finishes smoothly to 100%
      let target: number;
      if (isWarmed && elapsed >= MIN_DURATION_MS * 0.72) {
        target = 100;
      } else {
        const timePaced = Math.min(92, (elapsed / MIN_DURATION_MS) * 86);
        const realPaced = Math.min(94, reported * 0.94);
        target = Math.max(timePaced, realPaced);
        if (isWarmed) {
          target = Math.min(98, Math.max(target, (elapsed / MIN_DURATION_MS) * 98));
        }
      }

      const speed = target >= 100 ? 6.5 : 4.2;
      const next = progressRef.current + (target - progressRef.current) * Math.min(1, dt * speed);
      progressRef.current = target >= 100 && next > 99.4 ? 100 : next;

      const rounded = Math.min(100, Math.round(progressRef.current));
      setDisplayProgress((prev) => (prev === rounded ? prev : rounded));

      if (progressRef.current >= 100 && isWarmed) {
        if (!completeTriggeredRef.current) {
          completeTriggeredRef.current = true;
          holdTimer = window.setTimeout(() => {
            setFadingOut(true);
            exitTimer = window.setTimeout(() => {
              onExited();
            }, 580);
          }, 260);
        }
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(holdTimer);
      window.clearTimeout(exitTimer);
    };
  }, [onExited]);

  const statusText = getStatusText(displayProgress);

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden select-none text-white transition-all duration-500 ease-out ${
        fadingOut ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        background:
          'radial-gradient(ellipse 72% 58% at 50% 44%, #132d66 0%, #0a1d47 54%, #061230 100%)',
      }}
    >
      {/* Twinkling Starfield */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {STARS.map((star, idx) => (
          <circle
            key={idx}
            cx={star.cx}
            cy={star.cy}
            r={star.r * 0.22}
            fill="#fff8dc"
            className="curtain-star"
            style={{
              animationDelay: star.delay,
              animationDuration: star.dur,
            }}
          />
        ))}
      </svg>

      {/* Soft Aurora / Starlight Halo behind the Spruce */}
      <div
        className="pointer-events-none absolute h-[340px] w-[340px] sm:h-[420px] sm:w-[420px] rounded-full blur-3xl curtain-halo"
        style={{
          background:
            'radial-gradient(circle, rgba(235, 208, 132, 0.20) 0%, rgba(92, 173, 255, 0.12) 45%, transparent 72%)',
        }}
      />

      {/* Falling Snowflakes */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        {SNOWFLAKES.map((flake) => (
          <span
            key={flake.id}
            className="curtain-snowflake absolute top-[-12px] rounded-full bg-white"
            style={
              {
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                opacity: flake.opacity,
                animationDuration: flake.duration,
                animationDelay: flake.delay,
                boxShadow: '0 0 6px rgba(224, 242, 255, 0.75)',
                '--snow-drift': flake.drift,
              } as React.CSSProperties
            }
          />
        ))}
      </div>

      {/* Distant Spruce Forest & Snowy Horizon Silhouette */}
      <svg
        className="pointer-events-none absolute bottom-0 left-0 right-0 w-full h-24 sm:h-32 opacity-75"
        viewBox="0 0 1440 180"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="horizonSnow" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#163366" stopOpacity="0.6" />
            <stop offset="100%" stopColor="#050e24" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        {/* Distant tree silhouettes on left & right */}
        <g fill="#071535" opacity="0.85">
          <polygon points="70,132 92,72 114,132" />
          <polygon points="110,136 138,54 166,136" />
          <polygon points="162,140 184,84 206,140" />
          <polygon points="230,145 248,96 266,145" />
          <polygon points="1165,144 1185,92 1205,144" />
          <polygon points="1220,140 1246,74 1272,140" />
          <polygon points="1276,136 1308,52 1340,136" />
          <polygon points="1338,134 1362,78 1386,134" />
        </g>
        {/* Soft snow-draped rolling hills */}
        <path
          d="M0,142 Q260,104 540,136 T1080,128 Q1280,116 1440,138 L1440,180 L0,180 Z"
          fill="url(#horizonSnow)"
        />
        <path
          d="M0,156 Q360,132 720,152 T1440,148 L1440,180 L0,180 Z"
          fill="#06122c"
        />
      </svg>

      {/* Center Content Card (Spruce Emblem + Title + Progress Bar) */}
      <div className="relative z-10 flex flex-col items-center px-6 text-center">
        {/* Animated Christmas Spruce Emblem */}
        <div className="relative mb-3 sm:mb-4 flex items-center justify-center">
          <svg
            className="h-36 w-36 sm:h-44 sm:w-44 drop-shadow-[0_12px_28px_rgba(0,0,0,0.45)]"
            viewBox="0 0 180 190"
            fill="none"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="starGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fff7d1" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#ebd084" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#ebd084" stopOpacity="0" />
              </radialGradient>
              <linearGradient id="spruceTop" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#2c7c66" />
                <stop offset="100%" stopColor="#14493d" />
              </linearGradient>
              <linearGradient id="spruceMid" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#236b58" />
                <stop offset="100%" stopColor="#103d34" />
              </linearGradient>
              <linearGradient id="spruceBot" x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#1d5b4c" />
                <stop offset="100%" stopColor="#0c312b" />
              </linearGradient>
              <linearGradient id="snowCap" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#f4f9ff" />
                <stop offset="100%" stopColor="#b7d7f7" />
              </linearGradient>
              <linearGradient id="trunkGrad" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#5d3b27" />
                <stop offset="50%" stopColor="#7a4f34" />
                <stop offset="100%" stopColor="#462b1c" />
              </linearGradient>
            </defs>

            {/* Subtle Flanking Mini Spruces */}
            <g opacity="0.52">
              <polygon points="35,156 49,116 63,156" fill="#133d42" />
              <polygon points="41,134 49,116 57,134" fill="#cfe6ff" opacity="0.7" />
              <polygon points="117,156 131,112 145,156" fill="#133d42" />
              <polygon points="123,131 131,112 139,131" fill="#cfe6ff" opacity="0.7" />
            </g>

            {/* Snow Mound Base */}
            <ellipse cx="90" cy="161" rx="64" ry="12" fill="#0d2654" opacity="0.8" />
            <ellipse cx="90" cy="159" rx="54" ry="8.5" fill="url(#snowCap)" opacity="0.92" />

            {/* Tree Group with Gentle Sway */}
            <g className="curtain-spruce-sway" style={{ transformOrigin: '90px 158px' }}>
              {/* Trunk */}
              <rect x="83" y="138" width="14" height="21" rx="2.5" fill="url(#trunkGrad)" />

              {/* Bottom Tier */}
              <path
                d="M90 86 L36 144 Q90 153 144 144 Z"
                fill="url(#spruceBot)"
              />
              {/* Bottom Snow Frosting */}
              <path
                d="M44 137 Q54 142 63 137 Q74 143 84 139 Q96 144 108 139 Q120 143 135 137 L141 143 Q90 151 39 143 Z"
                fill="url(#snowCap)"
                opacity="0.88"
              />

              {/* Middle Tier */}
              <path
                d="M90 58 L46 112 Q90 120 134 112 Z"
                fill="url(#spruceMid)"
              />
              {/* Middle Snow Frosting */}
              <path
                d="M53 105 Q64 110 74 106 Q86 111 98 106 Q110 110 126 105 L131 111 Q90 118 49 111 Z"
                fill="url(#snowCap)"
                opacity="0.9"
              />

              {/* Top Tier */}
              <path
                d="M90 32 L58 80 Q90 87 122 80 Z"
                fill="url(#spruceTop)"
              />
              {/* Top Snow Cap */}
              <path
                d="M90 32 L76 53 Q83 56 90 52 Q97 56 104 53 Z"
                fill="url(#snowCap)"
                opacity="0.95"
              />
              <path
                d="M63 75 Q74 80 86 76 Q98 80 117 75 L120 79 Q90 86 60 79 Z"
                fill="url(#snowCap)"
                opacity="0.86"
              />

              {/* Warm Golden Fairy Light Garlands */}
              <path
                d="M66 74 Q90 85 113 72"
                stroke="#ebd084"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeDasharray="2 3.5"
                opacity="0.8"
              />
              <path
                d="M55 104 Q90 118 124 102"
                stroke="#ebd084"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeDasharray="2 4"
                opacity="0.8"
              />
              <path
                d="M45 134 Q90 149 135 132"
                stroke="#ebd084"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeDasharray="2 4.5"
                opacity="0.82"
              />

              {/* Twinkling Christmas Ornaments & Warm Lights */}
              <circle cx="82" cy="64" r="3" fill="#ffdf80" className="curtain-bulb" style={{ animationDelay: '0s' }} />
              <circle cx="99" cy="69" r="3.2" fill="#f06464" className="curtain-bulb" style={{ animationDelay: '0.5s' }} />
              <circle cx="71" cy="92" r="3.4" fill="#f06464" className="curtain-bulb" style={{ animationDelay: '0.9s' }} />
              <circle cx="91" cy="96" r="3.2" fill="#ffe79e" className="curtain-bulb" style={{ animationDelay: '0.25s' }} />
              <circle cx="110" cy="91" r="3" fill="#7dd3fc" className="curtain-bulb" style={{ animationDelay: '1.15s' }} />
              <circle cx="62" cy="124" r="3.5" fill="#ffe79e" className="curtain-bulb" style={{ animationDelay: '0.65s' }} />
              <circle cx="81" cy="130" r="3.6" fill="#f06464" className="curtain-bulb" style={{ animationDelay: '1.35s' }} />
              <circle cx="102" cy="128" r="3.4" fill="#ffe79e" className="curtain-bulb" style={{ animationDelay: '0.15s' }} />
              <circle cx="119" cy="122" r="3.3" fill="#f06464" className="curtain-bulb" style={{ animationDelay: '0.85s' }} />

              {/* Glowing Bethlehem Star Topper */}
              <g className="curtain-star-topper" style={{ transformOrigin: '90px 26px' }}>
                <circle cx="90" cy="26" r="20" fill="url(#starGlow)" />
                <path
                  d="M90 11 L93.6 21.4 L104.5 21.8 L95.9 28.4 L98.9 38.8 L90 32.7 L81.1 38.8 L84.1 28.4 L75.5 21.8 L86.4 21.4 Z"
                  fill="#fff4c4"
                  stroke="#ebd084"
                  strokeWidth="0.8"
                />
                <circle cx="90" cy="26" r="2.6" fill="#ffffff" />
              </g>
            </g>

            {/* Small Wrapped Christmas Gift Boxes beside the Tree */}
            <g>
              {/* Left Red Gift */}
              <rect x="52" y="146" width="15" height="12" rx="1.8" fill="#c9434a" />
              <rect x="58.2" y="146" width="2.6" height="12" fill="#f5d98c" />
              <rect x="52" y="150.5" width="15" height="2.4" fill="#f5d98c" />
              {/* Right Gold Gift */}
              <rect x="113" y="148" width="13" height="10" rx="1.6" fill="#d9a84e" />
              <rect x="118.4" y="148" width="2.2" height="10" fill="#fff5d6" />
              <rect x="113" y="151.8" width="13" height="2" fill="#fff5d6" />
            </g>
          </svg>
        </div>

        {/* Festive Subtitle */}
        <div className="mb-1.5 flex items-center gap-2 text-[11px] font-medium tracking-[0.28em] text-[#ebd084]/85 uppercase">
          <span className="h-[1px] w-5 bg-gradient-to-r from-transparent to-[#ebd084]/70" />
          <span>MERRY CHRISTMAS · NORDIC PINE</span>
          <span className="h-[1px] w-5 bg-gradient-to-l from-transparent to-[#ebd084]/70" />
        </div>

        {/* Main Title */}
        <h1 className="text-3xl sm:text-4xl font-light tracking-[0.28em] text-white drop-shadow-[0_4px_22px_rgba(235,208,132,0.32)] pl-[0.28em]">
          云杉雪院
        </h1>

        {/* Progress Bar + Percentage Readout */}
        <div className="mt-7 w-64 sm:w-72">
          <div className="relative h-[5px] w-full overflow-hidden rounded-full bg-white/12 ring-1 ring-white/10">
            <div
              className="relative h-full rounded-full bg-gradient-to-r from-[#d4aa4f] via-[#ebd084] to-[#fff5cf] transition-[width] duration-150 ease-out"
              style={{
                width: `${displayProgress}%`,
                boxShadow: '0 0 12px rgba(235, 208, 132, 0.7)',
              }}
            >
              <div className="curtain-bar-shimmer absolute inset-0" />
            </div>
          </div>

          <div className="mt-2.5 flex items-center justify-between text-xs">
            <span className="text-sky-100/75 tracking-wider">{statusText}</span>
            <span className="font-mono tabular-nums font-medium text-[#f3dc98] tracking-wide">
              {displayProgress}%
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
