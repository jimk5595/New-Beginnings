import React, { useState } from 'react';
const SpaceweatherNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('current');

  const navItems = [
    { id: 'current', label: 'Current Conditions', icon: '🛰️' },
    { id: 'solar-flares', label: 'Solar Flares', icon: '☀️' },
    { id: 'geomagnetic', label: 'Geomagnetic Activity', icon: '🧲' },
    { id: 'radiation', label: 'Radiation Belts', icon: '⚡' },
    { id: 'aurora', label: 'Aurora Forecast', icon: '🌌' },
    { id: 'ionosphere', label: 'Ionosphere Monitor', icon: '📡' },
    { id: 'historical', label: 'Historical Data', icon: '📊' }
  ];

  return (
    <nav className="flex flex-col w-64 bg-slate-900 border-r border-slate-700 h-full">
      <div className="p-4 border-b border-slate-700">
        <h2 className="text-xl font-bold text-white">Space Weather</h2>
        <p className="text-xs text-slate-400 mt-1">Real-time monitoring</p>
      </div>
      
      <div className="flex-1 overflow-y-auto py-2">
        {Array.isArray(navItems) ? navItems.map((item) => (
          <button
            key={item.id}
            onClick={() => setActiveSection(item.id)}
            className={`w-full text-left px-4 py-3 flex items-center gap-3 transition-colors ${
              activeSection === item.id
                ? 'bg-blue-600 text-white border-l-4 border-blue-400'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <span className="text-lg">{item.icon}</span>
            <span className="text-sm font-medium">{item.label}</span>
          </button>
        )) : null}
      </div>

      <div className="p-4 border-t border-slate-700">
        <div className="text-xs text-slate-500">
          <div>Last update: {new Date().toLocaleTimeString()}</div>
          <div className="mt-1">NOAA SWPC Active</div>
        </div>
      </div>
    </nav>
  );
};
export default SpaceweatherNav;