/** Marcadores de Blocos Dourados e corridas, iguais no radar e no mapa grande. */
export function drawOpenWorldMarker(ctx, marker, px, py, r) {
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  if (marker.kind === 'brick') {
    // Bloco 2x1 com os dois pinos
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#090a0d';
    ctx.rect(px - r, py - r * 0.45, r * 2, r * 1.1);
    ctx.rect(px - r * 0.7, py - r * 0.9, r * 0.5, r * 0.45);
    ctx.rect(px + r * 0.2, py - r * 0.9, r * 0.5, r * 0.45);
    ctx.fill();
    ctx.stroke();
  } else {
    const color = marker.kind === 'target' ? '#facc15' : marker.done ? '#94a3b8' : '#e7e2d6';
    ctx.strokeStyle = color;
    ctx.lineWidth = marker.kind === 'target' ? 2.6 : 2;
    ctx.arc(px, py, r * (marker.kind === 'target' ? 1.4 : 1.1), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

export function paintOpenWorldMarkers(ctx, world, proj, maxLocalR) {
  const markers = world.openWorld?.getMapMarkers();
  if (!markers) return;
  const { playerPos, cosCam, sinCam, cx, cy, scale } = proj;
  for (const m of markers) {
    const dx = m.x - playerPos.x, dz = m.z - playerPos.z;
    const rx = (dx * cosCam - dz * sinCam) * scale, ry = (dx * sinCam + dz * cosCam) * scale;
    if (Math.hypot(rx, ry) <= maxLocalR) drawOpenWorldMarker(ctx, m, cx + rx, cy + ry, 4.2);
  }
}
