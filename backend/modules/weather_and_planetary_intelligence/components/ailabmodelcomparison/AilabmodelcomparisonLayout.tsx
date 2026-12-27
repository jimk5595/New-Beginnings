import React, { useState } from 'react';



const AilabmodelcomparisonLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [activeTab, setActiveTab] = useState<string>('compare');

  const tabs = [
    { id: 'compare', label: 'Model Comparison' },
    { id: 'debate', label: 'Persona Debate' },
    { id: 'pattern', label: 'Pattern Studio' },
    { id: 'scenario', label: 'Scenario Builder' },
  ];

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? 'w-64' : 'w-16'
        } flex-shrink-0 border-r border-slate-800 bg-slate-900 transition-all duration-200 flex flex-col`}
      >
        <div className="flex items-center justify-between p-4 border-b border-slate-800">
          {sidebarOpen && (
            <h2 className="text-sm font-semibold text-blue-400 tracking-wide uppercase">
              AI Lab
            </h2>
          )}
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="p-1.5 rounded-md hover:bg-slate-800 text-slate-400 hover:text-slate-200 transition-colors"
            aria-label="Toggle sidebar"
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>
        </div>

        <nav className="flex-1 py-4 px-2 space-y-1">
          {(Array.isArray(tabs) ? tabs : []).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-blue-600/20 text-blue-400 border border-blue-500/30'
                  : 'text-slate-400 hover:bg-slate-800 hover:text-slate-200'
              }`}
            >
              {sidebarOpen ? tab.label : tab.label.charAt(0)}
            </button>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800">
          {sidebarOpen && (
            <div className="text-xs text-slate-500">
              <p>Multi-Model Ensemble</p>
              <p className="mt-1 text-slate-600">GFS · ECMWF · ICON · HRRR</p>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Header */}
        <header className="flex-shrink-0 border-b border-slate-800 bg-slate-900/80 backdrop-blur-sm px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight">
                Model Comparison &amp; Ensemble Analysis
              </h1>
              <p className="text-sm text-slate-400 mt-0.5">
                Cross-domain forecast divergence and precursor convergence intelligence
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                Live Telemetry
              </span>
              <span className="text-xs text-slate-500">
                {new Date().toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          </div>
        </header>

        {/* Tab Bar */}
        <div className="flex-shrink-0 border-b border-slate-800 bg-slate-900/50 px-6">
          <div className="flex gap-0">
            {(Array.isArray(tabs) ? tabs : []).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-4 py-3 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-slate-500 hover:text-slate-300 hover:border-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content */}
        <section className="flex-1 overflow-y-auto p-6">
          <div
            id="ailab-model-comparison-content"
            className="w-full min-h-[600px]"
          >
            {/* Feature components mount here via portal or direct injection */}
          </div>
        </section>

        {/* Footer Status Bar */}
        <footer className="flex-shrink-0 border-t border-slate-800 bg-slate-900/60 px-6 py-2 flex items-center justify-between text-xs text-slate-500">
          <span>Active Module: weather_and_planetary_intelligence</span>
          <span>AI Lab — Multi-Domain Convergence Engine</span>
        </footer>
      </main>
    </div>
  );
};
export default AilabmodelcomparisonLayout;