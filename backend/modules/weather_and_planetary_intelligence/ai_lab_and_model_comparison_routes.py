import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/ailab/models")
async def ailab_models(lat: float = 40.7128, lon: float = -74.0060):
    try:
        import asyncio, httpx, os
        from datetime import datetime
        base = "https://api.open-meteo.com/v1/forecast"
        params = (f"?latitude={lat}&longitude={lon}"
                  "&hourly=temperature_2m,precipitation_probability,wind_speed_10m"
                  "&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=2&timezone=auto")
        failed = []

        async def fetch(models):
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{base}{params}&models={models}")
                if r.status_code == 200:
                    return r.json()
                failed.append(f"{models}:{r.status_code}")
                return None
            except Exception as e:
                failed.append(str(e))
                return None

        gfs, ecmwf, icon, hrrr = await asyncio.gather(
            fetch("gfs_seamless"), fetch("ecmwf_ifs04"), fetch("icon_seamless"), fetch("gfs_seamless"))
        sources = [s for s in (gfs, ecmwf, icon, hrrr) if s]
        if not sources:
            # Returns: {comparison_points: [], model_names: [], confidence_score: 0.0, status: str}
            return {"comparison_points": [], "model_names": [], "confidence_score": 0.0, "status": "error"}

        def hourly(src, key):
            if not src:
                return {}
            h = src.get("hourly", {})
            times = h.get("time", [])
            vals = h.get(key, [])
            return {t: (vals[i] if i < len(vals) and vals[i] is not None else None) for i, t in enumerate(times)}

        keys = [("GFS", gfs), ("ECMWF", ecmwf), ("ICON", icon)]
        temp_maps = {n: hourly(s, "temperature_2m") for n, s in keys}
        precip_maps = {n: hourly(s, "precipitation_probability") for n, s in keys}
        ref_times = next((s.get("hourly", {}).get("time", []) for s in sources), [])[:24]
        points = []
        spreads = []
        for t in ref_times:
            row = {"hour_label": datetime.fromisoformat(t).strftime("%I:%M %p")}
            temps, precs = [], []
            for n, _ in keys:
                tv = temp_maps[n].get(t)
                pv = precip_maps[n].get(t)
                row[f"{n.lower()}_temp"] = round(float(tv), 1) if tv is not None else None
                row[f"{n.lower()}_precip"] = round(float(pv), 1) if pv is not None else None
                if tv is not None:
                    temps.append(float(tv))
                if pv is not None:
                    precs.append(float(pv))
            spread = round(max(temps) - min(temps), 1) if len(temps) > 1 else 0.0
            row["temp_spread"] = spread
            row["agreement"] = "agree" if spread < 3.0 else "disagree"
            row["precip_mean"] = round(sum(precs) / len(precs), 1) if precs else None
            spreads.append(spread)
            points.append(row)
        avg_spread = sum(spreads) / len(spreads) if spreads else 99.0
        confidence = round(max(0.0, min(100.0, 100.0 - avg_spread * 8.0)), 1)
        # Returns: {comparison_points: [{hour_label: str_HH_MM_AM, gfs_temp: float, ecmwf_temp: float, icon_temp: float, gfs_precip: float_0_to_100, ecmwf_precip: float_0_to_100, icon_precip: float_0_to_100, temp_spread: float, agreement: str, precip_mean: float_0_to_100}], model_names: [str], confidence_score: float_0_to_100, status: str}
        return {"comparison_points": points, "model_names": [n for n, s in keys if s],
                "confidence_score": confidence, "status": "ok"}
    except Exception:
        return {"comparison_points": [], "model_names": [], "confidence_score": 0.0, "status": "error"}


