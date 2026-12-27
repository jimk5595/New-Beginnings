import React, { useState } from 'react';



const GlobalrealtimemapNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('weather');

  const sections = [
    { id: 'weather', label: 'Weather & Radar', icon: '🌤️' },
    { id: 'earth-systems', label: 'Earth Systems', icon: '🔥' },
    { id: 'ocean', label: 'Ocean Layers', icon: '🌊' },
    { id: 'hazards', label: 'Hazards', icon: '⚠️' },
    { id: 'space', label: 'Space Weather', icon: '🛰️' },
    { id: 'ai-explain', label: 'AI Map Explain', icon: '🤖' }
  ];

  return (
    <nav className="flex items-center gap-2 p-3 bg-slate-900 border-b border-slate-700 overflow-x-auto">
      {sections?.map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors ${
            activeSection === section.id
              ? 'bg-blue-600 text-white shadow-md'
              : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white'
          }`}
        >
          <span className="mr-2">{section.icon}</span>
          {section.label}
        </button>
      ))}
    </nav>
  );
};
export default GlobalrealtimemapNav;