import React, { useState } from 'react';
const AilabNav: React.FC = () => {
  const [activeSection, setActiveSection] = React.useState<string>('model-compare');

  const sections = [
    { id: 'model-compare', label: 'Model Comparison', icon: '📊' },
    { id: 'persona-debate', label: 'Persona Debate', icon: '💬' },
    { id: 'pattern-studio', label: 'Pattern Studio', icon: '🔮' },
    { id: 'scenario-builder', label: 'Scenario Builder', icon: '⚙️' },
    { id: 'quick-explain', label: 'Quick Explain', icon: '💡' },
  ];

  return (
    <nav style={{
      display: 'flex',
      flexDirection: 'column',
      gap: '0.5rem',
      padding: '1rem',
      backgroundColor: '#1e293b',
      borderRadius: '8px',
      minWidth: '220px'
    }}>
      {sections.map((section) => (
        <button
          key={section.id}
          onClick={() => setActiveSection(section.id)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.75rem',
            padding: '0.75rem 1rem',
            backgroundColor: activeSection === section.id ? '#3b82f6' : 'transparent',
            color: activeSection === section.id ? '#ffffff' : '#94a3b8',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '0.9rem',
            fontWeight: activeSection === section.id ? 600 : 400,
            transition: 'all 0.2s ease',
            textAlign: 'left',
            width: '100%'
          }}
          onMouseEnter={(e) => {
            if (activeSection !== section.id) {
              e.currentTarget.style.backgroundColor = '#334155';
              e.currentTarget.style.color = '#e2e8f0';
            }
          }}
          onMouseLeave={(e) => {
            if (activeSection !== section.id) {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.color = '#94a3b8';
            }
          }}
        >
          <span style={{ fontSize: '1.2rem' }}>{section.icon}</span>
          <span>{section.label}</span>
        </button>
      ))}
    </nav>
  );
};
export default AilabNav;