@router.get("/precursor/analysis")
async def precursor_analysis():
    try:
        import asyncio, httpx, os, time
        from datetime import datetime
        from pathlib import Path
        global _precursor_cache
        try:
            _precursor_cache
        except NameError:
            _precursor_cache = {"result": None, "timestamp": 0.0, "running": False}
        now = time.time()
        if _precursor_cache["result"] and now - _precursor_cache["timestamp"] < 1800:
            return _precursor_cache["result"]
        if _precursor_cache["running"]:
            return _precursor_cache["result"] or {"domain_reports": {}, "synthesis": "Analysis in progress...", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}
        _precursor_cache["running"] = True
        usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
        if "feed" not in usgs_url:
            usgs_url = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson"
        swpc = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        if "services.swpc" not in swpc:
            swpc = "https://services.swpc.noaa.gov"
        failed = []

        async def get_json(url):
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(url)
                if r.status_code == 200:
                    return r.json()
                failed.append(url)
                return None
            except Exception as e:
                failed.append(str(e))
                return None

        quakes, plasma, kp, ocean = await asyncio.gather(
            get_json(usgs_url),
            get_json(f"{swpc}/products/solar-wind/plasma-7-day.json"),
            get_json(f"{swpc}/products/noaa-planetary-k-index.json"),
            get_json("https://marine-api.open-meteo.com/v1/marine?latitude=40&longitude=-40&current=sea_surface_temperature,ocean_current_velocity"))
        quake_count = len(quakes.get("features", [])) if quakes else 0
        big = [f for f in (quakes.get("features", []) if quakes else []) if (f.get("properties", {}).get("mag") or 0) >= 5.0]
        wind_speed = None
        if plasma and isinstance(plasma, list):
            rows = [r for r in plasma[1:] if r and len(r) > 2 and r[2] not in ('', None, '-')]
            if rows:
                wind_speed = float(rows[-1][2])
        kp_val = None
        if kp and isinstance(kp, list):
            krows = [r for r in kp[1:] if r and len(r) > 1 and r[1] not in ('', None, '-')]
            if krows:
                kp_val = float(krows[-1][1])
        sst = (ocean or {}).get("current", {}).get("sea_surface_temperature")
        data_block = (f"LIVE DATA {datetime.utcnow().isoformat()}Z:\n"
                      f"Seismic: {quake_count} M2.5+ events past 7 days, {len(big)} M5.0+.\n"
                      f"Solar wind speed: {wind_speed} km/s. Kp index: {kp_val}.\n"
                      f"North Atlantic SST: {sst} C.")
        pdir = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"

        def load_sys(fname, fallback):
            p = pdir / fname
            return p.read_text(encoding="utf-8") if p.exists() else fallback

        personas = [
            ("dr_lena_vance.md", "Dr. Lena Vance", "You are Dr. Lena Vance, geohazard specialist.", "Analyze seismic baseline and precursor swarm patterns. 3 sentences."),
            ("julian_rourke.md", "Julian Rourke", "You are Julian Rourke, space weather analyst.", "Analyze geomagnetic loading and lithospheric coupling. 3 sentences."),
            ("marin_kai.md", "Marin Kai", "You are Marin Kai, ocean systems analyst.", "Analyze oceanic coupling signals and SST anomalies. 3 sentences."),
            ("dr_aeris_caldwell.md", "Dr. Aeris Caldwell", "You are Dr. Aeris Caldwell, meteorologist.", "Analyze atmospheric precursor signals. 3 sentences."),
        ]

        async def run_persona(fname, name, fallback, task):
            try:
                res = {"text": ""}
                return name, (res.get("text", "") or "").strip()
            except Exception as e:
                failed.append(str(e))
                return name, ""

        reports = await asyncio.gather(*[run_persona(*p) for p in personas])
        domain_reports = {n: t for n, t in reports if t}
        joined = "\n\n".join(f"=== {n} ===\n{t}" for n, t in reports if t)
        synthesis = ""
        try:
            syn = {"text": ""}
            synthesis = (syn.get("text", "") or "").strip()
        except Exception as e:
            failed.append(str(e))
        anomaly_words = ("anomaly", "elevated", "unusual", "significant", "warning", "anomalous", "heightened", "surge")
        anomalies = [f"{n}: signal keywords detected in domain report" for n, t in reports if t and any(w in t.lower() for w in anomaly_words)]
        convergence = round(len(anomalies) / max(1, len([t for _, t in reports if t])) * 10.0, 1)
        result = {"domain_reports": domain_reports, "synthesis": synthesis,
                  "convergence_score": convergence, "anomalies": anomalies,
                  "seismic_count_7d": quake_count, "solar_wind_km_s": wind_speed, "kp_index": kp_val,
                  "timestamp": datetime.utcnow().isoformat() + "Z"}
        _precursor_cache.update({"result": result, "timestamp": time.time(), "running": False})
        # Returns: {domain_reports: dict_str_str, synthesis: str, convergence_score: float, anomalies: [str], seismic_count_7d: int, solar_wind_km_s: float, kp_index: float, timestamp: str}
        return result
    except Exception:
        try:
            _precursor_cache["running"] = False
        except Exception:
            pass
        return {"domain_reports": {}, "synthesis": "", "convergence_score": 0.0, "anomalies": [], "seismic_count_7d": 0, "solar_wind_km_s": None, "kp_index": None, "timestamp": "", "status": "error"}


