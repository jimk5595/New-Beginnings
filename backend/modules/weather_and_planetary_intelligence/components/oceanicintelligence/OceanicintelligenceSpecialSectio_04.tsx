import React, { useCallback, useEffect, useState } from 'react';



const OceanicintelligenceSpecialSectio_04:  React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [climateData, setClimateData] = useState<any>(null);

  const fetchClimateData = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/weather_and_planetary_intelligence/ocean/climate_signals');
      if (res.ok) {
        const data = await res.json();
        setClimateData(data);
      } else {
        setError('Climate signal data temporarily unavailable.');
        setClimateData({});
      }
    } catch {
      setError('Failed to load climate signals.');
      setClimateData({});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchClimateData();
    const t = setTimeout(() => {
      setLoading(false);
      setError((prev) => prev || 'Climate telemetry timed out — retry.');
    }, 10000);
    return () => clearTimeout(t);
  }, [fetchClimateData]);

  if (loading) {
    return (
      <div className="w-full p-6">
        <div className="flex items-center gap-3 text-slate-400">
          <Activity size={20} className="animate-pulse" />
          <span>Loading Climate Signals...</span>
        </div>
      </div>
    );
  }

  if (error && !climateData) {
    return (
      <div className="w-full p-6">
        <div className="bg-red-900/20 border border-red-700 rounded-lg p-4 flex items-center justify-between">
          <span className="text-red-400">{error}</span>
          <button onClick={fetchClimateData} className="px-3 py-1 bg-red-700 text-white rounded hover:bg-red-600">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const enso = climateData?.enso || {};
  const pdo = climateData?.pdo || {};
  const amo = climateData?.amo || {};
  const globalImpact = climateData?.global_impact || '';
  const personaAnalysis = climateData?.persona_analysis || '';

  const getENSOColor = (phase: string) => {
    if (phase === 'El Niño') return 'text-orange-400';
    if (phase === 'La Niña') return 'text-cyan-400';
    return 'text-slate-300';
  };

  const getENSOBg = (phase: string) => {
    if (phase === 'El Niño') return 'bg-orange-500/10 border-orange-500/30';
    if (phase === 'La Niña') return 'bg-cyan-500/10 border-cyan-500/30';
    return 'bg-slate-800/50 border-slate-600/30';
  };

  const getIndexColor = (val: number) => {
    if (val > 1.5) return 'text-red-400';
    if (val > 0.5) return 'text-orange-400';
    if (val < -1.5) return 'text-blue-400';
    if (val < -0.5) return 'text-cyan-400';
    return 'text-green-400';
  };

  const renderGauge = (label: string, value: number, phase: string, description: string) => {
    const pct = Math.max(0, Math.min(100, ((value + 3) / 6) * 100));
    return (
      <div className={`rounded-lg border p-4 ${getENSOBg(phase)}`}>
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold text-slate-300">{label}</span>
          <span className={`text-lg font-bold ${getIndexColor(value)}`}>{typeof value === 'number' ? value.toFixed(2) : '--'}</span>
        </div>
        <div className="relative h-3 bg-slate-700 rounded-full overflow-hidden mb-2">
          <div className="absolute left-1/2 top-0 w-px h-full bg-slate-500" />
          <div
            className="absolute top-0 h-full rounded-full transition-all duration-500"
            style={{
              left: `${Math.min(pct, 50)}%`,
              width: `${Math.abs(pct - 50)}%`,
              backgroundColor: value >= 0 ? '#f97316' : '#06b6d4',
              marginLeft: value < 0 ? `-${Math.abs(pct - 50)}%` : undefined,
              transform: value < 0 ? `translateX(-${Math.abs(pct - 50)}%)` : undefined,
            }}
          />
          <div
            className="absolute top-0 h-full w-2 bg-white rounded-full shadow"
            style={{ left: `calc(${pct}% - 4px)` }}
          />
        </div>
        <div className="flex justify-between text-xs text-slate-500 mb-2">
          <span>-3</span>
          <span>0</span>
          <span>+3</span>
        </div>
        <div className={`text-sm font-medium ${getENSOColor(phase)}`}>{phase}</div>
        <p className="text-xs text-slate-400 mt-1 leading-relaxed">{description}</p>
      </div>
    );
  };

  return (
    <div className="w-full p-4 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={22} className="text-teal-400" />
          <h2 className="text-xl font-bold text-slate-100">Climate Signals</h2>
        </div>
        <button
          onClick={fetchClimateData}
          className="flex items-center gap-1 px-3 py-1.5 text-sm bg-slate-700 text-slate-300 rounded hover:bg-slate-600 transition-colors"
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="bg-yellow-900/20 border border-yellow-700/50 rounded-lg p-3 text-sm text-yellow-400">
          ⚠️ {error} — showing last available data.
        </div>
      )}

      {/* ENSO Section */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Waves size={18} className="text-cyan-400" />
          <h3 className="text-base font-semibold text-slate-200">ENSO Status (El Niño / La Niña)</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {renderGauge(
            'Niño 3.4 Index',
            typeof enso.nino34 === 'number' ? enso.nino34 : 0,
            enso.phase || 'Neutral',
            enso.description || 'No current assessment available.'
          )}
          {renderGauge(
            'Southern Oscillation Index',
            typeof enso.soi === 'number' ? enso.soi : 0,
            enso.soi_phase || 'Neutral',
            enso.soi_description || 'SOI measures the air pressure difference between Tahiti and Darwin.'
          )}
          <div className={`rounded-lg border p-4 ${getENSOBg(enso.phase || 'Neutral')}`}>
            <div className="text-sm font-semibold text-slate-300 mb-2">Current Phase</div>
            <div className={`text-2xl font-bold ${getENSOColor(enso.phase || 'Neutral')} mb-2`}>
              {enso.phase || 'Neutral'}
            </div>
            <div className="text-xs text-slate-400 space-y-1">
              <div>Status: {enso.status || 'Monitoring'}</div>
              <div>Duration: {enso.duration || 'N/A'}</div>
              <div>Confidence: {enso.confidence || 'Moderate'}</div>
            </div>
          </div>
        </div>
      </div>

      {/* PDO Section */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Compass size={18} className="text-indigo-400" />
          <h3 className="text-base font-semibold text-slate-200">Pacific Decadal Oscillation (PDO)</h3>
        </div>
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-400">PDO Index</span>
            <span className={`text-xl font-bold ${getIndexColor(typeof pdo.value === 'number' ? pdo.value : 0)}`}>
              {typeof pdo.value === 'number' ? pdo.value.toFixed(2) : '--'}
            </span>
          </div>
          <div className="flex items-center gap-3 mb-3">
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                pdo.phase === 'Warm' ? 'bg-orange-500/20 text-orange-400' :
                pdo.phase === 'Cool' ? 'bg-blue-500/20 text-blue-400' :
                'bg-slate-600/30 text-slate-400'
              }`}
            >
              {pdo.phase || 'Neutral'} Phase
            </span>
            <span className="text-xs text-slate-500">Updated: {pdo.updated || 'N/A'}</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            {pdo.description || 'The PDO is a long-term ocean fluctuation of the Pacific Ocean that warms and cools on decadal scales, influencing weather across North America and Asia.'}
          </p>
        </div>
      </div>

      {/* AMO Section */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Thermometer size={18} className="text-rose-400" />
          <h3 className="text-base font-semibold text-slate-200">Atlantic Multidecadal Oscillation (AMO)</h3>
        </div>
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-sm text-slate-400">AMO Index</span>
            <span className={`text-xl font-bold ${getIndexColor(typeof amo.value === 'number' ? amo.value : 0)}`}>
              {typeof amo.value === 'number' ? amo.value.toFixed(2) : '--'}
            </span>
          </div>
          <div className="flex items-center gap-3 mb-3">
            <span
              className={`px-3 py-1 rounded-full text-xs font-semibold ${
                amo.phase === 'Warm' ? 'bg-rose-500/20 text-rose-400' :
                amo.phase === 'Cool' ? 'bg-teal-500/20 text-teal-400' :
                'bg-slate-600/30 text-slate-400'
              }`}
            >
              {amo.phase || 'Neutral'} Phase
            </span>
            <span className="text-xs text-slate-500">Updated: {amo.updated || 'N/A'}</span>
          </div>
          <p className="text-sm text-slate-400 leading-relaxed">
            {amo.description || 'The AMO reflects sea surface temperature variability in the North Atlantic Ocean, affecting hurricane activity, rainfall patterns in the Sahel, and European summer temperatures over multi-decadal cycles.'}
          </p>
        </div>
      </div>

      {/* Global Weather Impact */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Globe2 size={18} className="text-emerald-400" />
          <h3 className="text-base font-semibold text-slate-200">Global Weather Pattern Impacts</h3>
        </div>
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-lg p-4">
          <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">
            {globalImpact || 'Analyzing how current ocean conditions are influencing atmospheric circulation patterns, storm tracks, precipitation distribution, and temperature anomalies worldwide.'}
          </p>
        </div>
      </div>

      {/* Persona Analysis */}
      {personaAnalysis && (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Droplets size={18} className="text-teal-400" />
            <h3 className="text-base font-semibold text-slate-200">Marine Climate Briefing</h3>
          </div>
          <div className="bg-gradient-to-br from-teal-900/20 to-cyan-900/20 border border-teal-700/30 rounded-lg p-4">
            <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-wrap">{personaAnalysis}</p>
            <div className="mt-3 text-xs text-slate-500 italic">
              Synthesized by Marin Kai — Ocean Intelligence Specialist
            </div>
          </div>
        </div>
      )}

      {/* Key Indicators Summary */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Sea Surface Temp Anomaly', value: climateData?.sst_anomaly, unit: '°C', icon: <Thermometer size={16} /> },
          { label: 'Ocean Heat Content', value: climateData?.ocean_heat_content, unit: 'ZJ', icon: <Activity size={16} /> },
          { label: 'Thermocline Depth Δ', value: climateData?.thermocline_delta, unit: 'm', icon: <Waves size={16} /> },
          { label: 'Upwelling Index', value: climateData?.upwelling_index, unit: '', icon: <Wind size={16} /> },
        ].map((item, i) => (
          <div key={i} className="bg-slate-800/60 border border-slate-700/40 rounded-lg p-3">
            <div className="flex items-center gap-1.5 text-slate-500 text-xs mb-1">
              {item.icon}
              <span>{item.label}</span>
            </div>
            <div className={`text-lg font-bold ${typeof item.value === 'number' ? (item.value > 0 ? 'text-orange-400' : 'text-cyan-400') : 'text-slate-400'}`}>
              {typeof item.value === 'number' ? `${item.value > 0 ? '+' : ''}${item.value.toFixed(2)}${item.unit}` : '--'}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
export default OceanicintelligenceSpecialSectio_04;