import React, { useEffect, useState } from 'react';
const AilabPersistentLeftSideba_02:  React.FC = () => {
  const [activePage, setActivePage] = useState<string>('ailab');
  const [hazardCount, setHazardCount] = useState<number>(0);
  const [collapsed, setCollapsed] = useState<boolean>(false);

  const navItems = [
    { id: 'weather', label: 'Weather', icon: (active: boolean) => <Sun size={20} className={active ? 'text-amber-400' : 'text-slate-400'} /> },
    { id: 'globalmap', label: 'Global Map', icon: (active: boolean) => <Globe2 size={20} className={active ? 'text-blue-400' : 'text-slate-400'} /> },
    { id: 'ocean', label: 'Ocean', icon: (active: boolean) => <Waves size={20} className={active ? 'text-cyan-400' : 'text-slate-400'} /> },
    { id: 'seismic', label: 'Seismic', icon: (active: boolean) => <Activity size={20} className={active ? 'text-orange-400' : 'text-slate-400'} /> },
    { id: 'space', label: 'Space Weather', icon: (active: boolean) => <Radio size={20} className={active ? 'text-purple-400' : 'text-slate-400'} /> },
    { id: 'skymap', label: 'Sky Map', icon: (active: boolean) => <Star size={20} className={active ? 'text-yellow-300' : 'text-slate-400'} /> },
    { id: 'hazards', label: 'Hazards', icon: (active: boolean) => <AlertTriangle size={20} className={active ? 'text-red-400' : 'text-slate-400'} />, hasBadge: true },
    { id: 'ailab', label: 'AI Lab', icon: (active: boolean) => <Beaker size={20} className={active ? 'text-emerald-400' : 'text-slate-400'} /> },
  ];

  useEffect(() => {
    let cancelled = false;
    const fetchHazards = async () => {
      try {
        const res = await fetch('/api/weather_and_planetary_intelligence/hazards/summary');
        if (res.ok && !cancelled) {
          const data = await res.json();
          const total = (data?.earthquake_count ?? 0) + (data?.storm_count ?? 0) + (data?.wildfire_count ?? 0) + (data?.flood_count ?? 0) + (data?.volcano_count ?? 0);
          setHazardCount(total);
        }
      } catch {
        // silently fail — badge stays at 0
      }
    };
    fetchHazards();
    const interval = setInterval(fetchHazards, 120000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  return (
    <nav
      style={{
        width: collapsed ? '64px' : '220px',
        minHeight: '100vh',
        transition: 'width 0.2s ease',
        background: 'linear-gradient(180deg, #0f172a 0%, #1e293b 100%)',
        borderRight: '1px solid #334155',
        display: 'flex',
        flexDirection: 'column',
        flexShrink: 0,
        zIndex: 100,
        position: 'relative',
      }}
    >
      {/* Header */}
      <div style={{ padding: collapsed ? '16px 8px' : '16px 16px', borderBottom: '1px solid #334155', display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between' }}>
        {!collapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '28px', height: '28px', borderRadius: '6px', background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Gauge size={16} color="#fff" />
            </div>
            <span style={{ fontSize: '14px', fontWeight: 700, color: '#f1f5f9', letterSpacing: '0.5px' }}>NEXUS</span>
          </div>
        )}
        <button
          onClick={() => setCollapsed(prev => !prev)}
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '4px', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
          {collapsed ? <ChevronRight size={16} color="#94a3b8" /> : <ChevronLeft size={16} color="#94a3b8" />}
        </button>
      </div>

      {/* Navigation Items */}
      <div style={{ flex: 1, padding: collapsed ? '12px 4px' : '12px 8px', display: 'flex', flexDirection: 'column', gap: '2px', overflowY: 'auto' }}>
        {(Array.isArray(navItems) ? navItems : []).map((item) => {
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActivePage(item.id)}
              title={collapsed ? item.label : undefined}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: collapsed ? 0 : '12px',
                justifyContent: collapsed ? 'center' : 'flex-start',
                padding: collapsed ? '10px 8px' : '10px 12px',
                borderRadius: '8px',
                border: 'none',
                cursor: 'pointer',
                background: isActive ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
                transition: 'all 0.15s ease',
                position: 'relative',
                outline: isActive ? '1px solid rgba(59, 130, 246, 0.3)' : 'none',
              }}
            >
              {/* Active indicator bar */}
              {isActive && (
                <div style={{
                  position: 'absolute',
                  left: 0,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  width: '3px',
                  height: '60%',
                  borderRadius: '0 3px 3px 0',
                  background: '#3b82f6',
                }} />
              )}
              {item.icon(isActive)}
              {!collapsed && (
                <span style={{
                  fontSize: '13px',
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? '#f1f5f9' : '#94a3b8',
                  whiteSpace: 'nowrap',
                }}>
                  {item.label}
                </span>
              )}
              {/* Hazard alert badge */}
              {item.hasBadge && hazardCount > 0 && (
                <span style={{
                  position: 'absolute',
                  top: collapsed ? '4px' : '8px',
                  right: collapsed ? '4px' : '12px',
                  minWidth: '18px',
                  height: '18px',
                  borderRadius: '9px',
                  background: '#ef4444',
                  color: '#fff',
                  fontSize: '10px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0 4px',
                  boxShadow: '0 0 6px rgba(239, 68, 68, 0.5)',
                  animation: 'pulse 2s infinite',
                }}>
                  {hazardCount > 99 ? '99+' : hazardCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Footer status */}
      <div style={{ padding: collapsed ? '12px 4px' : '12px 16px', borderTop: '1px solid #334155' }}>
        {!collapsed ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 4px rgba(34, 197, 94, 0.5)' }} />
            <span style={{ fontSize: '11px', color: '#64748b' }}>Systems Online</span>
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <div style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#22c55e', boxShadow: '0 0 4px rgba(34, 197, 94, 0.5)' }} />
          </div>
        )}
      </div>
    </nav>
  );
};
export default AilabPersistentLeftSideba_02;