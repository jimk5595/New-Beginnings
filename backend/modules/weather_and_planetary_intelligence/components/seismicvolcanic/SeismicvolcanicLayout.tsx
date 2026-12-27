import React, { useState } from 'react';



const SeismicvolcanicLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 overflow-hidden flex flex-col`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-sm font-semibold text-slate-400 uppercase tracking-wider">
            Navigation
          </h2>
        </div>
        <nav className="flex-1 p-2 space-y-1">
          <button className="w-full text-left px-3 py-2 rounded-md bg-slate-800 text-slate-100 text-sm font-medium">
            Seismic & Volcanic
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-200 text-sm">
            Precursor Analysis
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md text-slate-400 hover:bg-slate-800 hover:text-slate-200 text-sm">
            Hazard Summary
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-h-screen overflow-y-auto">
        {/* Header */}
        <header className="sticky top-0 z-50 bg-slate-900/80 backdrop-blur border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
              aria-label="Toggle sidebar"
            >
              <ChevronDown
                size={18}
                className={`transition-transform duration-300 ${
                  sidebarOpen ? "rotate-0" : "-rotate-90"
                }`}
              />
            </button>
            <div>
              <h1 className="text-xl font-bold text-slate-100">
                Seismic & Volcanic Intelligence
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Global earthquake monitoring, volcanic activity tracking, and
                cross-domain precursor analysis
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <Activity size={12} />
              Live Feed
            </span>
          </div>
        </header>

        {/* Page Content Area */}
        <section className="flex-1 p-6">
          <div id="seismic-volcanic-content" className="w-full">
            {/* Feature components will be inserted here */}
          </div>
        </section>
      </main>
    </div>
  );
};
export default SeismicvolcanicLayout;