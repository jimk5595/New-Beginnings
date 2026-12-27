import React, { useState } from 'react';



const OceanicintelligenceNav: React.FC = () => {
  const [activeSection, setActiveSection] = React.useState('conditions');

  const sections = [
    { id: 'conditions', label: 'Ocean Conditions', icon: '🌊' },
    { id: 'map', label: 'Ocean Map', icon: '🗺️' },
    { id: 'forecast', label: 'Extended Forecast', icon: '📅' },
    { id: 'climate', label: 'Climate Signals', icon: '🌡️' },
    { id: 'briefing', label: 'Ocean Briefing', icon: '🤖' },
  ];

  return (
    <nav className="flex items-center gap-1 px-4 py-2 bg-slate-900/80 border-b border-slate-700/50 overflow-x-auto">
      {(Array.isArray(sections) ? sections : []).map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
            activeSection === section.id
              ? 'bg-cyan-600/20 text-cyan-300 border border-cyan-500/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
          }`}
        >
          <span>{section.icon}</span>
          <span>{section.label}</span>
        </button>
      ))}
    </nav>
  );
};
export default OceanicintelligenceNav;