
import { MapFeature, Point, Conflict, FeatureType } from './types';

/**
 * Normalizes coordinates to fit within the 500x400 viewport.
 * This is crucial for viewing real-world map data (Lat/Long, UTM, etc.)
 */
export const normalizeFeatures = (features: MapFeature[]): MapFeature[] => {
  if (features.length === 0) return [];

  // 1. Calculate Bounding Box
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  features.forEach(f => {
    f.geometry.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    });
  });

  const width = maxX - minX;
  const height = maxY - minY;

  // 2. Determine Scale (fitting into 460x360 to leave a 20px margin)
  const margin = 40;
  const targetWidth = 500 - margin * 2;
  const targetHeight = 400 - margin * 2;

  const scaleX = width === 0 ? 1 : targetWidth / width;
  const scaleY = height === 0 ? 1 : targetHeight / height;
  const scale = Math.min(scaleX, scaleY);

  // 3. Apply transformation (Scale + Center)
  const offsetX = (500 - width * scale) / 2 - minX * scale;
  const offsetY = (400 - height * scale) / 2 - minY * scale;

  return features.map(f => ({
    ...f,
    geometry: f.geometry.map(p => ({
      x: p.x * scale + offsetX,
      y: p.y * scale + offsetY
    })),
    originalGeometry: f.geometry.map(p => ({
      x: p.x * scale + offsetX,
      y: p.y * scale + offsetY
    }))
  }));
};

/**
 * Robust WKT parser for LINESTRING and MULTILINESTRING
 */
export const parseWKT = (wkt: string): MapFeature[] => {
  if (!wkt) return [];

  // Clean the input and split effectively
  const cleanWkt = wkt.replace(/\n/g, ' ').trim();
  const rawParts = cleanWkt.split(/(?=LINESTRING|MULTILINESTRING)/i).filter(p => p.trim().length > 0);

  const features: MapFeature[] = [];

  rawParts.forEach((part, idx) => {
    const isMulti = part.toUpperCase().includes('MULTILINESTRING');
    let geometry: Point[] = [];

    try {
      if (isMulti) {
        // Extract all coordinate pairs from MULTILINESTRING ((x y, x y), (x y))
        const coordMatches = part.match(/\(([^)]+)\)/g);
        if (coordMatches) {
          coordMatches.forEach(match => {
            const points = match.replace(/[()]/g, '').split(',').map(p => {
              const coords = p.trim().split(/\s+/).map(Number);
              // Handle potential trailing spaces or empty splits
              if (coords.length >= 2 && !isNaN(coords[0]) && !isNaN(coords[1])) {
                return { x: coords[0], y: coords[1] };
              }
              return null;
            }).filter((p): p is Point => p !== null);
            geometry = [...geometry, ...points];
          });
        }
      } else {
        // Standard LINESTRING (x y, x y)
        const match = part.match(/LINESTRING\s*\(([^)]+)\)/i);
        if (match) {
          geometry = match[1].split(',').map(p => {
            const coords = p.trim().split(/\s+/).map(Number);
            if (coords.length >= 2 && !isNaN(coords[0]) && !isNaN(coords[1])) {
              return { x: coords[0], y: coords[1] };
            }
            return null;
          }).filter((p): p is Point => p !== null);
        }
      }
    } catch (e) {
      console.error("Error parsing WKT part:", part, e);
      return;
    }

    if (geometry.length < 2) return;

    let type: FeatureType = 'road';
    const lower = part.toLowerCase();
    if (lower.includes('highway')) type = 'highway';
    else if (lower.includes('river')) type = 'river';
    else if (idx % 3 === 0) type = 'highway';
    else if (idx % 3 === 1) type = 'river';

    const defaults = {
      highway: { width: 14, priority: 1 },
      road: { width: 8, priority: 2 },
      river: { width: 10, priority: 3 }
    }[type];

    features.push({
      id: `feat-${idx}-${Math.random().toString(36).substr(2, 4)}`,
      type,
      geometry,
      width: defaults.width,
      priority: defaults.priority,
      originalGeometry: JSON.parse(JSON.stringify(geometry))
    });
  });

  return features;
};

/**
 * Point-to-segment distance algorithm
 */
