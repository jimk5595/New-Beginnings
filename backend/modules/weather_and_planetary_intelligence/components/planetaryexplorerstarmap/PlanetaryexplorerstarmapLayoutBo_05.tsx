import React, { useCallback, useEffect, useState } from 'react';



const PlanetaryexplorerstarmapLayoutBo_05:  React.FC = () => {
  const [exoplanets, setExoplanets] = React.useState<any[]>([]);
  const [filteredExoplanets, setFilteredExoplanets] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [sizeFilter, setSizeFilter] = React.useState<string>('all');
  const [distanceFilter, setDistanceFilter] = React.useState<string>('all');
  const [habitableFilter, setHabitableFilter] = React.useState<boolean>(false);
  const [tempFilter, setTempFilter] = React.useState<string>('all');
  const [sortBy, setSortBy] = React.useState<string>('radius');
  const [sortDir, setSortDir] = React.useState<'asc' | 'desc'>('desc');
  const [selectedPlanet, setSelectedPlanet] = React.useState<any | null>(null);
  const [searchQuery, setSearchQuery] = React.useState<string>('');

  const fetchExoplanets = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/astronomy/exoplanets');
      if (res.ok) {
        const data = await res.json();
        const items = Array.isArray(data) ? data : Array.isArray(data?.exoplanets) ? data.exoplanets : [];
        setExoplanets(items);
      } else {
        setError('Failed to load exoplanet archive');
        setExoplanets([]);
      }
    } catch {
      setError('Exoplanet archive temporarily unavailable');
      setExoplanets([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => {
      setLoading(false);
      setError('Data acquisition timed out after 10 seconds');
    }, 10000);
    fetchExoplanets().finally(() => clearTimeout(t));
    return () => clearTimeout(t);
  }, [fetchExoplanets]);

  React.useEffect(() => {
    let result = [...exoplanets];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result?.filter((p: any) =>
        (typeof p.name === 'string' && p.name.toLowerCase().includes(q)) ||
        (typeof p.host_star === 'string' && p.host_star.toLowerCase().includes(q))
      );
    }

    if (sizeFilter === 'super-earth') {
      result = result?.filter((p: any) => typeof p.radius_earth === 'number' && p.radius_earth >= 1.0 && p.radius_earth < 2.0);
    } else if (sizeFilter === 'earth-like') {
      result = result?.filter((p: any) => typeof p.radius_earth === 'number' && p.radius_earth >= 0.8 && p.radius_earth <= 1.5);
    } else if (sizeFilter === 'jupiter-like') {
      result = result?.filter((p: any) => typeof p.radius_earth === 'number' && p.radius_earth >= 5.0);
    } else if (sizeFilter === 'neptune-like') {
      result = result?.filter((p: any) => typeof p.radius_earth === 'number' && p.radius_earth >= 3.0 && p.radius_earth < 6.0);
    }

    if (distanceFilter === 'nearby') {
      result = result?.filter((p: any) => typeof p.distance_ly === 'number' && p.distance_ly <= 100);
    } else if (distanceFilter === 'medium') {
      result = result?.filter((p: any) => typeof p.distance_ly === 'number' && p.distance_ly > 100 && p.distance_ly <= 1000);
    } else if (distanceFilter === 'far') {
      result = result?.filter((p: any) => typeof p.distance_ly === 'number' && p.distance_ly > 1000);
    }

    if (tempFilter === 'hot') {
      result = result?.filter((p: any) => typeof p.orbital_period_days === 'number' && p.orbital_period_days < 10);
    } else if (tempFilter === 'temperate') {
      result = result?.filter((p: any) => typeof p.orbital_period_days === 'number' && p.orbital_period_days >= 10 && p.orbital_period_days <= 400);
    } else if (tempFilter === 'cold') {
      result = result?.filter((p: any) => typeof p.orbital_period_days === 'number' && p.orbital_period_days > 400);
    }

    if (habitableFilter) {
      result = result?.filter((p: any) =>
        typeof p.radius_earth === 'number' && p.radius_earth >= 0.5 && p.radius_earth <= 2.0 &&
        typeof p.orbital_period_days === 'number' && p.orbital_period_days >= 5 && p.orbital_period_days <= 500
      );
    }

    result.sort((a: any, b: any) => {
      let va: number, vb: number;
      if (sortBy === 'radius') {
        va = typeof a.radius_earth === 'number' ? a.radius_earth : 0;
        vb = typeof b.radius_earth === 'number' ? b.radius_earth : 0;
      } else if (sortBy === 'distance') {
        va = typeof a.distance_ly === 'number' ? a.distance_ly : 99999;
        vb = typeof b.distance_ly === 'number' ? b.distance_ly : 99999;
      } else if (sortBy === 'period') {
        va = typeof a.orbital_period_days === 'number' ? a.orbital_period_days : 99999;
        vb = typeof b.orbital_period_days === 'number' ? b.orbital_period_days : 99999;
      } else {
        va = typeof a.year_discovered === 'number' ? a.year_discovered : 0;
        vb = typeof b.year_discovered === 'number' ? b.year_discovered : 0;
      }
      return sortDir === 'asc' ? va - vb : vb - va;
    });

    setFilteredExoplanets(result);
  }, [exoplanets, sizeFilter, distanceFilter, tempFilter, habitableFilter, sortBy, sortDir, searchQuery]);

  const getSizeCategory = (r: any): string => {
    if (typeof r !== 'number') return 'Unknown';
    if (r < 0.8) return 'Sub-Earth';
    if (r <= 1.5) return 'Earth-like';
    if (r <= 3.0) return 'Super-Earth';
    if (r <= 6.0) return 'Neptune-like';
    if (r <= 12.0) return 'Jupiter-like';
    return 'Gas Giant';
  };

  const getHabitabilityLabel = (p: any): { label: string; color: string } => {
    const r = typeof p.radius_earth === 'number' ? p.radius_earth : 0;
    const period = typeof p.orbital_period_days === 'number' ? p.orbital_period_days : 0;
    if (r >= 0.8 && r <= 1.5 && period >= 10 && period <= 500) return { label: 'Potentially Habitable', color: '#22c55e' };
    if (r >= 0.5 && r <= 2.0 && period >= 5 && period <= 700) return { label: 'Near Habitable Zone', color: '#eab308' };
    if (r > 6.0) return { label: 'Gas Giant — Not Habitable', color: '#f97316' };
    if (period < 5) return { label: 'Hot Jupiter / Extreme', color: '#ef4444' };
    return { label: 'Unfavorable Conditions', color: '#64748b' };
  };

  const getDescription = (p: any): string => {
    const name = typeof p.name === 'string' ? p.name : 'Unknown';
    const host = typeof p.host_star === 'string' ? p.host_star : 'its star';
    const radius = typeof p.radius_earth === 'number' ? p.radius_earth.toFixed(2) : 'unknown';
    const dist = typeof p.distance_ly === 'number' ? Math.round(p.distance_ly) : 'unknown';
    const year = typeof p.year_discovered === 'number' ? p.year_discovered : 'unknown';
    const facility = typeof p.discovered_by === 'string' ? p.discovered_by : 'various observatories';
    const sizeCat = getSizeCategory(p.radius_earth);
    const hab = getHabitabilityLabel(p);
    return `${name} is a ${sizeCat.toLowerCase()} exoplanet orbiting ${host}, discovered in ${year} by ${facility}. It has approximately ${radius} times Earth's radius and completes one orbit every ${period} days. Located ${dist} light-years from our solar system, this world is classified as "${hab.label}".`;
  };

  const filterBtnClass = (active: boolean) =>
    `px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border ${
      active
        ? 'bg-indigo-600 text-white border-indigo-500'
        : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700 hover:text-slate-200'
    }`;

  if (loading) {
    return (
      <div className="w-full flex flex-col items-center justify-center py-20">
        <div className="animate-spin rounded-full h-10 w-10 border-2 border-indigo-500 border-t-transparent mb-4" />
        <p className="text-slate-400 text-sm">Loading NASA Exoplanet Archive...</p>
      </div>
    );
  }

  if (error && exoplanets.length === 0) {
    return (
      <div className="w-full flex flex-col items-center justify-center py-20">
        <p className="text-red-400 text-sm mb-4">{error}</p>
        <button
          onClick={() => fetchExoplanets()}
          className="px-4 py-2 bg-indigo-600 text-white rounded-lg text-sm hover:bg-indigo-500 cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <Globe2 size={20} className="text-indigo-400" />
            Exoplanet Browser
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Confirmed exoplanets from the NASA Exoplanet Archive — {Array.isArray(exoplanets) ? exoplanets.length : 0} worlds catalogued
          </p>
        </div>
        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search planets or stars..."
            className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-sm text-white placeholder-slate-500 w-56 focus:outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      {/* Filter Bar */}
      <div className="mb-4 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium mr-1">Size:</span>
          {(['all', 'earth-like', 'super-earth', 'neptune-like', 'jupiter-like'] as const).map((f) => (
            <button key={f} onClick={() => setSizeFilter(f)} className={filterBtnClass(sizeFilter === f)}>
              {f === 'all' ? 'All' : f.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium mr-1">Distance:</span>
          {(['all', 'nearby', 'medium', 'far'] as const).map((f) => (
            <button key={f} onClick={() => setDistanceFilter(f)} className={filterBtnClass(distanceFilter === f)}>
              {f === 'all' ? 'All' : f === 'nearby' ? '< 100 ly' : f === 'medium' ? '100–1k ly' : '> 1k ly'}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium mr-1">Temperature:</span>
          {(['all', 'hot', 'temperate', 'cold'] as const).map((f) => (
            <button key={f} onClick={() => setTempFilter(f)} className={filterBtnClass(tempFilter === f)}>
              {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
          <button
            onClick={() => setHabitableFilter(!habitableFilter)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer border ml-2 ${
              habitableFilter
                ? 'bg-green-600 text-white border-green-500'
                : 'bg-slate-800 text-slate-400 border-slate-700 hover:bg-slate-700'
            }`}
          >
            🌍 Habitability Zone
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-500 font-medium mr-1">Sort:</span>
          {([['radius', 'Radius'], ['distance', 'Distance'], ['period', 'Orbital Period'], ['year', 'Discovery Year']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => {
                if (sortBy === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
                else { setSortBy(key); setSortDir('desc'); }
              }}
              className={filterBtnClass(sortBy === key)}
            >
              {label} {sortBy === key ? (sortDir === 'desc' ? '↓' : '↑') : ''}
            </button>
          ))}
        </div>
      </div>

      {/* Results count */}
      <div className="text-xs text-slate-500 mb-3">
        Showing {Array.isArray(filteredExoplanets) ? filteredExoplanets.length : 0} of {Array.isArray(exoplanets) ? exoplanets.length : 0} exoplanets
      </div>

      {/* Planet Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 max-h-[600px] overflow-y-auto pr-1">
        {(Array.isArray(filteredExoplanets) ? filteredExoplanets : []).map((planet: any, idx: number) => {
          return (
            <div
              key={idx}
              onClick={() => setSelectedPlanet(selectedPlanet?.name === planet.name ? null : planet)}
              className={`rounded-xl border p-4 cursor-pointer transition-all ${
                selectedPlanet?.name === planet.name
                  ? 'border-indigo-500 bg-indigo-950/40'
                  : 'border-slate-700 bg-slate-800/60 hover:bg-slate-800 hover:border-slate-600'
              }`}
            >
              <div className="flex items-start justify-between mb-2">
                <div>
                  <h3 className="text-sm font-semibold text-white truncate max-w-[180px]">
                    {typeof planet.name === 'string' ? planet.name : 'Unknown'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Host: {typeof planet.host_star === 'string' ? planet.host_star : 'N/A'}
                  </p>
                </div>
                <span
                  className="text-[10px] px-2 py-0.5 rounded-full font-medium whitespace-nowrap"
                  style={{ backgroundColor: hab.color + '22', color: hab.color }}
                >
                  {hab.label}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs mb-2">
                <div className="flex justify-between">
                  <span className="text-slate-500">Radius</span>
                  <span className="text-slate-300 font-mono">
                    {typeof planet.radius_earth === 'number' ? planet.radius_earth.toFixed(2) + ' R⊕' : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Distance</span>
                  <span className="text-slate-300 font-mono">
                    {typeof planet.distance_ly === 'number' ? Math.round(planet.distance_ly) + ' ly' : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Period</span>
                  <span className="text-slate-300 font-mono">
                    {typeof planet.orbital_period_days === 'number' ? planet.orbital_period_days.toFixed(1) + ' d' : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Mass</span>
                  <span className="text-slate-300 font-mono">
                    {typeof planet.mass_earth === 'number' ? planet.mass_earth.toFixed(1) + ' M⊕' : 'N/A'}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[10px] text-slate-500">
                <span className="bg-slate-700/50 px-1.5 py-0.5 rounded">{sizeCat}</span>
                <span className="bg-slate-700/50 px-1.5 py-0.5 rounded">
                  {typeof planet.year_discovered === 'number' ? 'Discovered ' + planet.year_discovered : 'Year N/A'}
                </span>
                {typeof planet.discovered_by === 'string' && planet.discovered_by && (
                  <span className="bg-slate-700/50 px-1.5 py-0.5 rounded truncate max-w-[100px]">
                    {planet.discovered_by}
                  </span>
                )}
              </div>

              {/* Expanded detail */}
              {selectedPlanet?.name === planet.name && (
                <div className="mt-3 pt-3 border-t border-slate-700">
                  <p className="text-xs text-slate-400 leading-relaxed">
                    {getDescription(planet)}
                  </p>
                  {typeof planet.st_dist === 'number' && (
                    <div className="mt-2 flex items-center gap-2 text-[10px] text-slate-500">
                      <Telescope size={12} className="text-indigo-400" />
                      <span>Semimajor axis distance: {planet.st_dist.toFixed(3)} AU from host star</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {(!Array.isArray(filteredExoplanets) || filteredExoplanets.length === 0) && !loading && (
        <div className="text-center py-12 text-slate-500 text-sm">
          No exoplanets match the current filters. Try adjusting your criteria.
        </div>
      )}
    </div>
  );
};
export default PlanetaryexplorerstarmapLayoutBo_05;