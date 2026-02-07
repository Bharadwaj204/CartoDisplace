
import React, { useState, useEffect, useMemo } from 'react';
import { MapFeature, Conflict, EngineStats } from './types';
import { parseWKT, detectConflicts, runDisplacementIteration, featuresToWKT, normalizeFeatures } from './geoService';

const INITIAL_WKT = `
LINESTRING (50 150, 450 150)
LINESTRING (50 155, 450 155)
LINESTRING (250 50, 250 250)
`;

const App: React.FC = () => {
  const [features, setFeatures] = useState<MapFeature[]>(parseWKT(INITIAL_WKT));
  const [originalFeatures, setOriginalFeatures] = useState<MapFeature[]>(parseWKT(INITIAL_WKT));
  const [clearance, setClearance] = useState(6);
  const [maxIterations, setMaxIterations] = useState(8);
  const [displaceRivers, setDisplaceRivers] = useState(true);
  const [showVectors, setShowVectors] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'both' | 'after' | 'before'>('both');
  const [isProcessing, setIsProcessing] = useState(false);

  const conflicts = useMemo(() => detectConflicts(features, clearance), [features, clearance]);
  const initialConflicts = useMemo(() => detectConflicts(originalFeatures, clearance), [originalFeatures, clearance]);

  const stats: EngineStats = useMemo(() => {
    const totalShift = features.reduce((acc, f, idx) => {
      const orig = originalFeatures[idx]?.geometry[0];
      const curr = f.geometry[0];
      if (!orig || !curr) return acc;
      return acc + Math.sqrt(Math.pow(curr.x - orig.x, 2) + Math.pow(curr.y - orig.y, 2));
    }, 0);

    return {
      totalFeatures: features.length,
      initialConflicts: initialConflicts.length,
      finalConflicts: conflicts.length,
      improvement: Math.round(((initialConflicts.length - conflicts.length) / (initialConflicts.length || 1)) * 100),
      totalShift
    };
  }, [features, originalFeatures, conflicts, initialConflicts]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = ev.target?.result as string;
      const parsedRaw = parseWKT(content);
      if (parsedRaw.length > 0) {
        // Automatically normalize coordinates to fit the 500x400 SVG viewport
        const parsed = normalizeFeatures(parsedRaw);
        setFeatures(parsed);
        setOriginalFeatures(JSON.parse(JSON.stringify(parsed)));
        setLogs([`Parsed and normalized ${parsed.length} features for viewport.`]);
      }
    };
    reader.readAsText(file);
  };

  const runEngine = async () => {
    if (isProcessing) return;
    setIsProcessing(true);
    let currentFeatures = JSON.parse(JSON.stringify(features));
    
    for (let i = 0; i < maxIterations; i++) {
      const { updated, logs: iterLogs } = runDisplacementIteration(currentFeatures, clearance, displaceRivers);
      currentFeatures = updated;
      
      if (iterLogs.length > 0) {
        setLogs(prev => [`[Iter ${i+1}] Resolved ${iterLogs.length} conflicts`, ...prev.slice(0, 49)]);
        setFeatures([...currentFeatures]);
        await new Promise(r => setTimeout(r, 60)); // Visual nudge effect
      } else {
        setLogs(prev => [`Engine stabilized at iteration ${i+1}.`, ...prev]);
        break;
      }
    }
    setIsProcessing(false);
  };

  const handleReset = () => {
    setFeatures(JSON.parse(JSON.stringify(originalFeatures)));
    setLogs(['State reset to original input.']);
  };

  const handleDownload = () => {
    const wkt = featuresToWKT(features);
    const blob = new Blob([wkt], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'displacement_output.wkt';
    a.click();
  };

  return (
    <div className="flex flex-col h-screen bg-[#020617] text-slate-200 overflow-hidden font-sans">
      {/* Navbar */}
      <nav className="h-16 border-b border-slate-800 bg-slate-950/50 flex items-center justify-between px-6 shrink-0 z-20 shadow-2xl">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
            </svg>
          </div>
          <span className="text-xl font-black tracking-tighter text-white">CARTO<span className="text-indigo-500">PRO</span></span>
        </div>
        
        <div className="flex items-center gap-3">
          <label className="cursor-pointer bg-slate-900 hover:bg-slate-800 px-4 py-2 rounded-xl text-xs font-bold transition border border-slate-700 hover:border-slate-600">
            LOAD WKT
            <input type="file" accept=".wkt,.txt" onChange={handleFileUpload} className="hidden" />
          </label>
          <button 
            onClick={runEngine}
            disabled={isProcessing || conflicts.length === 0}
            className="bg-indigo-600 hover:bg-indigo-500 disabled:opacity-30 disabled:grayscale px-6 py-2 rounded-xl text-xs font-black shadow-xl shadow-indigo-600/30 transition-all flex items-center gap-2 uppercase tracking-widest"
          >
            {isProcessing && <div className="animate-spin h-3 w-3 border-2 border-white/30 border-t-white rounded-full" />}
            Resolve
          </button>
          <button onClick={handleDownload} className="bg-emerald-600 hover:bg-emerald-500 px-4 py-2 rounded-xl text-xs font-bold shadow-xl shadow-emerald-600/20 transition uppercase">
            Export
          </button>
        </div>
      </nav>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-80 border-r border-slate-800 bg-slate-950/40 p-6 overflow-y-auto space-y-8 flex flex-col shrink-0">
          <section>
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-5">Configuration</h3>
            <div className="space-y-6">
              <div className="space-y-3">
                <div className="flex justify-between items-end">
                  <span className="text-[11px] font-bold text-slate-400">Min Clearance</span>
                  <span className="text-indigo-400 font-mono text-sm">{clearance}px</span>
                </div>
                <input 
                  type="range" min="0" max="30" value={clearance} 
                  onChange={(e) => setClearance(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>
              <div className="space-y-3">
                <div className="flex justify-between items-end">
                  <span className="text-[11px] font-bold text-slate-400">Max Iterations</span>
                  <span className="text-indigo-400 font-mono text-sm">{maxIterations}</span>
                </div>
                <input 
                  type="range" min="1" max="50" value={maxIterations} 
                  onChange={(e) => setMaxIterations(Number(e.target.value))}
                  className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                />
              </div>
              <div className="flex items-center justify-between py-2 border-t border-slate-800">
                <span className="text-[11px] font-bold text-slate-400">Rivers Mutable</span>
                <button 
                  onClick={() => setDisplaceRivers(!displaceRivers)}
                  className={`w-10 h-5 rounded-full transition-colors relative ${displaceRivers ? 'bg-indigo-600' : 'bg-slate-700'}`}
                >
                  <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-transform ${displaceRivers ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between py-2 border-t border-slate-800">
                <span className="text-[11px] font-bold text-slate-400">Show Vectors</span>
                <button 
                  onClick={() => setShowVectors(!showVectors)}
                  className={`w-10 h-5 rounded-full transition-colors relative ${showVectors ? 'bg-indigo-600' : 'bg-slate-700'}`}
                >
                  <div className={`absolute top-1 w-3 h-3 bg-white rounded-full transition-transform ${showVectors ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-5">Metrics</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 flex flex-col items-center">
                <span className="text-2xl font-black text-white">{stats.initialConflicts}</span>
                <span className="text-[9px] text-slate-500 font-bold uppercase mt-1">Start Violations</span>
              </div>
              <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 flex flex-col items-center">
                <span className={`text-2xl font-black ${stats.finalConflicts > 0 ? 'text-rose-500' : 'text-emerald-500'}`}>{stats.finalConflicts}</span>
                <span className="text-[9px] text-slate-500 font-bold uppercase mt-1">Live Violations</span>
              </div>
              <div className="col-span-2 bg-indigo-600/10 p-4 rounded-2xl border border-indigo-500/30">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Resolver Score</span>
                  <span className="text-lg font-black text-white">{stats.improvement}%</span>
                </div>
                <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-500 transition-all duration-1000 shadow-[0_0_10px_rgba(99,102,241,0.5)]" style={{width: `${stats.improvement}%`}}></div>
                </div>
              </div>
            </div>
          </section>

          <section className="flex-1 min-h-0 flex flex-col">
            <h3 className="text-[10px] font-black text-slate-500 uppercase tracking-[0.2em] mb-4">Output Logs</h3>
            <div className="flex-1 bg-black/40 rounded-2xl p-4 font-mono text-[10px] overflow-y-auto space-y-2 border border-slate-800/50 text-slate-500">
              {logs.length === 0 ? <div className="italic opacity-30 text-center py-10 underline underline-offset-4 decoration-dotted">Waiting for input...</div> : logs.map((log, i) => (
                <div key={i} className="flex gap-2">
                  <span className="text-indigo-700/60 font-black shrink-0">{logs.length - i}</span>
                  <span className={log.includes('Iter') ? 'text-indigo-300' : 'text-slate-400'}>{log}</span>
                </div>
              ))}
            </div>
          </section>

          <button 
            onClick={handleReset} 
            className="w-full py-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-[10px] font-black text-slate-400 uppercase tracking-widest transition"
          >
            Clear All Data
          </button>
        </aside>

        {/* Canvas */}
        <main className="flex-1 relative bg-[#010409] flex flex-col">
          {/* View Toggle */}
          <div className="absolute top-8 left-1/2 -translate-x-1/2 z-10 bg-slate-900/80 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-1 flex shadow-2xl ring-1 ring-white/5">
            {[
              { id: 'both', label: 'X-RAY' },
              { id: 'before', label: 'ORIGINAL' },
              { id: 'after', label: 'RESULT' }
            ].map(v => (
              <button 
                key={v.id}
                onClick={() => setViewMode(v.id as any)} 
                className={`px-5 py-2 rounded-xl text-[10px] font-black tracking-widest transition-all ${viewMode === v.id ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-200'}`}
              >
                {v.label}
              </button>
            ))}
          </div>

          <div className="flex-1 flex items-center justify-center p-12">
            <div className="w-full h-full max-w-5xl bg-slate-950 rounded-[2.5rem] overflow-hidden border border-slate-800 shadow-[0_0_100px_rgba(0,0,0,0.5)] relative">
              <svg viewBox="0 0 500 400" className="w-full h-full">
                <defs>
                  <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <circle cx="1" cy="1" r="0.5" fill="#1e293b" />
                  </pattern>
                  <marker id="arrowhead" markerWidth="10" markerHeight="7" 
                    refX="0" refY="3.5" orient="auto">
                    <polygon points="0 0, 10 3.5, 0 7" fill="#6366f1" />
                  </marker>
                  <filter id="glow">
                    <feGaussianBlur stdDeviation="1.5" result="blur" />
                    <feComposite in="SourceGraphic" in2="blur" operator="over" />
                  </filter>
                </defs>
                <rect width="100%" height="100%" fill="url(#grid)" />

                {/* Ghosts of original positions */}
                {(viewMode === 'both' || viewMode === 'before') && originalFeatures.map(f => (
                  <path
                    key={`orig-${f.id}`}
                    d={`M ${f.geometry.map(p => `${p.x},${p.y}`).join(' L ')}`}
                    stroke={viewMode === 'both' ? 'rgba(255,255,255,0.03)' : (f.type === 'highway' ? '#f59e0b44' : f.type === 'river' ? '#3b82f644' : '#94a3b844')}
                    strokeWidth={f.width}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}

                {/* Active Features */}
                {(viewMode === 'both' || viewMode === 'after') && features.map(f => {
                  const color = f.type === 'highway' ? '#f59e0b' : f.type === 'river' ? '#3b82f6' : '#94a3b8';
                  const pathData = `M ${f.geometry.map(p => `${p.x},${p.y}`).join(' L ')}`;
                  const isConflicted = conflicts.some(c => c.featureId1 === f.id || c.featureId2 === f.id);
                  
                  return (
                    <g key={`feat-${f.id}`} className="transition-all duration-75">
                      {/* Active line */}
                      <path
                        d={pathData}
                        stroke={color}
                        strokeWidth={f.width}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        fill="none"
                        filter={isConflicted ? 'url(#glow)' : ''}
                        className="transition-all duration-300"
                      />
                      {/* Overlap indicator */}
                      {isConflicted && (
                        <path
                          d={pathData}
                          stroke="#f43f5e"
                          strokeWidth={f.width + 4}
                          strokeOpacity="0.2"
                          strokeDasharray="5 5"
                          fill="none"
                        />
                      )}
                    </g>
                  );
                })}

                {/* Displacement Vectors */}
                {showVectors && features.map((f, idx) => {
                  const orig = originalFeatures[idx]?.geometry[0];
                  const curr = f.geometry[0];
                  if (!orig || !curr) return null;
                  const dx = curr.x - orig.x;
                  const dy = curr.y - orig.y;
                  const dist = Math.sqrt(dx * dx + dy * dy);
                  if (dist < 1) return null; // Only show if significant

                  // Midpoint for text
                  const midX = (orig.x + curr.x) / 2;
                  const midY = (orig.y + curr.y) / 2;

                  return (
                    <g key={`vec-${f.id}`}>
                      <line
                        x1={orig.x} y1={orig.y}
                        x2={curr.x} y2={curr.y}
                        stroke="#6366f1"
                        strokeWidth="1.5"
                        markerEnd="url(#arrowhead)"
                      />
                      <text
                        x={midX + 5} y={midY - 5}
                        className="fill-indigo-400 text-[8px] font-mono font-bold"
                      >
                        {dist.toFixed(1)}px
                      </text>
                    </g>
                  );
                })}

                {/* Conflict Lines (only in x-ray) */}
                {viewMode === 'both' && conflicts.map(c => (
                  <g key={`conflict-${c.id}`}>
                    <line
                      x1={c.point1.x} y1={c.point1.y}
                      x2={c.point2.x} y2={c.point2.y}
                      stroke="#fb7185"
                      strokeWidth="1.5"
                      strokeDasharray="2 3"
                      className="animate-pulse"
                    />
                    <circle cx={c.point1.x} cy={c.point1.y} r="2" fill="#fb7185" />
                    <circle cx={c.point2.x} cy={c.point2.y} r="2" fill="#fb7185" />
                  </g>
                ))}
              </svg>

              {/* Legend */}
              <div className="absolute bottom-8 left-8 flex gap-6 bg-slate-950/80 backdrop-blur border border-slate-800 px-5 py-3 rounded-2xl shadow-xl">
                 <div className="flex items-center gap-2">
                   <div className="w-3 h-3 bg-amber-500 rounded-full shadow-[0_0_10px_rgba(245,158,11,0.3)]" />
                   <span className="text-[10px] font-black text-slate-400">HIGHWAY P1</span>
                 </div>
                 <div className="flex items-center gap-2">
                   <div className="w-3 h-3 bg-blue-500 rounded-full shadow-[0_0_10px_rgba(59,130,246,0.3)]" />
                   <span className="text-[10px] font-black text-slate-400">RIVER P2</span>
                 </div>
                 <div className="flex items-center gap-2">
                   <div className="w-3 h-3 bg-slate-400 rounded-full" />
                   <span className="text-[10px] font-black text-slate-400">ROAD P3</span>
                 </div>
              </div>
            </div>
          </div>
        </main>
      </div>

      <footer className="h-10 bg-slate-950 border-t border-slate-800 px-6 flex items-center justify-between text-[10px] font-black text-slate-500 uppercase tracking-widest shrink-0">
        <div className="flex gap-8">
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isProcessing ? 'bg-indigo-500 animate-ping' : 'bg-emerald-500'}`} />
            <span>Engine: {isProcessing ? 'Processing...' : 'Stable'}</span>
          </div>
          <span>Precision: IEEE 754 float</span>
        </div>
        <div className="flex gap-6">
          <span className={conflicts.length > 0 ? 'text-rose-500 animate-pulse' : 'text-emerald-500'}>
            {conflicts.length} Active Conflict Zones
          </span>
          <span className="text-slate-700">|</span>
          <span>BUILD 2025.03.R1</span>
        </div>
      </footer>
    </div>
  );
};

export default App;
