import React, { useState } from 'react';
const WeatherLayout: React.FC = () => {
  const [sidebarOpen, setSidebarOpen] = useState(true);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-slate-950 text-slate-100">
      {/* Sidebar */}
      <aside
        className={`${
          sidebarOpen ? "w-64" : "w-0"
        } transition-all duration-300 bg-slate-900 border-r border-slate-800 flex flex-col overflow-hidden`}
      >
        <div className="p-4 border-b border-slate-800">
          <h2 className="text-lg font-semibold text-white">Navigation</h2>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <button
            onClick={() => setSidebarOpen(false)}
            className="w-full text-left px-3 py-2 rounded-md bg-slate-800 hover:bg-slate-700 text-sm"
          >
            Close Sidebar
          </button>
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col overflow-y-auto">
        {/* Header */}
        <header className="sticky top-0 z-10 bg-slate-900/80 backdrop-blur border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-2 rounded-md bg-slate-800 hover:bg-slate-700"
              >
                ☰
              </button>
            )}
            <h1 className="text-xl font-bold text-white">Weather</h1>
          </div>
        </header>

        {/* Feature Insertion Area */}
        <section className="flex-1 p-6">
          <div id="weather-features-root" className="w-full min-h-[calc(100vh-120px)]">
            {/* Features will be injected here */}
          </div>
        </section>
      </main>
    </div>
  );
};
export default WeatherLayout;