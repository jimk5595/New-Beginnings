import React, { useState } from 'react';



const AilabmodelcomparisonNav: React.FC = () => {
  const [activeSection, setActiveSection] = useState<string>('Model Comparison');

  const sections = [
    { id: 'Model Comparison', icon: <BarChart2 size={16} /> },
    { id: 'Persona Debate', icon: <Users size={16} /> },
    { id: 'What-If Scenario', icon: <SlidersHorizontal size={16} /> },
    { id: 'Pattern Studio', icon: <Network size={16} /> },
  ];

  return (
    <nav className="flex items-center gap-1 px-4 py-2 bg-slate-900/80 border-b border-slate-700/50">
      {(Array.isArray(sections) ? sections : []).map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
            activeSection === section.id
              ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
          }`}
        >
          {section.icon}
          {section.id}
        </button>
      ))}
    </nav>
  );
};
export default AilabmodelcomparisonNav;