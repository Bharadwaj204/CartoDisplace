
export type FeatureType = 'highway' | 'road' | 'river';

export interface Point {
  x: number;
  y: number;
}

export interface MapFeature {
  id: string;
  type: FeatureType;
  geometry: Point[];
  width: number;
  priority: number;
  originalGeometry?: Point[];
}

export interface Conflict {
  id: string;
  featureId1: string;
  featureId2: string;
  point1: Point; // Closest point on F1
  point2: Point; // Closest point on F2
  distance: number;
  requiredClearance: number;
  severity: number;
}

export interface EngineStats {
  totalFeatures: number;
  initialConflicts: number;
  finalConflicts: number;
  improvement: number;
  totalShift: number;
}
