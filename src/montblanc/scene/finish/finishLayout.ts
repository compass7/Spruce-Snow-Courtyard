import * as THREE from 'three';
import { getCourseCenterX, getCourseTangentX, getTerrainHeight } from '../../terrain';
import { COURSE_LENGTH } from '../../types';

export interface PlazaFrame {
  originX: number;
  originY: number;
  originZ: number;
  yaw: number;
  cosYaw: number;
  sinYaw: number;
}

/**
 * Computes a course-aligned local coordinate frame anchored at the 2,600m finish clearing:
 * - local +X = right side of the piste looking downhill
 * - local -X = left side of the piste looking downhill
 * - local -Z = further downhill beyond the finish line
 * - local +Z = uphill back toward the finish arch
 */
export function getFinishPlazaFrame(): PlazaFrame {
  const originZ = -COURSE_LENGTH;
  const originX = getCourseCenterX(originZ);
  const originY = getTerrainHeight(originX, originZ);
  const tangentX = getCourseTangentX(originZ);
  const yaw = Math.atan2(-tangentX, 1);
  return {
    originX,
    originY,
    originZ,
    yaw,
    cosYaw: Math.cos(yaw),
    sinYaw: Math.sin(yaw),
  };
}

/** Converts plaza-local (lx, lz) into world (x, y, z) grounded on the snow surface. */
export function plazaToWorld(
  frame: PlazaFrame,
  lx: number,
  lz: number,
  yOffset = 0,
): [number, number, number] {
  const wx = frame.originX + lx * frame.cosYaw + lz * frame.sinYaw;
  const wz = frame.originZ - lx * frame.sinYaw + lz * frame.cosYaw;
  const wy = getTerrainHeight(wx, wz) + yOffset;
  return [wx, wy, wz];
}

/**
 * Computes a slope-safe grounded Y across a footprint radius so foundations, benches,
 * and trees never float on gently sloped snow.
 */
export function plazaGroundedWorld(
  frame: PlazaFrame,
  lx: number,
  lz: number,
  radius: number,
  sink = 0.08,
): [number, number, number] {
  const [wx, centerY, wz] = plazaToWorld(frame, lx, lz);
  const h1 = getTerrainHeight(wx - radius, wz);
  const h2 = getTerrainHeight(wx + radius, wz);
  const h3 = getTerrainHeight(wx, wz - radius);
  const h4 = getTerrainHeight(wx, wz + radius);
  const minY = Math.min(centerY, h1, h2, h3, h4) - sink;
  return [wx, minY, wz];
}

/** Creates a rustic carved/painted wooden sign canvas texture. */
export function createWoodSignTexture(
  lines: string[],
  options?: {
    width?: number;
    height?: number;
    bg?: string;
    border?: string;
    fg?: string;
    fontSize?: number;
    subFontSize?: number;
  },
): THREE.CanvasTexture {
  const width = options?.width ?? 512;
  const height = options?.height ?? 160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const bg = options?.bg ?? '#5b3c27';
  const border = options?.border ?? '#3b2517';
  const fg = options?.fg ?? '#fff4dc';

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle horizontal wood grain streaks
  for (let i = 0; i < 36; i++) {
    const y = (i / 36) * height;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,235,205,0.05)' : 'rgba(20,10,5,0.08)';
    ctx.fillRect(0, y, width, height / 36);
  }

  // Plank border
  ctx.strokeStyle = border;
  ctx.lineWidth = Math.max(6, Math.round(height * 0.06));
  ctx.strokeRect(4, 4, width - 8, height - 8);

  // Inner subtle highlight rim
  ctx.strokeStyle = 'rgba(255, 232, 190, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(12, 12, width - 24, height - 24);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = fg;
  ctx.shadowColor = 'rgba(18, 9, 4, 0.55)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  if (lines.length === 1) {
    const fs = options?.fontSize ?? Math.round(height * 0.52);
    ctx.font = `700 ${fs}px "Inter", "PingFang SC", system-ui, sans-serif`;
    ctx.fillText(lines[0], width / 2, height / 2 + 2);
  } else {
    const mainFs = options?.fontSize ?? Math.round(height * 0.22);
    const subFs = options?.subFontSize ?? Math.round(height * 0.16);
    const step = height / (lines.length + 1);
    lines.forEach((line, idx) => {
      ctx.font =
        idx === 0
          ? `700 ${mainFs}px "Inter", "PingFang SC", system-ui, sans-serif`
          : `500 ${subFs}px "Inter", "PingFang SC", system-ui, sans-serif`;
      ctx.fillStyle = idx === 0 ? '#ffdca4' : fg;
      ctx.fillText(line, width / 2, step * (idx + 1));
    });
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}
