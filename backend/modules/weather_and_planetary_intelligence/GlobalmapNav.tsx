import React, { useState } from 'react';
const GlobalmapNav: React.FC = () => {
  const [activeSection, setActiveSection] = React.useState<string>('weather');

  const sections = [
    { id: 'weather', label: 'Weather', icon: '☀️' },
    { id: 'radar', label: 'Radar', icon: '🌧️' },
    { id: 'ocean', label: 'Ocean', icon: '🌊' },
    { id: 'seismic', label: 'Seismic', icon: '🌍' },
    { id: 'space', label: 'Space Weather', icon: '🛰️' },
    { id: 'hazards', label: 'Hazards', icon: '⚠️' },
    { id: 'star-map', label: 'Star Map', icon: '✨' },
    { id: 'ai-lab', label: 'AI Lab', icon: '🧪' },
  ];

  return (
    <nav className="flex flex-col w-16 md:w-56 bg-gray-900 border-r border-gray-700 h-full overflow-y-auto">
      <div className="p-3 border-b border-gray-700">
        <h2 className="text-sm font-bold text-blue-400 tracking-wide hidden md:block">
          Global Intelligence
        </h2>
        <span className="text-lg md:hidden">🌐</span>
      </div>
      <ul className="flex flex-col gap-1 p-2 flex-1">
        {(Array.isArray(sections) ? sections : []).map((section) => (
          <li key={section.id}>
            <button
              onClick={() => setActiveSection(section.id)}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-left transition-colors ${
                activeSection === section.id
                  ? 'bg-blue-600 text-white font-semibold'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`}
            >
              <span className="text-base shrink-0">{section.icon}</span>
              <span className="text-sm hidden md:inline truncate">{section.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="p-3 border-t border-gray-700 text-xs text-gray-500 hidden md:block">
        <span>v1.0 — Live</span>
      </div>
    </nav>
  );
};
export default GlobalmapNav;