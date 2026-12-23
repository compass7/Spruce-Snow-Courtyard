import * as THREE from 'three';

/**
 * Generates a soft billowing powder-spray puff sprite texture for the snowboard's
 * backlit golden-pink snow rooster tail and snow cannon mist plumes!
 */
export function createPowderPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.95)');
  grad.addColorStop(0.32, 'rgba(255, 245, 240, 0.72)');
  grad.addColorStop(0.68, 'rgba(255, 232, 224, 0.26)');
  grad.addColorStop(1.0, 'rgba(255, 225, 215, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a realistic translucent orange-red ski resort safety B-netting texture
 * (crisp diamond/square mesh grid with soft sunlit translucent orange fibers — exact video signature!).
 */
export function createSafetyNetTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  // Subtle translucent warm orange-red mesh body sheen
  ctx.fillStyle = 'rgba(255, 86, 52, 0.16)';
  ctx.fillRect(0, 0, size, size);

  // Softly anti-aliased woven safety netting grid lines (reduces grazing-angle moire shimmer)
  const step = 16;
  ctx.strokeStyle = 'rgba(255, 82, 48, 0.88)';
  ctx.lineWidth = 3.2;
  for (let i = 0; i <= size; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(size, i);
    ctx.stroke();
  }

  // Reinforced bright orange-red top & bottom border ropes
  ctx.fillStyle = 'rgba(242, 62, 36, 0.98)';
  ctx.fillRect(0, 0, size, 10);
  ctx.fillRect(0, size - 10, size, 10);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}
