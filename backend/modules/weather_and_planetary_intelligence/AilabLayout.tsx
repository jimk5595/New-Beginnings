import React, { useState } from 'react';
const AilabLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex w-full min-h-screen bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-lg font-semibold text-blue-400">AI Lab</h2>
          <p className="text-xs text-slate-500 mt-1">Intelligence Modules</p>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {["Model Comparison", "Persona Debate", "Pattern Studio", "Scenario Builder"].map(
            (item) => (
              <button
                key={item}
                onClick={() => {}}
                className="w-full text-left px-3 py-2 rounded-md text-sm text-slate-300 hover:bg-slate-800 hover:text-white transition-colors"
              >
                {item}
              </button>
            )
          )}
        </nav>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header */}
        <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-md hover:bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              ☰
            </button>
            <div>
              <h1 className="text-xl font-bold text-white">AI Lab</h1>
              <p className="text-sm text-slate-400">
                Multi-domain intelligence synthesis and analysis
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-900/50 text-emerald-400 border border-emerald-800">
              ● System Online
            </span>
          </div>
        </header>

        {/* Feature Insertion Area */}
        <main className="flex-1 p-6 overflow-y-auto">
          <section id="ailab-content-root" className="w-full h-full">
            {/* Features are injected here by the assembly pipeline */}
          </section>
        </main>
      </div>
    </div>
  );
};
export default AilabLayout;