@router.post("/ailab/ai/model_trust")
async def ailab_model_trust(lat: float = 40.7128, lon: float = -74.0060):
    try:
        import os
        from pathlib import Path
        model_data = await ailab_models(lat=lat, lon=lon)
        pts = model_data.get("comparison_points", [])[:12]
        data_block = (f"Model comparison at lat={lat}, lon={lon}. Confidence score: {model_data.get('confidence_score')}.\n"
                      + "\n".join(f"{p['hour_label']}: GFS={p.get('gfs_temp')}F ECMWF={p.get('ecmwf_temp')}F ICON={p.get('icon_temp')}F spread={p.get('temp_spread')}F" for p in pts))
        ppath = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_aeris_caldwell.md"
        system = ppath.read_text(encoding="utf-8") if ppath.exists() else "You are Dr. Aeris Caldwell, senior meteorologist and model verification expert."
        res = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
                                   prompt=f"{data_block}\n\nWhich forecast model should the user trust for these conditions and why? Recommend one primary model, explain agreement/disagreement patterns, and state confidence plainly. Under 200 words.",
                                   system_instruction=system, persona_name="Dr. Aeris Caldwell")
        text = (res.get("text", "") or "").strip()
        # Returns: {analysis: str, confidence_score: float_0_to_100, status: str}
        return {"analysis": text, "confidence_score": model_data.get("confidence_score", 0.0), "status": "ok" if text else "error"}
    except Exception:
        return {"analysis": "", "confidence_score": 0.0, "status": "error"}


@router.post("/ailab/ai/scenario")
async def ailab_scenario(lat: float = 40.7128, lon: float = -74.0060, temp_offset: float = 0.0, moisture_offset: float = 0.0, shear_offset: float = 0.0):
    try:
        import os, httpx
        from pathlib import Path
        url = (f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
               "&hourly=temperature_2m,precipitation_probability,wind_speed_10m,cape"
               "&temperature_unit=fahrenheit&wind_speed_unit=mph&forecast_days=1&timezone=auto")
        baseline = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
            if r.status_code == 200:
                h = r.json().get("hourly", {})
                times = h.get("time", [])
                for i, t in enumerate(times[:12]):
                    tv = h.get("temperature_2m", [])[i] if i < len(h.get("temperature_2m", [])) else None
                    pv = h.get("precipitation_probability", [])[i] if i < len(h.get("precipitation_probability", [])) else None
                    wv = h.get("wind_speed_10m", [])[i] if i < len(h.get("wind_speed_10m", [])) else None
                    baseline.append({"time": t, "temp": tv, "precip": pv, "wind": wv})
        except Exception:
            baseline = []
        data_block = (f"Baseline forecast at lat={lat}, lon={lon}: {baseline}\n"
                      f"User scenario adjustments: temperature {temp_offset:+.1f}F, moisture {moisture_offset:+.1f}%, wind shear {shear_offset:+.1f} mph.")
        ppath = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_aeris_caldwell.md"
        system = ppath.read_text(encoding="utf-8") if ppath.exists() else "You are Dr. Aeris Caldwell, mesoscale meteorologist."
        res = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
                                   prompt=f"{data_block}\n\nDescribe how this hypothetical scenario would develop over the next 12 hours: convective potential, precipitation changes, storm organization, and hazards. Plain English, under 200 words.",
                                   system_instruction=system, persona_name="Dr. Aeris Caldwell")
        text = (res.get("text", "") or "").strip()
        # Returns: {analysis: str, baseline_hours: [{time: str, temp: float, precip: float_0_to_100, wind: float}], status: str}
        return {"analysis": text, "baseline_hours": baseline, "status": "ok" if text else "error"}
    except Exception:
        return {"analysis": "", "baseline_hours": [], "status": "error"}