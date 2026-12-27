import React, { useState } from 'react';



const WeatherLayout: React.FC = () => {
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
          <h2 className="text-lg font-semibold text-blue-400">Navigation</h2>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <button className="w-full text-left px-3 py-2 rounded-md bg-blue-600/20 text-blue-300 font-medium">
            Current Conditions
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400">
            Hourly Forecast
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400">
            14-Day Forecast
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400">
            Radar
          </button>
          <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-800 text-slate-400">
            Alerts
          </button>
        </nav>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-h-screen overflow-y-auto">
        {/* Header */}
        <header className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen((prev) => !prev)}
              className="p-2 rounded-md hover:bg-slate-800 text-slate-400"
              aria-label="Toggle sidebar"
            >
              ☰
            </button>
            <h1 className="text-xl font-bold tracking-tight">
              Weather & Atmosphere
            </h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-500">
              Powered by Multi-Model Ensemble Intelligence
            </span>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-6 space-y-6">
          {/* Hero / Current Conditions Slot */}
          <section id="weather-hero" className="w-full">
            {/* Current conditions component renders here */}
          </section>

          {/* Radar Map Slot */}
          <section id="weather-radar" className="w-full">
            {/* Radar component renders here */}
          </section>

          {/* Hourly Forecast Slot */}
          <section id="weather-hourly" className="w-full">
            {/* Hourly forecast strip renders here */}
          </section>

          {/* 14-Day Forecast Slot */}
          <section id="weather-daily" className="w-full">
            {/* Daily forecast cards render here */}
          </section>

          {/* Conditions Detail Grid Slot */}
          <section id="weather-conditions" className="w-full">
            {/* Pressure, UV, Visibility, AQI, Pollen tiles render here */}
          </section>
        </main>

        {/* Footer */}
        <footer className="border-t border-slate-800 px-6 py-3 text-center text-xs text-slate-600">
          Weather & Planetary Intelligence Module — Data sourced from OWM, Open-Meteo, and NOAA
        </footer>
      </div>
    </div>
  );
};
export default WeatherLayout;