const distToSegment = (p: Point, v: Point, w: Point): { distance: number, point: Point } => {
  const l2 = Math.pow(v.x - w.x, 2) + Math.pow(v.y - w.y, 2);
  if (l2 === 0) return { distance: Math.sqrt(Math.pow(p.x - v.x, 2) + Math.pow(p.y - v.y, 2)), point: v };
  let t = ((p.x - v.x) * (w.x - v.x) + (p.y - v.y) * (w.y - v.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  const proj = { x: v.x + t * (w.x - v.x), y: v.y + t * (w.y - v.y) };
  return {
    distance: Math.sqrt(Math.pow(p.x - proj.x, 2) + Math.pow(p.y - proj.y, 2)),
    point: proj
  };
};

/**
 * Polyline-to-polyline distance algorithm
 */
const polylineDistance = (f1: Point[], f2: Point[]): { distance: number, p1: Point, p2: Point } => {
  let minDistance = Infinity;
  let p1Final = { x: 0, y: 0 };
  let p2Final = { x: 0, y: 0 };

  for (const p of f1) {
    for (let i = 0; i < f2.length - 1; i++) {
      const res = distToSegment(p, f2[i], f2[i + 1]);
      if (res.distance < minDistance) {
        minDistance = res.distance;
        p1Final = p;
        p2Final = res.point;
      }
    }
  }

  for (const p of f2) {
    for (let i = 0; i < f1.length - 1; i++) {
      const res = distToSegment(p, f1[i], f1[i + 1]);
      if (res.distance < minDistance) {
        minDistance = res.distance;
        p1Final = res.point;
        p2Final = p;
      }
    }
  }

  return { distance: minDistance, p1: p1Final, p2: p2Final };
};

export const detectConflicts = (features: MapFeature[], clearance: number): Conflict[] => {
  const conflicts: Conflict[] = [];
  for (let i = 0; i < features.length; i++) {
    for (let j = i + 1; j < features.length; j++) {
      const f1 = features[i];
      const f2 = features[j];

      // Bounding box check for optimization
      const minX1 = Math.min(...f1.geometry.map(p => p.x));
      const maxX1 = Math.max(...f1.geometry.map(p => p.x));
      const minY1 = Math.min(...f1.geometry.map(p => p.y));
      const maxY1 = Math.max(...f1.geometry.map(p => p.y));

      const minX2 = Math.min(...f2.geometry.map(p => p.x));
      const maxX2 = Math.max(...f2.geometry.map(p => p.x));
      const minY2 = Math.min(...f2.geometry.map(p => p.y));
      const maxY2 = Math.max(...f2.geometry.map(p => p.y));

      const req = (f1.width / 2) + (f2.width / 2) + clearance;

      // If bounding boxes don't overlap (plus clearance), skip
      if (maxX1 + req < minX2 || minX1 - req > maxX2 || maxY1 + req < minY2 || minY1 - req > maxY2) {
        continue;
      }

      const res = polylineDistance(f1.geometry, f2.geometry);
      if (res.distance < req) {
        conflicts.push({
          id: `${f1.id}-${f2.id}`,
          featureId1: f1.id,
          featureId2: f2.id,
          point1: res.p1,
          point2: res.p2,
          distance: res.distance,
          requiredClearance: req,
          severity: req - res.distance
        });
      }
    }
  }
  return conflicts;
};

export const runDisplacementIteration = (
  features: MapFeature[],
  clearance: number,
  displaceRivers: boolean
): { updated: MapFeature[], logs: string[] } => {
  const updated = JSON.parse(JSON.stringify(features)) as MapFeature[];
  const logs: string[] = [];
  const conflicts = detectConflicts(updated, clearance);

  // We need to track movements to avoid double-moving or conflicting moves in one pass if possible,
  // but for a simple iterative solver, moving sequentially is often acceptable.
  // However, to prevent "oscillation", we can limit the move distance per iteration.

  const MAX_MOVE_PER_ITER = 2.0;

  conflicts.forEach(c => {
    const f1Idx = updated.findIndex(f => f.id === c.featureId1);
    const f2Idx = updated.findIndex(f => f.id === c.featureId2);

    if (f1Idx === -1 || f2Idx === -1) return;

    const f1 = updated[f1Idx];
    const f2 = updated[f2Idx];

    const isF1Higher = f1.priority < f2.priority; // Lower number is higher priority
    const hp = isF1Higher ? f1 : f2;
    const lp = isF1Higher ? f2 : f1;
    const lpIdx = isF1Higher ? f2Idx : f1Idx;

    if (lp.type === 'river' && !displaceRivers) return;

    const hPoint = isF1Higher ? c.point1 : c.point2;
    const lPoint = isF1Higher ? c.point2 : c.point1;

    let dx = lPoint.x - hPoint.x;
    let dy = lPoint.y - hPoint.y;
    const currentDist = Math.sqrt(dx * dx + dy * dy);

    // If points are identical, push in random direction or specific direction
    if (currentDist < 0.001) {
      dx = (Math.random() - 0.5);
      dy = (Math.random() - 0.5);
    }

    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / dist;
    const uy = dy / dist;

    // Displacement needed
    const neededShift = c.requiredClearance - currentDist;

    if (neededShift > 0.01) {
      // Damping the shift to prevent explosion
      const actualShift = Math.min(neededShift, MAX_MOVE_PER_ITER);

      const moveX = ux * actualShift;
      const moveY = uy * actualShift;

      // Apply to all points in the geometry to maintain shape? 
      // Or just local deformation? 
      // The original code shifted the WHOLE feature. Let's stick to that for now as it preserves shape.
      updated[lpIdx].geometry = updated[lpIdx].geometry.map(p => ({
        x: p.x + moveX,
        y: p.y + moveY
      }));

      logs.push(`${lp.type.toUpperCase()} (#${lp.id.slice(-2)}) shifted ${actualShift.toFixed(1)}px from ${hp.type}`);
    }
  });

  return { updated, logs };
};

export const featuresToWKT = (features: MapFeature[]): string => {
  return features.map(f => {
    const coords = f.geometry.map(p => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(', ');
    return `LINESTRING (${coords})`;
  }).join('\n');
};
