import React, { useState } from 'react';



const SeismicvolcanicNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState('activity-summary');

  const sections = [
    { id: 'activity-summary', label: 'Activity Summary', icon: <BarChart2 size={16} /> },
    { id: 'seismic-map', label: 'Seismic Map', icon: <Globe2 size={16} /> },
    { id: 'live-feed', label: 'Live Feed', icon: <SignalMedium size={16} /> },
    { id: 'volcanic-status', label: 'Volcanic Status', icon: <Flame size={16} /> },
    { id: 'precursor-detection', label: 'Precursor Detection', icon: <Activity size={16} /> },
    { id: 'risk-narrative', label: 'Risk Narrative', icon: <Beaker size={16} /> }
  ];

  return (
    <nav className="flex items-center gap-1 px-4 py-2 bg-slate-900/80 border-b border-slate-700/50 overflow-x-auto">
      {(Array.isArray(sections) ? sections : []).map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors duration-200 ${
            activeSection === section.id
              ? 'bg-blue-600/20 text-blue-400 border border-blue-500/40'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60 border border-transparent'
          }`}
        >
          {section.icon}
          <span>{section.label}</span>
        </button>
      ))}
    </nav>
  );
};
export default SeismicvolcanicNav;