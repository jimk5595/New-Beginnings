import React, { useCallback, useEffect, useMemo, useState } from 'react';



const PlanetaryExplorerAndStarMapLayou_05:  React.FC = () => {
  const [planets, setPlanets] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [sizeFilter, setSizeFilter] = useState<string>('all');
  const [tempFilter, setTempFilter] = useState<string>('all');
  const [distFilter, setDistFilter] = useState<string>('all');
  const [habitableOnly, setHabitableOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<string>('distance');
  const [selected, setSelected] = useState<any | null>(null);
  const [search, setSearch] = useState<string>('');

  const fetchExoplanets = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/exoplanets');
      if (!res.ok) throw new Error('Archive returned status ' + res.status);
      const data = await res.json();
      const list = Array.isArray(data) ? data : (Array.isArray(data?.exoplanets) ? data.exoplanets : []);
      setPlanets(list);
      if (list.length === 0) setError('NASA Exoplanet Archive returned no records.');
    } catch (e: any) {
      setError(e?.message || 'Unable to reach the NASA Exoplanet Archive.');
      setPlanets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchExoplanets(); }, [fetchExoplanets]);

  useEffect(() => {
    if (!loading) return;
    const t = setTimeout(() => {
      setLoading(false);
      setError('Archive sync timed out after 10 seconds. Retry to reconnect.');
    }, 10000);
    return () => clearTimeout(t);
  }, [loading]);

  const num = (v: any): number | null => (typeof v === 'number' && isFinite(v) ? v : null);
  const fmt = (v: any, d: number): string => { const n = num(v); return n === null ? 'N/A' : n.toFixed(d); };

  const sizeClass = (p: any): string => {
    const r = num(p.radius_earth);
    if (r === null) return 'unknown';
    if (r < 1.25) return 'earth';
    if (r < 2.0) return 'super';
    if (r < 6.0) return 'neptune';
    return 'gas';
  };

  const estTempK = (p: any): number | null => {
    const direct = num(p.temperature_k) ?? num(p.pl_eqt);
    if (direct !== null) return direct;
    const period = num(p.orbital_period_days);
    const dist = num(p.distance_ly);
    if (period === null || period <= 0) return null;
    const au = Math.pow(period / 365.25, 2 / 3);
    if (au <= 0) return null;
    void dist;
    return Math.round(278 / Math.sqrt(au));
  };

  const tempClass = (p: any): string => {
    if (t === null) return 'unknown';
    if (t < 200) return 'frozen';
    if (t < 320) return 'temperate';
    if (t < 700) return 'hot';
    return 'scorching';
  };

  const isHabitable = (p: any): boolean => {
    if (r === null || t === null) return false;
    return r >= 0.5 && r <= 2.0 && t >= 180 && t <= 310;
  };

  const describe = (p: any): string => {
    const name = p.name || p.pl_name || 'This world';
    const host = p.host_star || p.hostname || 'its host star';
    const m = num(p.mass_earth);
    const per = num(p.orbital_period_days);
    const yr = num(p.year_discovered);
    const fac = p.discovered_by || p.disc_facility || 'an unknown survey';
    const sc = sizeClass(p);
    const sizeWord = sc === 'earth' ? 'an Earth-sized rocky world'
      : sc === 'super' ? 'a super-Earth, larger than our planet but likely still rocky'
      : sc === 'neptune' ? 'a Neptune-class ice giant with a thick gaseous envelope'
      : sc === 'gas' ? 'a gas giant far more massive than Jupiter'
      : 'a world of uncertain size';
    let s = `${name} is ${sizeWord} orbiting the star ${host}`;
    if (per !== null) s += `, completing one full year every ${fmt(per, per < 10 ? 2 : 1)} Earth days`;
    s += '. ';
    if (r !== null) s += `It measures about ${fmt(r, 2)} times Earth's radius`;
    if (m !== null) s += ` and carries roughly ${fmt(m, 1)} Earth masses`;
    s += '. ';
    if (t !== null) {
      const tc = tempClass(p);
      const tw = tc === 'frozen' ? 'deep-frozen, well below the freezing point of water'
        : tc === 'temperate' ? 'temperate, in a range where liquid water could persist'
        : tc === 'hot' ? 'hot enough that surface oceans would boil away'
        : 'scorching, with a dayside likely glowing from stellar heat';
      s += `Its estimated equilibrium temperature near ${t} K makes it ${tw}. `;
    }
    if (dist !== null) s += `The system sits approximately ${fmt(dist, 1)} light-years from Earth. `;
    if (yr !== null) s += `Astronomers confirmed it in ${Math.round(yr)} using ${fac}. `;
    s += isHabitable(p)
      ? 'Its size and temperature place it inside the conservative habitable zone — a priority target for atmospheric follow-up.'
      : 'It falls outside the conservative habitable zone for Earth-like life as we understand it.';
    return s;
  };

  const filtered = React.useMemo(() => {
    let list = Array.isArray(planets) ? planets.slice() : [];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter((p) => String(p.name || p.pl_name || '').toLowerCase().includes(q) || String(p.host_star || p.hostname || '').toLowerCase().includes(q));
    }
    if (sizeFilter !== 'all') list = list.filter((p) => sizeClass(p) === sizeFilter);
    if (tempFilter !== 'all') list = list.filter((p) => tempClass(p) === tempFilter);
    if (distFilter !== 'all') {
      list = list.filter((p) => {
        const d = num(p.distance_ly);
        if (d === null) return false;
        if (distFilter === 'near') return d <= 100;
        if (distFilter === 'mid') return d > 100 && d <= 1000;
        return d > 1000;
      });
    }
    if (habitableOnly) list = list.filter(isHabitable);
    list.sort((a, b) => {
      if (sortBy === 'size') return (num(b.radius_earth) ?? -1) - (num(a.radius_earth) ?? -1);
      if (sortBy === 'temp') return (estTempK(a) ?? 99999) - (estTempK(b) ?? 99999);
      if (sortBy === 'year') return (num(b.year_discovered) ?? 0) - (num(a.year_discovered) ?? 0);
      return (num(a.distance_ly) ?? 1e9) - (num(b.distance_ly) ?? 1e9);
    });
    return list;
  }, [planets, search, sizeFilter, tempFilter, distFilter, habitableOnly, sortBy]);

  const habCount = (Array.isArray(planets) ? planets : []).filter(isHabitable).length;

  const chip = (active: boolean): React.CSSProperties => ({
    padding: '4px 10px', borderRadius: 999, fontSize: 11, cursor: 'pointer',
    border: active ? '1px solid #6366f1' : '1px solid #334155',
    background: active ? 'rgba(99,102,241,0.22)' : 'rgba(15,23,42,0.6)',
    color: active ? '#c7d2fe' : '#94a3b8', fontWeight: active ? 600 : 400,
    transition: 'background 150ms, border-color 150ms'
  });

  const selectStyle: React.CSSProperties = {
    background: '#0f172a', color: '#cbd5e1', border: '1px solid #334155',
    borderRadius: 6, padding: '5px 8px', fontSize: 11, outline: 'none', width: '100%'
  };

  const tempColor = (p: any): string => {
    return tc === 'frozen' ? '#60a5fa' : tc === 'temperate' ? '#34d399' : tc === 'hot' ? '#fb923c' : tc === 'scorching' ? '#f87171' : '#64748b';
  };

  return (
    <div style={{ width: '100%', background: 'linear-gradient(160deg,#0b1120 0%,#111c33 100%)', border: '1px solid #1e293b', borderRadius: 12, padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', overflow: 'visible' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Globe2 size={18} style={{ color: '#818cf8' }} />
          <div>
            <div style={{ color: '#e2e8f0', fontSize: 14, fontWeight: 700, letterSpacing: 0.4 }}>Exoplanet Browser</div>
            <div style={{ color: '#64748b', fontSize: 10 }}>NASA Exoplanet Archive · confirmed worlds</div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 10, color: '#34d399', background: 'rgba(52,211,153,0.12)', border: '1px solid rgba(52,211,153,0.35)', borderRadius: 999, padding: '3px 9px' }}>{habCount} habitable-zone</span>
          <span style={{ fontSize: 10, color: '#94a3b8', background: 'rgba(148,163,184,0.1)', border: '1px solid #334155', borderRadius: 999, padding: '3px 9px' }}>{filtered.length} shown</span>
          <button onClick={fetchExoplanets} style={{ background: 'rgba(99,102,241,0.15)', border: '1px solid #4f46e5', color: '#c7d2fe', borderRadius: 6, padding: '4px 8px', fontSize: 10, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4 }}>
            <RefreshCw size={12} /> Sync
          </button>
        </div>
      </div>

      <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search planet or host star..." style={{ ...selectStyle, padding: '7px 10px', fontSize: 12 }} />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 8 }}>
        <div>
          <div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', marginBottom: 3 }}>Size</div>
          <select value={sizeFilter} onChange={(e) => setSizeFilter(e.target.value)} style={selectStyle}>
            <option value="all">All sizes</option><option value="earth">Earth-sized</option><option value="super">Super-Earth</option><option value="neptune">Neptune-class</option><option value="gas">Gas giant</option>
          </select>
        </div>
        <div>
          <div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', marginBottom: 3 }}>Temperature</div>
          <select value={tempFilter} onChange={(e) => setTempFilter(e.target.value)} style={selectStyle}>
            <option value="all">All temps</option><option value="frozen">Frozen (&lt;200K)</option><option value="temperate">Temperate</option><option value="hot">Hot</option><option value="scorching">Scorching</option>
          </select>
        </div>
        <div>
          <div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', marginBottom: 3 }}>Distance</div>
          <select value={distFilter} onChange={(e) => setDistFilter(e.target.value)} style={selectStyle}>
            <option value="all">Any distance</option><option value="near">Under 100 ly</option><option value="mid">100–1000 ly</option><option value="far">Over 1000 ly</option>
          </select>
        </div>
        <div>
          <div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase', marginBottom: 3 }}>Sort</div>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} style={selectStyle}>
            <option value="distance">Nearest first</option><option value="size">Largest first</option><option value="temp">Coolest first</option><option value="year">Newest discovery</option>
          </select>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button onClick={() => setHabitableOnly(!habitableOnly)} style={chip(habitableOnly)}>Habitable zone only</button>
        <button onClick={() => { setSizeFilter('earth'); setTempFilter('temperate'); }} style={chip(sizeFilter === 'earth' && tempFilter === 'temperate')}>Earth analogs</button>
        <button onClick={() => { setSizeFilter('all'); setTempFilter('all'); setDistFilter('all'); setHabitableOnly(false); setSearch(''); }} style={chip(false)}>Reset filters</button>
      </div>

      {loading && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#94a3b8', fontSize: 12, padding: '1.5rem 0', justifyContent: 'center' }}>
          <Loader2 size={16} className="animate-spin" /> Querying NASA Exoplanet Archive...
        </div>
      )}

      {!loading && error && (
        <div style={{ border: '1px solid #7f1d1d', background: 'rgba(127,29,29,0.15)', borderRadius: 8, padding: '0.75rem', color: '#fca5a5', fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}><AlertTriangle size={14} /> {error}</span>
          <button onClick={fetchExoplanets} style={{ background: '#7f1d1d', border: 'none', color: '#fee2e2', borderRadius: 5, padding: '4px 10px', fontSize: 11, cursor: 'pointer' }}>Retry</button>
        </div>
      )}

      {!loading && !error && (
        <div style={{ maxHeight: 340, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6, paddingRight: 4 }}>
          {(Array.isArray(filtered) ? filtered : []).map((p, i) => {
            const nm = p.name || p.pl_name || 'Unnamed world';
            const hab = isHabitable(p);
            return (
              <button key={nm + '_' + i} onClick={() => setSelected(p)} style={{ textAlign: 'left', background: 'rgba(15,23,42,0.75)', border: '1px solid ' + (hab ? 'rgba(52,211,153,0.4)' : '#1e293b'), borderRadius: 8, padding: '8px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 10, height: 10, borderRadius: '50%', background: tempColor(p), boxShadow: '0 0 8px ' + tempColor(p), flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{nm}</div>
                  <div style={{ color: '#64748b', fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.host_star || p.hostname || 'Unknown host'} · {fmt(p.distance_ly, 1)} ly</div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ color: '#a5b4fc', fontSize: 11 }}>{fmt(p.radius_earth, 2)} R⊕</div>
                  <div style={{ color: '#64748b', fontSize: 9 }}>{estTempK(p) !== null ? estTempK(p) + ' K' : 'temp N/A'}</div>
                </div>
                {hab && <span style={{ fontSize: 9, color: '#34d399', border: '1px solid rgba(52,211,153,0.4)', borderRadius: 4, padding: '2px 5px', flexShrink: 0 }}>HZ</span>}
                <ChevronRight size={14} style={{ color: '#475569', flexShrink: 0 }} />
              </button>
            );
          })}
          {filtered.length === 0 && (
            <div style={{ color: '#64748b', fontSize: 12, textAlign: 'center', padding: '1.5rem 0' }}>No worlds match these filters. Widen your criteria.</div>
          )}
        </div>
      )}

      {selected && (
        <div onClick={() => setSelected(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(2,6,23,0.8)', zIndex: 2000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: '#0f172a', border: '1px solid #334155', borderRadius: 12, maxWidth: 520, width: '100%', maxHeight: '80vh', overflowY: 'auto', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: 10 }}>
              <div>
                <div style={{ color: '#f1f5f9', fontSize: 17, fontWeight: 700 }}>{selected.name || selected.pl_name}</div>
                <div style={{ color: '#818cf8', fontSize: 11 }}>Orbiting {selected.host_star || selected.hostname || 'unknown star'}</div>
              </div>
              <button onClick={() => setSelected(null)} style={{ background: 'transparent', border: '1px solid #334155', borderRadius: 6, color: '#94a3b8', cursor: 'pointer', padding: 4, display: 'flex' }}><X size={14} /></button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(100px,1fr))', gap: 8, marginBottom: 12 }}>
              {[
                ['Radius', fmt(selected.radius_earth, 2) + ' R⊕'],
                ['Mass', fmt(selected.mass_earth, 1) + ' M⊕'],
                ['Year', fmt(selected.orbital_period_days, 2) + ' d'],
                ['Distance', fmt(selected.distance_ly, 1) + ' ly'],
                ['Est. Temp', estTempK(selected) !== null ? estTempK(selected) + ' K' : 'N/A'],
                ['Found', num(selected.year_discovered) !== null ? String(Math.round(num(selected.year_discovered) as number)) : 'N/A']
              ].map(([k, v]) => (
                <div key={k} style={{ background: 'rgba(30,41,59,0.6)', borderRadius: 6, padding: '6px 8px' }}>
                  <div style={{ fontSize: 9, color: '#64748b', textTransform: 'uppercase' }}>{k}</div>
                  <div style={{ fontSize: 12, color: '#e2e8f0', fontWeight: 600 }}>{v}</div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 12, color: '#cbd5e1', lineHeight: 1.65 }}>{describe(selected)}</div>
            <div style={{ marginTop: 10, fontSize: 10, color: '#64748b' }}>Discovery facility: {selected.discovered_by || selected.disc_facility || 'Not recorded'}</div>
          </div>
        </div>
      )}
    </div>
  );
};
export default PlanetaryExplorerAndStarMapLayou_05;