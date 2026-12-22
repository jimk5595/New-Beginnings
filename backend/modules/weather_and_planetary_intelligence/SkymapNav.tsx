import React, { useState } from 'react';
const SkymapNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('sky-view');

  const navItems = [
    { id: 'sky-view', label: 'Sky View', icon: '🌌' },
    { id: 'constellations', label: 'Constellations', icon: '⭐' },
    { id: 'planets', label: 'Planets', icon: '🪐' },
    { id: 'moon-phase', label: 'Moon Phase', icon: '🌙' },
    { id: 'iss-tracker', label: 'ISS Tracker', icon: '🛰️' },
    { id: 'star-charts', label: 'Star Charts', icon: '📊' },
    { id: 'observation-log', label: 'Observation Log', icon: '📝' }
  ];

  return (
    <nav className="flex flex-col w-64 bg-gray-900 border-r border-gray-700 h-full">
      <div className="p-4 border-b border-gray-700">
        <h2 className="text-xl font-bold text-white flex items-center gap-2">
          <span>🔭</span>
          <span>SkyMap</span>
        </h2>
      </div>
      
      <div className="flex-1 overflow-y-auto py-4">
        <ul className="space-y-1 px-2">
          {navItems.map((item) => (
            <li key={item.id}>
              <button
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-colors text-left ${
                  activeSection === item.id
                    ? 'bg-blue-600 text-white'
                    : 'text-gray-300 hover:bg-gray-800 hover:text-white'
                }`}
              >
                <span className="text-xl">{item.icon}</span>
                <span className="font-medium">{item.label}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      
      <div className="p-4 border-t border-gray-700">
        <div className="text-xs text-gray-500 text-center">
          <p>Qwen 7B Assistant Active</p>
        </div>
      </div>
    </nav>
  );
};
export default SkymapNav;