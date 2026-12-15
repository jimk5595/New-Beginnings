import React, { useCallback, useEffect, useState } from 'react';



const OceanicIntelligenceSpecialSectio_04:  React.FC = () => {
  const [climateData, setClimateData] = useState<any>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedIndex, setExpandedIndex] = useState<string | null>('enso');

  const fetchClimateSignals = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ocean/climate-signals');
      if (res.ok) {
        const data = await res.json();
        setClimateData(data);
      } else {
        setError('Climate signal telemetry temporarily unavailable.');
      }
    } catch (e) {
      setError('Unable to reach climate analysis service.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchClimateSignals();
    const timer = setTimeout(() => {
      setLoading(false);
      setError((prev) => prev ?? 'Climate signal request timed out. Retry below.');
    }, 10000);
    return () => clearTimeout(timer);
  }, [fetchClimateSignals]);

  const ensoLabel: string = climateData?.enso_status ?? '';
  const ensoLower = ensoLabel.toLowerCase();
  const ensoTone = ensoLower.includes('niño') || ensoLower.includes('nino')
    ? { border: '#f97316', bg: 'rgba(249,115,22,0.12)', text: '#fb923c' }
    : ensoLower.includes('niña') || ensoLower.includes('nina')
      ? { border: '#38bdf8', bg: 'rgba(56,189,248,0.12)', text: '#7dd3fc' }
      : { border: '#34d399', bg: 'rgba(52,211,153,0.12)', text: '#6ee7b7' };

  const oniValue = typeof climateData?.oni_index === 'number' ? climateData.oni_index : null;
  const pdoValue = typeof climateData?.pdo_index === 'number' ? climateData.pdo_index : null;
  const amoValue = typeof climateData?.amo_index === 'number' ? climateData.amo_index : null;

  const phaseOf = (v: number | null): { label: string; color: string } => {
    if (v === null) return { label: 'Awaiting telemetry', color: '#64748b' };
    if (v > 0.25) return { label: 'Warm Phase', color: '#fb923c' };
    if (v < -0.25) return { label: 'Cool Phase', color: '#7dd3fc' };
    return { label: 'Neutral Phase', color: '#6ee7b7' };
  };

  const pdoPhase = phaseOf(pdoValue);
  const amoPhase = phaseOf(amoValue);

  const indices: Array<{ key: string; name: string; abbr: string; value: number | null; phase: { label: string; color: string }; desc: string }> = [
    {
      key: 'enso',
      name: 'El Niño–Southern Oscillation',
      abbr: 'ENSO',
      value: oniValue,
      phase: { label: ensoLabel || 'Awaiting telemetry', color: ensoTone.text },
      desc: climateData?.enso_explanation ?? ''
    },
    {
      key: 'pdo',
      name: 'Pacific Decadal Oscillation',
      abbr: 'PDO',
      value: pdoValue,
      phase: pdoPhase,
      desc: climateData?.pdo_explanation ?? ''
    },
    {
      key: 'amo',
      name: 'Atlantic Multidecadal Oscillation',
      abbr: 'AMO',
      value: amoValue,
      phase: amoPhase,
      desc: climateData?.amo_explanation ?? ''
    }
  ];

  const impacts: string[] = Array.isArray(climateData?.global_impacts) ? climateData.global_impacts : [];
  const sstAnomaly = typeof climateData?.nino34_sst_anomaly === 'number' ? climateData.nino34_sst_anomaly : null;

  return (
    <div className="w-full rounded-xl border border-slate-800 bg-slate-900/70 p-5" style={{ overflow: 'visible' }}>
      <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-lg" style={{ background: 'rgba(56,189,248,0.12)' }}>
            <Waves size={20} style={{ color: '#38bdf8' }} />
          </div>
          <div>
            <h3 className="text-slate-100 font-semibold text-base tracking-wide">Climate Signals</h3>
            <p className="text-xs text-slate-500">ENSO · PDO · AMO — live ocean oscillation intelligence</p>
          </div>
        </div>
        <button
          onClick={fetchClimateSignals}
          className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-slate-700 text-slate-300 hover:border-sky-500 hover:text-sky-300 transition-colors"
        >
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      {loading && !climateData && (
        <div className="flex items-center gap-3 py-8 justify-center text-slate-400 text-sm">
          <Loader2 size={18} className="animate-spin" />
          Acquiring climate oscillation telemetry...
        </div>
      )}

      {!loading && error && !climateData && (
        <div className="rounded-lg border border-amber-700/50 bg-amber-900/20 p-4 text-sm text-amber-300 flex items-center justify-between gap-3 flex-wrap">
          <span className="flex items-center gap-2"><AlertTriangle size={16} />{error}</span>
          <button onClick={fetchClimateSignals} className="px-3 py-1 rounded border border-amber-600 text-amber-200 hover:bg-amber-800/40 text-xs">Retry</button>
        </div>
      )}

      {climateData && (
        <>
          <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
            {indices.map((idx) => (
              <button
                key={idx.key}
                onClick={() => setExpandedIndex(expandedIndex === idx.key ? null : idx.key)}
                className="text-left rounded-lg border p-4 transition-colors"
                style={{
                  borderColor: expandedIndex === idx.key ? (idx.key === 'enso' ? ensoTone.border : '#334155') : '#1e293b',
                  background: idx.key === 'enso' ? ensoTone.bg : 'rgba(15,23,42,0.6)'
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[11px] uppercase tracking-widest text-slate-500">{idx.abbr}</span>
                  {expandedIndex === idx.key ? <ChevronUp size={14} className="text-slate-500" /> : <ChevronDown size={14} className="text-slate-500" />}
                </div>
                <div className="text-sm font-semibold mb-1" style={{ color: idx.phase.color }}>{idx.phase.label}</div>
                <div className="text-2xl font-bold text-slate-100 tabular-nums">
                  {typeof idx.value === 'number' ? (idx.value > 0 ? '+' : '') + idx.value.toFixed(2) : '--'}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{idx.name}</div>
              </button>
            ))}
          </div>

          {indices.filter((i) => i.key === expandedIndex).map((idx) => (
            <div key={idx.key + '-detail'} className="mt-3 rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <div className="flex items-center gap-2 mb-2">
                <Globe2 size={15} style={{ color: idx.phase.color }} />
                <span className="text-sm font-medium text-slate-200">{idx.name} — Plain English</span>
              </div>
              <p className="text-sm text-slate-400 leading-relaxed">
                {idx.desc || `${idx.name} is currently in ${idx.phase.label.toLowerCase()}. Detailed narrative pending next synthesis cycle.`}
              </p>
              {idx.key === 'enso' && sstAnomaly !== null && (
                <div className="mt-3 flex items-center gap-2 text-xs text-slate-500">
                  <Thermometer size={13} style={{ color: sstAnomaly >= 0 ? '#fb923c' : '#7dd3fc' }} />
                  Niño 3.4 region SST anomaly: <span className="font-semibold tabular-nums" style={{ color: sstAnomaly >= 0 ? '#fb923c' : '#7dd3fc' }}>{(sstAnomaly > 0 ? '+' : '') + sstAnomaly.toFixed(2)}°C</span> vs. long-term mean
                </div>
              )}
            </div>
          ))}

          <div className="mt-4 rounded-lg border border-slate-800 bg-slate-950/60 p-4">
            <div className="flex items-center gap-2 mb-3">
              <Activity size={15} style={{ color: '#38bdf8' }} />
              <span className="text-sm font-medium text-slate-200">How Current Ocean Conditions Are Shaping Global Weather</span>
            </div>
            {impacts.length > 0 ? (
              <ul className="space-y-2">
                {impacts.map((impact, i) => (
                  <li key={i} className="flex items-start gap-2 text-sm text-slate-400 leading-relaxed">
                    <span className="mt-1.5 w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: '#38bdf8' }} />
                    {impact}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">Global impact synthesis will populate on the next analysis cycle.</p>
            )}
            {climateData.synthesis && (
              <p className="mt-3 pt-3 border-t border-slate-800 text-sm text-slate-300 leading-relaxed">{climateData.synthesis}</p>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between text-[11px] text-slate-600 flex-wrap gap-1">
            <span>Sources: NOAA CPC ONI · PDO/AMO index telemetry · Marin Kai synthesis</span>
            {climateData.timestamp && <span>Last updated: {climateData.timestamp}</span>}
          </div>
        </>
      )}
    </div>
  );
};
export default OceanicIntelligenceSpecialSectio_04;