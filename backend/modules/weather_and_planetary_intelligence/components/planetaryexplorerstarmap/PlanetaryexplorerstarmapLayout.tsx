import React, { useState } from 'react';



const PlanetaryexplorerstarmapLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="w-full min-h-screen overflow-y-auto bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-50 border-b border-slate-800 bg-slate-900/95 backdrop-blur px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            onClick={() => setSidebarOpen(prev => !prev)}
            className="p-2 rounded-lg hover:bg-slate-800 transition-colors"
            aria-label="Toggle sidebar"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
          <h1 className="text-xl font-semibold tracking-tight">Planetary & Star Map Explorer</h1>
        </div>
        <div className="flex items-center gap-4 text-sm text-slate-400">
          <span>Deep Sky Survey · ESA Gaia DR3 · NASA SkyView</span>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex w-full">
        {/* Sidebar */}
        {sidebarOpen && (
          <aside className="w-64 shrink-0 border-r border-slate-800 bg-slate-900/60 p-4 space-y-4">
            <nav className="space-y-1">
              <div className="text-xs uppercase tracking-widest text-slate-500 mb-2">Navigation</div>
              <button className="w-full text-left px-3 py-2 rounded-md bg-blue-600/20 text-blue-300 text-sm font-medium">
                Star Map Canvas
              </button>
              <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-300 text-sm">
                Solar System Positions
              </button>
              <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-300 text-sm">
                ISS Live Track
              </button>
              <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-300 text-sm">
                Exoplanet Archive
              </button>
            </nav>

            <div className="border-t border-slate-800 pt-4 space-y-3">
              <div className="text-xs uppercase tracking-widest text-slate-500">Survey Selection</div>
              <select className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-200 focus:outline-none focus:ring-1 focus:ring-blue-500">
                <option>DSS2 Red</option>
                <option>DSS2 Blue</option>
                <option>2MASS-K</option>
                <option>RASS-Int</option>
              </select>
            </div>

            <div className="border-t border-slate-800 pt-4 space-y-3">
              <div className="text-xs uppercase tracking-widest text-slate-500">Legend</div>
              <div className="space-y-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#cce0ff' }} />
                  <span className="text-slate-400">Blue-white stars (bp_rp &lt; 0.5)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#fff5e0' }} />
                  <span className="text-slate-400">White-yellow stars (0.5–1.2)</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full" style={{ backgroundColor: '#ffaa55' }} />
                  <span className="text-slate-400">Orange-red stars (&gt; 1.2)</span>
                </div>
              </div>
            </div>
          </aside>
        )}

        {/* Main Content Area */}
        <main className="flex-1 p-6 space-y-6">
          {/* Star Map Canvas Section */}
          <section className="w-full">
            <div
              id="star-map-canvas-container"
              className="relative rounded-xl border border-slate-800 bg-black overflow-hidden"
              style={{ height: '500px', width: '100%' }}
            >
              {/* Canvas and overlays will be injected here by the view component */}
            </div>
          </section>

          {/* Solar System Positions */}
          <section className="w-full">
            <div
              id="solar-system-positions-container"
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-6"
            >
              <h2 className="text-lg font-semibold mb-4">Solar System Positions</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
                {/* Planet cards injected by view */}
              </div>
            </div>
          </section>

          {/* ISS Live Track */}
          <section className="w-full">
            <div
              id="iss-live-track-container"
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-6"
            >
              <h2 className="text-lg font-semibold mb-4">ISS Live Track</h2>
              <div
                id="iss-map"
                className="rounded-lg border border-slate-700 bg-slate-800"
                style={{ height: '240px', width: '100%', maxHeight: '70vh' }}
              >
                {/* Leaflet map injected by view */}
              </div>
            </div>
          </section>

          {/* Exoplanet Archive */}
          <section className="w-full">
            <div
              id="exoplanet-archive-container"
              className="rounded-xl border border-slate-800 bg-slate-900/50 p-6"
            >
              <h2 className="text-lg font-semibold mb-4">Exoplanet Archive</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {/* Exoplanet cards injected by view */}
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
};
export default PlanetaryexplorerstarmapLayout;