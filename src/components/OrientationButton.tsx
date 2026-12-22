import { useEffect, useState, type PointerEvent } from 'react';
import { RectangleHorizontal, RectangleVertical } from 'lucide-react';

// OrbitControls reads viewport coordinates. Keep offsetX/Y local to the canvas
// for Three's raycaster when the stage is turned clockwise on a locked phone.
function mapRotatedPointer({ nativeEvent: event }: PointerEvent<HTMLDivElement>) {
  const x = event.clientY;
  const y = window.innerWidth - event.clientX;
  Object.defineProperties(event, {
    clientX: { value: x }, clientY: { value: y },
    pageX: { value: x }, pageY: { value: y },
  });
}

export function useLandscape() {
  const [rotated, setRotated] = useState(false);
  useEffect(() => {
    const landscape = window.matchMedia('(orientation: landscape)');
    const reset = () => {
      if (landscape.matches) setRotated(false);
    };
    landscape.addEventListener('change', reset);
    return () => landscape.removeEventListener('change', reset);
  }, []);

  return {
    rotated,
    toggle: () => setRotated((value) => !value),
    mapPointer: rotated ? mapRotatedPointer : undefined,
  };
}

export function OrientationButton({ rotated, onToggle }: { rotated: boolean; onToggle: () => void }) {
  const Icon = rotated ? RectangleVertical : RectangleHorizontal;
  return (
    <button
      className="orientation-button glass-panel rounded-full items-center gap-1 px-2 py-2 text-xs text-white whitespace-nowrap"
      onClick={onToggle}
    >
      <Icon className="w-4 h-4" />
      {rotated ? '竖屏' : '横屏'}
    </button>
  );
}
