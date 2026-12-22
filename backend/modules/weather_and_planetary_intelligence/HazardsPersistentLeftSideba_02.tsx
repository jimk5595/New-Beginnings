import React, { useEffect, useState } from 'react';
const HazardsPersistentLeftSideba_02:  React.FC = () => {
  const [activePage, setActivePage] = useState('hazards');
  const [alertCount, setAlertCount] = useState(0);
  const [threats, setThreats] = useState<{ earthquakes: number; storms: number; wildfires: number; floods: number; volcanoes: number }>({ earthquakes: 0, storms: 0, wildfires: 0, floods: 0, volcanoes: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchHazards = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
        if (res.ok) {
          const data = await res.json();
          setThreats({
            earthquakes: data.earthquake_count ?? 0,
            storms: data.storm_count ?? 0,
            wildfires: data.wildfire_count ?? 0,
            floods: data.flood_count ?? 0,
            volcanoes: data.volcano_count ?? 0
          });
          const total = (data.earthquake_count ?? 0) + (data.storm_count ?? 0) + (data.wildfire_count ?? 0) + (data.flood_count ?? 0) + (data.volcano_count ?? 0);
          setAlertCount(total);
        }
      } catch { /* degraded */ }
      finally { setLoading(false); }
    };
    fetchHazards();
    const interval = setInterval(fetchHazards, 120000);
    return () => clearInterval(interval);
  }, []);

  const navItems = [
    { id: 'weather', label: 'Weather', icon: <Sun size={20} /> },
    { id: 'globalmap', label: 'Global Map', icon: <Globe2 size={20} /> },
    { id: 'ocean', label: 'Ocean', icon: <Waves size={20} /> },
    { id: 'seismic', label: 'Seismic', icon: <Activity size={20} /> },
    { id: 'space', label: 'Space Weather', icon: <Radio size={20} /> },
    { id: 'skymap', label: 'Sky Map', icon: <Star size={20} /> },
    { id: 'hazards', label: 'Hazards', icon: <AlertTriangle size={20} />, hasBadge: true },
    { id: 'ailab', label: 'AI Lab', icon: <Beaker size={20} /> }
  ];

  return (
    <nav style={{ width: '72px', minHeight: '100vh', backgroundColor: '#0f172a', borderRight: '1px solid #1e293b', display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '1rem 0', gap: '0.25rem', position: 'fixed', left: 0, top: 0, zIndex: 1000, overflowY: 'auto' }}>
      <div style={{ marginBottom: '1rem', padding: '0.5rem', color: '#f59e0b' }}>
        <Shield size={24} />
      </div>
      {navItems.map((item) => {
        const isActive = activePage === item.id;
        return (
          <button
            key={item.id}
            onClick={() => setActivePage(item.id)}
            title={item.label}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              width: '60px',
              height: '56px',
              borderRadius: '8px',
              border: 'none',
              cursor: 'pointer',
              backgroundColor: isActive ? '#1e40af' : 'transparent',
              color: isActive ? '#ffffff' : '#94a3b8',
              transition: 'all 0.2s ease',
              position: 'relative',
              gap: '2px'
            }}
          >
            {item.icon}
            <span style={{ fontSize: '9px', fontWeight: 600, letterSpacing: '0.02em' }}>{item.label}</span>
            {item.hasBadge && alertCount > 0 && (
              <span style={{
                position: 'absolute',
                top: '4px',
                right: '8px',
                backgroundColor: '#ef4444',
                color: '#fff',
                fontSize: '9px',
                fontWeight: 700,
                borderRadius: '50%',
                minWidth: '16px',
                height: '16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                lineHeight: 1
              }}>
                {alertCount > 99 ? '99+' : alertCount}
              </span>
            )}
          </button>
        );
      })}
      {loading && (
        <div style={{ marginTop: 'auto', padding: '0.5rem' }}>
          <Loader2 size={14} style={{ color: '#64748b', animation: 'spin 1s linear infinite' }} />
        </div>
      )}
    </nav>
  );
};
export default HazardsPersistentLeftSideba_02;