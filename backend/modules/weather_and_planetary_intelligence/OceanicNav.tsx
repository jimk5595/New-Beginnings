import React, { useState } from 'react';
const OceanicNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState('conditions');

  const navItems = [
    { id: 'conditions', label: 'Ocean Conditions', icon: '🌊' },
    { id: 'map', label: 'Ocean Map', icon: '🗺️' },
    { id: 'forecast', label: 'Extended Forecast', icon: '📅' },
    { id: 'climate', label: 'Climate Signals', icon: '🌡️' },
    { id: 'briefing', label: 'Ocean Briefing', icon: '🤖' }
  ];

  return (
    <nav className="flex flex-col space-y-2 p-4 bg-slate-900 border-r border-slate-700 h-full">
      <div className="text-cyan-400 font-bold text-lg mb-4 px-2">
        Oceanic Intelligence
      </div>
      {navItems.map((item) => (
        <button
          key={item.id}
          onClick={() => setActiveSection(item.id)}
          className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-all ${
            activeSection === item.id
              ? 'bg-cyan-600 text-white shadow-lg'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-cyan-400'
          }`}
        >
          <span className="text-xl">{item.icon}</span>
          <span className="font-medium">{item.label}</span>
        </button>
      ))}
    </nav>
  );
};
export default OceanicNav;