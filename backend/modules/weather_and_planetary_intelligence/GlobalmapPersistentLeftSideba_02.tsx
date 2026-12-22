import React, { useEffect, useState } from 'react';
const GlobalmapPersistentLeftSideba_02:  React.FC = () => {
  const [activeView, setActiveView] = useState<string>('global-map');
  const [hazardCount, setHazardCount] = useState<number>(0);
  const [collapsed, setCollapsed] = useState<boolean>(false);

  useEffect(() => {
    const fetchHazards = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
        if (res.ok) {
          const data = await res.json();
          const total = (data.earthquake_count || 0) + (data.storm_count || 0) + (data.wildfire_count || 0) + (data.flood_count || 0) + (data.volcano_count || 0);
          setHazardCount(total);
        }
      } catch {
        setHazardCount(0);
      }
    };
    fetchHazards();
    const interval = setInterval(fetchHazards, 120000);
    return () => clearInterval(interval);
  }, []);

  const navItems: Array<{ id: string; label: string; icon: React.ReactNode }> = [
    { id: 'weather', label: 'Weather', icon: <Sun size={20} /> },
    { id: 'global-map', label: 'Global Map', icon: <Globe2 size={20} /> },
    { id: 'ocean', label: 'Ocean', icon: <Waves size={20} /> },
    { id: 'seismic', label: 'Seismic', icon: <Activity size={20} /> },
    { id: 'space-weather', label: 'Space Weather', icon: <Orbit size={20} /> },
    { id: 'sky-map', label: 'Sky Map', icon: <Star size={20} /> },
    { id: 'hazards', label: 'Hazards', icon: <AlertTriangle size={20} /> },
    { id: 'ai-lab', label: 'AI Lab', icon: <Beaker size={20} /> },
  ];

  return (
    <nav
      style={{
        width: collapsed ? '64px' : '220px',
        minHeight: '100vh',
        background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
        display: 'flex',
        flexDirection: 'column',
        transition: 'width 0.2s ease',
        borderRight: '1px solid #334155',
        flexShrink: 0,
        zIndex: 1000,
      }}
    >
      <div
        style={{
          padding: collapsed ? '1rem 0.5rem' : '1rem',
          borderBottom: '1px solid #334155',
          display: 'flex',
          alignItems: 'center',
          justifyContent: collapsed ? 'center' : 'space-between',
        }}
      >
        {!collapsed && (
          <span style={{ color: '#e2e8f0', fontSize: '0.85rem', fontWeight: 700, letterSpacing: '0.05em' }}>
            🌍 GLOBAL MODELS
          </span>
        )}
        <button
          onClick={() => setCollapsed(prev => !prev)}
          style={{
            background: 'transparent',
            border: 'none',
            color: '#94a3b8',
            cursor: 'pointer',
            padding: '4px',
            display: 'flex',
            alignItems: 'center',
          }}
        >
          {collapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
        </button>
      </div>

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '2px', padding: '0.5rem' }}>
        {(Array.isArray(navItems) ? navItems : []).map((item) => {
          const isActive = activeView === item.id;
          const isHazards = item.id === 'hazards';
          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: collapsed ? 0 : '12px',
                justifyContent: collapsed ? 'center' : 'flex-start',
                padding: collapsed ? '10px 0' : '10px 14px',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                background: isActive ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                color: isActive ? '#60a5fa' : '#94a3b8',
                transition: 'all 0.15s ease',
                position: 'relative',
                width: '100%',
                textAlign: 'left',
              }}
              onMouseEnter={(e) => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(51, 65, 85, 0.5)';
                  (e.currentTarget as HTMLElement).style.color = '#e2e8f0';
                }
              }}
              onMouseLeave={(e) => {
                if (!isActive) {
                  (e.currentTarget as HTMLElement).style.background = 'transparent';
                  (e.currentTarget as HTMLElement).style.color = '#94a3b8';
                }
              }}
            >
              <span style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                {item.icon}
                {isHazards && hazardCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: '-6px',
                      right: '-8px',
                      background: '#ef4444',
                      color: '#fff',
                      fontSize: '0.6rem',
                      fontWeight: 700,
                      borderRadius: '50%',
                      width: '18px',
                      height: '18px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      lineHeight: 1,
                    }}
                  >
                    {hazardCount > 99 ? '99+' : hazardCount}
                  </span>
                )}
              </span>
              {!collapsed && (
                <span style={{ fontSize: '0.82rem', fontWeight: isActive ? 600 : 400, whiteSpace: 'nowrap' }}>
                  {item.label}
                </span>
              )}
              {isActive && !collapsed && (
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: '50%',
                    transform: 'translateY(-50%)',
                    width: '3px',
                    height: '60%',
                    borderRadius: '0 3px 3px 0',
                    background: '#3b82f6',
                  }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div
        style={{
          padding: collapsed ? '0.75rem 0.5rem' : '0.75rem 1rem',
          borderTop: '1px solid #334155',
          textAlign: 'center',
        }}
      >
        {!collapsed ? (
          <span style={{ color: '#64748b', fontSize: '0.65rem' }}>
            FREE DATA SOURCES • LIVE
          </span>
        ) : (
          <div
            style={{
              width: '8px',
              height: '8px',
              borderRadius: '50%',
              background: '#22c55e',
              margin: '0 auto',
              boxShadow: '0 0 6px rgba(34,197,94,0.5)',
            }}
          />
        )}
      </div>
    </nav>
  );
};
export default GlobalmapPersistentLeftSideba_02;