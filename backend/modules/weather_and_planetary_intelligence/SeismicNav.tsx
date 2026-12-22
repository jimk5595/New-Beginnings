import React, { useState } from 'react';
const SeismicNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState('activity-summary');

  const sections = [
    { id: 'activity-summary', label: 'Activity Summary', icon: '📊' },
    { id: 'seismic-map', label: 'Seismic Map', icon: '🗺️' },
    { id: 'live-feed', label: 'Live Feed', icon: '📡' },
    { id: 'volcanic-status', label: 'Volcanic Status', icon: '🌋' },
    { id: 'precursor-detection', label: 'Precursor Detection', icon: '🔍' },
    { id: 'risk-narrative', label: 'Risk Narrative', icon: '🤖' }
  ];

  return (
    <nav className="flex flex-col space-y-1 p-2 bg-gray-900 border-r border-gray-700">
      {sections.map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`flex items-center space-x-2 px-3 py-2 rounded text-sm transition-colors ${
            activeSection === section.id
              ? 'bg-blue-600 text-white'
              : 'text-gray-300 hover:bg-gray-800 hover:text-white'
          }`}
        >
          <span className="text-lg">{section.icon}</span>
          <span>{section.label}</span>
        </button>
      ))}
    </nav>
  );
};
export default SeismicNav;