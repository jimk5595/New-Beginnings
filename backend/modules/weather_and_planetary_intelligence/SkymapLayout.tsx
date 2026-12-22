import React, { useState } from 'react';
const SkymapLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex min-h-screen w-full bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 overflow-hidden border-r border-slate-800 bg-slate-900 flex flex-col`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Navigation
          </h2>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Star Map
          </button>
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Planets
          </button>
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            Exoplanets
          </button>
          <button
            onClick={() => {}}
            className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
          >
            ISS Tracker
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col">
        {/* Header */}
        <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm sticky top-0 z-50">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="p-2 rounded-md hover:bg-slate-800 transition-colors"
              >
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="3" y1="12" x2="21" y2="12" />
                  <line x1="3" y1="18" x2="21" y2="18" />
                </svg>
              </button>
              <h1 className="text-xl font-bold tracking-tight">
                Planetary & Star Map
              </h1>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-xs text-slate-500">Deep Sky Explorer</span>
            </div>
          </div>
        </header>

        {/* Page Content Area */}
        <main className="flex-1 max-w-7xl mx-auto w-full px-6 py-6">
          <section id="skymap-content" className="w-full min-h-[600px]">
            {/* Feature components mount here */}
          </section>
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-800 bg-slate-900/60 px-6 py-3">
          <div className="max-w-7xl mx-auto flex items-center justify-between text-xs text-slate-500">
            <span>Data sources: ESA Gaia DR3 · NASA SkyView · NASA Exoplanet Archive</span>
            <span>Coordinates: Equatorial (RA/Dec)</span>
          </div>
        </footer>
      </div>
    </div>
  );
};
export default SkymapLayout;