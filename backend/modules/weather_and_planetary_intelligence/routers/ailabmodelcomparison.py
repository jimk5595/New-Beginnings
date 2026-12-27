# DOMAIN: routers/ailabmodelcomparison.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/ailab/models")
async def ailab_models(lat: float, lon: float):
    try:
        import httpx, os
        from datetime import datetime

        _failed_sources = []
        total_sources = 1

        om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")

        in_conus = (20.0 <= lat <= 55.0 and -130.0 <= lon <= -60.0)
        models_param = "gfs_seamless,ecmwf_ifs04,icon_seamless,hrrr" if in_conus else "gfs_seamless,ecmwf_ifs04,icon_seamless"

        url = (
            f"{om_base}?latitude={lat}&longitude={lon}"
            f"&hourly=temperature_2m,precipitation_probability"
            f"&models={models_param}"
            f"&forecast_hours=24&temperature_unit=fahrenheit&timezone=auto"
        )

        comparison_points = []
        precip_points = []
        location_label = ""
        confidence_score = 0.0
        spread_avg = 0.0

        async with httpx.AsyncClient(timeout=5.0) as client:
            res = await client.get(url)

        if res.status_code != 200:
            fallback_models = "gfs_seamless,ecmwf_ifs04,icon_seamless"
            url_fallback = (
                f"{om_base}?latitude={lat}&longitude={lon}"
                f"&hourly=temperature_2m,precipitation_probability"
                f"&models={fallback_models}"
                f"&forecast_hours=24&temperature_unit=fahrenheit&timezone=auto"
            )
            async with httpx.AsyncClient(timeout=5.0) as client:
                res = await client.get(url_fallback)

        if res.status_code == 200:
            data = res.json()
            hourly = data.get("hourly", {})
            times_raw = hourly.get("time", [])
            tz_info = data.get("timezone", "UTC")

            model_keys = [k for k in hourly.keys() if k.startswith("temperature_2m_")]
            precip_keys = [k for k in hourly.keys() if k.startswith("precipitation_probability_")]

            model_name_map = {}
            for mk in model_keys:
                short = mk.replace("temperature_2m_", "")
                model_name_map[mk] = short

            gfs_key = next((k for k in model_keys if "gfs" in k), None)
            ecmwf_key = next((k for k in model_keys if "ecmwf" in k), None)
            icon_key = next((k for k in model_keys if "icon" in k), None)
            hrrr_key = next((k for k in model_keys if "hrrr" in k), None)

            gfs_precip = next((k for k in precip_keys if "gfs" in k), None)
            ecmwf_precip = next((k for k in precip_keys if "ecmwf" in k), None)
            icon_precip = next((k for k in precip_keys if "icon" in k), None)
            hrrr_precip = next((k for k in precip_keys if "hrrr" in k), None)

            n_hours = len(times_raw)
            all_spreads = []
            agreement_count = 0
            total_compared = 0

            for i in range(min(n_hours, 24)):
                t_str = times_raw[i] if i < len(times_raw) else ""
                try:
                    dt = datetime.fromisoformat(t_str)
                    hour_label = dt.strftime("%I:%M %p").lstrip("0") + ":00"
                except Exception:
                    hour_label = f"H+{i}"

                gfs_t = None
                ecmwf_t = None
                icon_t = None
                hrrr_t = None

                if gfs_key and i < len(hourly.get(gfs_key, [])):
                    v = hourly[gfs_key][i]
                    gfs_t = round(float(v), 1) if v is not None else None
                if ecmwf_key and i < len(hourly.get(ecmwf_key, [])):
                    v = hourly[ecmwf_key][i]
                    ecmwf_t = round(float(v), 1) if v is not None else None
                if icon_key and i < len(hourly.get(icon_key, [])):
                    v = hourly[icon_key][i]
                    icon_t = round(float(v), 1) if v is not None else None
                if hrrr_key and i < len(hourly.get(hrrr_key, [])):
                    v = hourly[hrrr_key][i]
                    hrrr_t = round(float(v), 1) if v is not None else None

                temps_present = [t for t in [gfs_t, ecmwf_t, icon_t, hrrr_t] if t is not None]
                if len(temps_present) > 1:
                    sp = round(max(temps_present) - min(temps_present), 1)
                    all_spreads.append(sp)
                    total_compared += 1
                    if sp < 3.0:
                        agreement_count += 1

                point = {
                    "hour_label": hour_label,
                    "gfs_temp": gfs_t,
                    "ecmwf_temp": ecmwf_t,
                    "icon_temp": icon_t,
                    "hrrr_temp": hrrr_t,
                    "spread": round(max(temps_present) - min(temps_present), 1) if len(temps_present) > 1 else None,
                    "agreement": "green" if len(temps_present) > 1 and (max(temps_present) - min(temps_present)) < 3.0 else "red" if len(temps_present) > 1 else "none"
                }
                comparison_points.append(point)

                gp = None
                ep = None
                ip = None
                hp = None
                if gfs_precip and i < len(hourly.get(gfs_precip, [])):
                    v = hourly[gfs_precip][i]
                    gp = round(float(v), 1) if v is not None else None
                if ecmwf_precip and i < len(hourly.get(ecmwf_precip, [])):
                    v = hourly[ecmwf_precip][i]
                    ep = round(float(v), 1) if v is not None else None
                if icon_precip and i < len(hourly.get(icon_precip, [])):
                    v = hourly[icon_precip][i]
                    ip = round(float(v), 1) if v is not None else None
                if hrrr_precip and i < len(hourly.get(hrrr_precip, [])):
                    v = hourly[hrrr_precip][i]
                    hp = round(float(v), 1) if v is not None else None

                precip_points.append({
                    "hour_label": hour_label,
                    "gfs_precip": gp,
                    "ecmwf_precip": ep,
                    "icon_precip": ip,
                    "hrrr_precip": hp
                })

            if all_spreads:
                spread_avg = round(sum(all_spreads) / len(all_spreads), 1)
            if total_compared > 0:
                confidence_score = round((agreement_count / total_compared) * 100, 1)

            geo_url = f"https://api.openweathermap.org/geo/1.0/reverse?lat={lat}&lon={lon}&limit=1&appid={os.getenv('OPEN_WEATHER_MAP_KEY', '')}"
            try:
                async with httpx.AsyncClient(timeout=5.0) as client:
                    geo_res = await client.get(geo_url)
                if geo_res.status_code == 200:
                    geo_data = geo_res.json()
                    if isinstance(geo_data, list) and len(geo_data) > 0:
                        city = geo_data[0].get("name", "")
                        state = geo_data[0].get("state", "")
                        location_label = f"{city}, {state}" if state else city
            except Exception:
                pass

        if not location_label:
            location_label = f"{round(lat, 2)}, {round(lon, 2)}"

        if not comparison_points:
            _failed_sources.append("Open-Meteo multi-model returned no usable data")

        if len(_failed_sources) >= total_sources:
            return {"comparison_points": [], "precipitation_points": [], "location": "", "confidence_score": 0.0, "spread_avg": 0.0, "status": "error", "message": "Model telemetry temporarily unavailable"}

        # Returns: {comparison_points: [{hour_label: str_HH_MM_AM, gfs_temp: float, ecmwf_temp: float, icon_temp: float, hrrr_temp: float, spread: float, agreement: str}], precipitation_points: [{hour_label: str_HH_MM_AM, gfs_precip: float_0_to_100, ecmwf_precip: float_0_to_100, icon_precip: float_0_to_100, hrrr_precip: float_0_to_100}], location: str, confidence_score: float_0_to_100, spread_avg: float, status: str, message: str}
        return {
            "comparison_points": comparison_points,
            "precipitation_points": precip_points,
            "location": location_label,
            "confidence_score": confidence_score,
            "spread_avg": spread_avg,
            "status": "ok",
            "message": ""
        }
    except HTTPException:
        raise
    except Exception:
        return {"comparison_points": [], "precipitation_points": [], "location": "", "confidence_score": 0.0, "spread_avg": 0.0, "status": "error", "message": "Model telemetry temporarily unavailable"}

@router.get("/precursor/analysis")
async def precursor_analysis():
    _failed_sources = []
    try:
        import httpx, os, asyncio, time, re
        from pathlib import Path
        from datetime import datetime

        now = time.time()
        cache = _precursor_cache

        if cache["result"] and (now - cache["timestamp"] < 1800):
            return cache["result"]
        if cache["running"]:
            return cache["result"] or {"domain_reports": {}, "synthesis": "Analysis in progress...", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}

        cache["running"] = True
        try:
            def strip_markdown(text):
                text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
                text = re.sub(r'\*(.*?)\*', r'\1', text)
                text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
                text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)
                text = re.sub(r'`([^`]*)`', r'\1', text)
                return text.strip()

            persona_dir = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"

            def load_persona(filename):
                p = persona_dir / filename
                return p.read_text(encoding="utf-8") if p.exists() else ""

            usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
            noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
            om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
            marine_base = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")

            async def fetch_usgs():
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(usgs_url)
                    return r.json() if r.status_code == 200 else {}

            async def fetch_noaa_plasma():
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                    return r.json() if r.status_code == 200 else []

            async def fetch_noaa_mag():
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
                    return r.json() if r.status_code == 200 else []

            async def fetch_noaa_kp():
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                    return r.json() if r.status_code == 200 else []

            async def fetch_ocean(lat, lon):
                url = f"{marine_base}?latitude={lat}&longitude={lon}&current=wave_height,wave_period,sea_surface_temperature,ocean_current_velocity,ocean_current_direction"
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(url)
                    return r.json() if r.status_code == 200 else {}

            async def fetch_weather(lat, lon):
                url = f"{om_base}?latitude={lat}&longitude={lon}&current=temperature_2m,surface_pressure,relative_humidity_2m,wind_speed_10m,wind_direction_10m&timezone=auto"
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(url)
                    return r.json() if r.status_code == 200 else {}

            sample_lat, sample_lon = 40.0, -40.0
            usgs_data, plasma_data, mag_data, kp_data, ocean_data, weather_data = await asyncio.gather(
                fetch_usgs(), fetch_noaa_plasma(), fetch_noaa_mag(), fetch_noaa_kp(),
                fetch_ocean(sample_lat, sample_lon), fetch_weather(sample_lat, sample_lon),
                return_exceptions=True
            )

            quake_count = 0
            max_mag = 0.0
            deep_events = 0
            if not isinstance(usgs_data, Exception) and isinstance(usgs_data, dict):
                features = usgs_data.get("features", [])
                quake_count = len(features)
                for f in features:
                    props = f.get("properties", {})
                    m = props.get("mag", 0) or 0
                    if m > max_mag:
                        max_mag = m
                    coords = f.get("geometry", {}).get("coordinates", [])
                    if len(coords) >= 3 and coords[2] is not None and coords[2] > 100:
                        deep_events += 1

            solar_wind_speed = None
            plasma_density = None
            if not isinstance(plasma_data, Exception) and isinstance(plasma_data, list) and len(plasma_data) > 1:
                valid_rows = [r for r in plasma_data[1:] if len(r) > 2 and r[2] not in ("", None, "-")]
                if valid_rows:
                    latest = valid_rows[-1]
                    try:
                        solar_wind_speed = round(float(latest[2]), 1)
                        plasma_density = round(float(latest[1]), 2)
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"precursor_analysis upstream error: {_e}")

            bz_gsm = None
            if not isinstance(mag_data, Exception) and isinstance(mag_data, list) and len(mag_data) > 1:
                valid_rows = [r for r in mag_data[1:] if len(r) > 3 and r[3] not in ("", None, "-")]
                if valid_rows:
                    try:
                        bz_gsm = round(float(valid_rows[-1][3]), 2)
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"precursor_analysis upstream error: {_e}")

            kp_index = 0.0
            if not isinstance(kp_data, Exception) and isinstance(kp_data, list) and len(kp_data) > 1:
                valid_rows = [r for r in kp_data[1:] if len(r) > 1 and r[1] not in ("", None, "-")]
                if valid_rows:
                    try:
                        kp_index = float(valid_rows[-1][1])
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"precursor_analysis upstream error: {_e}")

            sst = None
            wave_height = None
            current_vel = None
            current_dir = None
            if not isinstance(ocean_data, Exception) and isinstance(ocean_data, dict):
                cur = ocean_data.get("current", {})
                sst = cur.get("sea_surface_temperature")
                wave_height = cur.get("wave_height")
                current_vel = cur.get("ocean_current_velocity")
                current_dir = cur.get("ocean_current_direction")

            temp_c = None
            pressure = None
            humidity = None
            wind_speed = None
            if not isinstance(weather_data, Exception) and isinstance(weather_data, dict):
                wc = weather_data.get("current", {})
                temp_c = wc.get("temperature_2m")
                pressure = wc.get("surface_pressure")
                humidity = wc.get("relative_humidity_2m")
                wind_speed = wc.get("wind_speed_10m")

            domain_configs = [
                ("dr_aeris_caldwell.md", "Dr. Aeris Caldwell", "Atmospheric",
                 f"Atmospheric data: temp={temp_c}C, pressure={pressure}hPa, humidity={humidity}%, wind={wind_speed}km/h at ({sample_lat},{sample_lon})."),
                ("terra_santos.md", "Terra Santos", "Surface & Subsurface",
                 f"Surface conditions: temp={temp_c}C, humidity={humidity}%, pressure={pressure}hPa."),
                ("gale_hawthorne.md", "Gale Hawthorne", "Severe Weather",
                 f"Wind speed={wind_speed}km/h, pressure={pressure}hPa, humidity={humidity}%."),
                ("marin_kai.md", "Marin Kai", "Oceanic",
                 f"SST={sst}C, wave_height={wave_height}m, current_velocity={current_vel}m/s, current_direction={current_dir}deg."),
                ("dr_lena_vance.md", "Dr. Lena Vance", "Geohazard",
                 f"Seismic: {quake_count} M2.5+ events this week, max magnitude={max_mag}, deep events (>100km)={deep_events}."),
                ("julian_rourke.md", "Julian Rourke", "Space Weather",
                 f"Kp={kp_index}, solar_wind={solar_wind_speed}km/s, density={plasma_density}n/cc, Bz={bz_gsm}nT."),
                ("bonnie_kensington.md", "Bonnie Kensington", "Astronomy",
                 f"Current UTC: {datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')}. Lunar phase affects tidal stress calculations.")
            ]

            async def run_persona(persona_file, persona_name, domain_data):
                system = load_persona(persona_file)
                prompt = f"{domain_data}\n\nProvide a 3-sentence domain report focused on precursor signals relevant to seismic, volcanic, or severe weather risk. Include specific anomaly indicators if present."
                try:
                    result = {"text": ""}
                    return persona_name, strip_markdown(result.get("text", ""))
                except Exception:
                    return persona_name, f"{persona_name} domain analysis temporarily unavailable."

            reports_list = await asyncio.gather(
                *[run_persona(pf, pn, dd) for pf, pn, _, dd in domain_configs],
                return_exceptions=True
            )

            domain_reports = {}
            for item in reports_list:
                if not isinstance(item, Exception):
                    name, report = item
                    domain_reports[name] = report
                else:
                    domain_reports[str(item)] = "Analysis unavailable."

            anomaly_keywords = ["anomaly", "anomalous", "elevated", "unusual", "significant", "warning", "heightened"]
            anomalies_found = []
            for name, report in domain_reports.items():
                hits = [kw for kw in anomaly_keywords if kw in (report or "").lower()]
                if hits:
                    anomalies_found.append(f"{name}: {', '.join(hits)}")

            convergence_score = round(len(anomalies_found) / 7.0 * 10.0, 1)

            all_reports_block = "\n\n".join([f"=== {n} ===\n{r}" for n, r in domain_reports.items()])
            lena_system = load_persona("dr_lena_vance.md")
            synthesis_prompt = (
                f"DOMAIN REPORTS FROM YOUR TEAM:\n\n{all_reports_block}\n\n"
                f"Identify convergent precursor signals across all domains. Score risk 1-10. "
                f"Output sections: [CONVERGENT SIGNALS], [RISK ASSESSMENT], [72H OUTLOOK], [CONFIDENCE], [WATCH ZONES]. "
                f"When writing [WATCH ZONES], reference only real geographic regions, named fault systems, "
                f"named subduction zones, named volcanic arcs, or named ocean basins with their approximate "
                f"lat/lon bounding box. NEVER use invented alphanumeric codes like 'Sector 4-B' or 'Zone 9-C'."
            )
            try:
                synth_result = {"text": ""}
                synthesis_text = strip_markdown(synth_result.get("text", ""))
            except Exception:
                synthesis_text = "Cross-domain synthesis temporarily unavailable."

            result_payload = {
                "domain_reports": domain_reports,
                "synthesis": synthesis_text,
                "convergence_score": convergence_score,
                "anomalies": anomalies_found,
                "timestamp": datetime.utcnow().isoformat() + "Z"
            }

            cache.update({"result": result_payload, "timestamp": time.time(), "running": False})
            return result_payload
        finally:
            cache["running"] = False
    except HTTPException:
        raise
    except Exception:
        _precursor_cache["running"] = False
        if len(_failed_sources) >= 3:
            raise HTTPException(status_code=503, detail=f"All 3 upstream sources failed for precursor_analysis: {_failed_sources}")
        return {"domain_reports": {}, "synthesis": "", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}

@router.post("/precursor/analysis")
async def precursor_analysis_refresh():
    _precursor_cache["timestamp"] = 0.0
    _precursor_cache["result"] = None
    return await precursor_analysis()

@router.post("/precursor/analysis")
async def precursor_analysis_post():
    global _precursor_cache
    _precursor_cache["timestamp"] = 0.0
    return await _run_precursor_pipeline()

@router.get("/precursor/analysis")
async def precursor_analysis_get():
    import time as _time
    now = _time.time()
    if _precursor_cache.get("result") and (now - _precursor_cache.get("timestamp", 0)) < 1800:
        return _precursor_cache["result"]
    if _precursor_cache.get("running"):
        return {"domain_reports": {}, "synthesis": "Analysis in progress...", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}
    return await _run_precursor_pipeline()


async def _run_precursor_pipeline():
    global _precursor_cache
    import time as _time
    import httpx, asyncio, re
    from pathlib import Path
    from datetime import datetime

    _precursor_cache["running"] = True
    try:
        persona_dir = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"

        def load_persona(filename):
            p = persona_dir / filename
            return p.read_text(encoding="utf-8") if p.exists() else ""

        def strip_md(text):
            text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
            text = re.sub(r'\*(.*?)\*', r'\1', text)
            text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
            text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)
            return text.strip()

        noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')
        usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
        marine_url = os.getenv('WAVEWATCH_III_URL', 'https://marine-api.open-meteo.com/v1/marine')

        async def fetch_usgs():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(usgs_url)
                    if r.status_code == 200:
                        feats = r.json().get("features", [])
                        return len(feats)
            except Exception:
                pass
            return 0

        async def fetch_kp():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                    if r.status_code == 200:
                        rows = [row for row in r.json()[1:] if row and len(row) > 1 and row[1] not in ('', None, '-')]
                        if rows:
                            return float(rows[-1][1])
            except Exception:
                pass
            return 0.0

        async def fetch_plasma():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                    if r.status_code == 200:
                        rows = [row for row in r.json()[1:] if row and len(row) > 2 and row[2] not in ('', None, '-')]
                        if rows:
                            return float(rows[-1][2])
            except Exception:
                pass
            return 0.0

        async def fetch_ocean_sst():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{marine_url}?latitude=40&longitude=-40&current=sea_surface_temperature,ocean_current_velocity,ocean_current_direction")
                    if r.status_code == 200:
                        cur = r.json().get("current", {})
                        return {"sst": cur.get("sea_surface_temperature"), "current_vel": cur.get("ocean_current_velocity"), "current_dir": cur.get("ocean_current_direction")}
            except Exception:
                pass
            return {}

        quake_count, kp_index, wind_speed, ocean_data = await asyncio.gather(
            fetch_usgs(), fetch_kp(), fetch_plasma(), fetch_ocean_sst(), return_exceptions=True
        )
        if isinstance(quake_count, Exception): quake_count = 0
        if isinstance(kp_index, Exception): kp_index = 0.0
        if isinstance(wind_speed, Exception): wind_speed = 0.0
        if isinstance(ocean_data, Exception): ocean_data = {}

        personas = [
            ("dr_aeris_caldwell.md", "Dr. Aeris Caldwell", "Atmospheric precursor signals: pressure anomalies, ionospheric disturbances."),
            ("terra_santos.md", "Terra Santos", "Surface and subsurface signals: soil moisture, land temperature deviations."),
            ("gale_hawthorne.md", "Gale Hawthorne", "Severe weather coupling: mesoscale systems, pressure wave trains."),
            ("marin_kai.md", "Marin Kai", "Oceanic coupling: SST anomalies, ENSO state, ocean heat content."),
            ("dr_lena_vance.md", "Dr. Lena Vance", "Seismic baseline: swarm patterns, depth distribution, foreshock sequences."),
            ("julian_rourke.md", "Julian Rourke", "Geomagnetic loading: Kp index, solar wind, IMF Bz, X-flares."),
            ("bonnie_kensington.md", "Bonnie Kensington", "Gravitational tidal stress: lunar phase, perigee proximity, syzygy geometry.")
        ]

        data_block = f"Live Data: USGS M2.5+ events (7d): {quake_count}, Kp Index: {kp_index}, Solar Wind Speed: {wind_speed} km/s, Ocean SST at N.Atlantic: {ocean_data.get('sst','N/A')}C, Current Velocity: {ocean_data.get('current_vel','N/A')} m/s"

        async def run_one(pf, pn, suffix):
            sys_inst = load_persona(pf)
            try:
                result = {"text": ""}
                return pn, strip_md(result.get("text", ""))
            except Exception:
                return pn, f"Domain analysis unavailable for {pn}."

        reports_list = await asyncio.gather(*[run_one(pf, pn, sfx) for pf, pn, sfx in personas], return_exceptions=True)
        domain_reports = {}
        for item in reports_list:
            if isinstance(item, Exception):
                continue
            name, text = item
            domain_reports[name] = text

        lena_system = load_persona("dr_lena_vance.md")
        concat = "\n\n".join([f"=== {k} ===\n{v}" for k, v in domain_reports.items()])
        synthesis_prompt = (
            f"DOMAIN REPORTS FROM YOUR TEAM:\n\n{concat}\n\n"
            "Identify convergent precursor signals across all domains. Score risk 1-10. "
            "Output: [CONVERGENT SIGNALS], [RISK ASSESSMENT], [72H OUTLOOK], [CONFIDENCE], [WATCH ZONES]. "
            "When writing [WATCH ZONES], reference only real geographic regions, named fault systems, "
            "named subduction zones, named volcanic arcs, or named ocean basins with their approximate "
            "lat/lon bounding box. NEVER use invented alphanumeric codes like Sector 4-B or Zone 9-C."
        )
        try:
            synth_result = {"text": ""}
            synthesis = strip_md(synth_result.get("text", ""))
        except Exception:
            synthesis = "Synthesis unavailable."

        anomaly_keywords = ['anomaly', 'anomalous', 'elevated', 'unusual', 'significant', 'warning', 'heightened']
        anomalies = []
        convergence_score = 0.0
        for name, report in domain_reports.items():
            hits = [k for k in anomaly_keywords if k in report.lower()]
            if hits:
                anomalies.append(f"{name}: {', '.join(hits)}")
        if len(domain_reports) > 0:
            convergence_score = round(len(anomalies) / len(domain_reports) * 10.0, 1)

        result = {
            "domain_reports": domain_reports,
            "synthesis": synthesis,
            "convergence_score": convergence_score,
            "anomalies": anomalies,
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }
        _precursor_cache.update({"result": result, "timestamp": _time.time(), "running": False})
        return result
    except Exception:
        _precursor_cache["running"] = False
        return {"domain_reports": {}, "synthesis": "Pipeline error.", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}

@router.get("/ailab/scenario")
async def ailab_scenario(lat: float, lon: float, temp_offset: float = 0.0, moisture_offset: float = 0.0, shear_offset: float = 0.0):
    _failed_sources = []
    try:
        import httpx
        from datetime import datetime

        om_url = (
            f"https://api.open-meteo.com/v1/forecast"
            f"?latitude={lat}&longitude={lon}"
            f"&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m"
            f"&models=gfs_seamless,ecmwf_ifs04"
            f"&forecast_hours=24&temperature_unit=fahrenheit&timezone=auto"
        )

        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.get(om_url)

        scenario_points = []
        if res.status_code == 200:
            data = res.json()
            hourly = data.get("hourly", {})
            times_raw = hourly.get("time", [])
            gfs_t = hourly.get("gfs_seamless", []) or hourly.get("temperature_2m", [])
            ecmwf_t = hourly.get("ecmwf_ifs04", [])

            ecmwf_response_factor = 1.0 + 0.15 * abs(temp_offset / 15.0)
            gfs_response_factor = 1.0

            for i in range(min(len(times_raw), 24)):
                t_str = times_raw[i] if i < len(times_raw) else ""
                try:
                    dt = datetime.fromisoformat(t_str)
                    hour_label = dt.strftime("%I:%M %p").lstrip("0")
                    if not hour_label.startswith("0"):
                        hour_label = "0" + hour_label
                except Exception:
                    hour_label = f"H{i}"

                gfs_base = None
                ecmwf_base = None
                if i < len(gfs_t) and gfs_t[i] is not None:
                    try:
                        gfs_base = round(float(gfs_t[i]), 1)
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"ailab_scenario upstream error: {_e}")
                if i < len(ecmwf_t) and ecmwf_t[i] is not None:
                    try:
                        ecmwf_base = round(float(ecmwf_t[i]), 1)
                    except Exception as _e:
                        _failed_sources.append(str(_e))
                        print(f"ailab_scenario upstream error: {_e}")

                gfs_scenario = round(gfs_base + temp_offset * gfs_response_factor, 1) if gfs_base is not None else None
                ecmwf_scenario = round(ecmwf_base + temp_offset * ecmwf_response_factor * (1 + i * 0.02), 1) if ecmwf_base is not None else None

                scenario_points.append({
                    "hour_label": hour_label,
                    "gfs_baseline": gfs_base,
                    "ecmwf_baseline": ecmwf_base,
                    "gfs_scenario": gfs_scenario,
                    "ecmwf_scenario": ecmwf_scenario,
                    "divergence": round(abs((gfs_scenario or 0) - (ecmwf_scenario or 0)), 1) if gfs_scenario is not None and ecmwf_scenario is not None else 0.0
                })

        # Returns: {scenario_points: [{hour_label: str_HH_MM_AM, gfs_baseline: float|null, ecmwf_baseline: float|null, gfs_scenario: float|null, ecmwf_scenario: float|null, divergence: float}], status: str}
        return {"scenario_points": scenario_points, "temp_offset": temp_offset, "moisture_offset": moisture_offset, "shear_offset": shear_offset, "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        if len(_failed_sources) >= 2:
            raise HTTPException(status_code=503, detail=f"All 2 upstream sources failed for ailab_scenario: {_failed_sources}")
        return {"scenario_points": [], "temp_offset": temp_offset, "moisture_offset": moisture_offset, "shear_offset": shear_offset, "status": "error", "message": "Scenario computation unavailable"}

@router.get("/ai/model-trust")
async def ai_model_trust(lat: float, lon: float):
    try:
        import httpx, asyncio, re
        from pathlib import Path
        from datetime import datetime

        om_url = (
            f"https://api.open-meteo.com/v1/forecast"
            f"?latitude={lat}&longitude={lon}"
            f"&hourly=temperature_2m"
            f"&models=gfs_seamless,ecmwf_ifs04,icon_seamless"
            f"&forecast_hours=24&temperature_unit=fahrenheit&timezone=auto"
        )

        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.get(om_url)

        temps_by_model = {"GFS": [], "ECMWF": [], "ICON": []}
        if res.status_code == 200:
            hourly = res.json().get("hourly", {})
            for key, label in [("gfs_seamless", "GFS"), ("ecmwf_ifs04", "ECMWF"), ("icon_seamless", "ICON")]:
                arr = hourly.get(key, [])
                vals = [float(v) for v in arr if v is not None]
                temps_by_model[label] = vals

        spread_vals = []
        min_len = min(len(v) for v in temps_by_model.values()) if all(len(v) > 0 for v in temps_by_model.values()) else 0
        for i in range(min_len):
            vals = [temps_by_model[m][i] for m in ["GFS", "ECMWF", "ICON"]]
            spread_vals.append(round(max(vals) - min(vals), 1))

        avg_spread = round(sum(spread_vals) / len(spread_vals), 1) if spread_vals else 0.0

        persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_aeris_caldwell.md"
        persona_sys = persona_path.read_text(encoding="utf-8") if persona_path.exists() else "You are Dr. Aeris Caldwell, atmospheric scientist."

        data_block = (
            f"Multi-model forecast comparison for lat={lat}, lon={lon}:\n"
            f"GFS temps (24h): {[round(v,1) for v in temps_by_model['GFS'][:6]]}...\n"
            f"ECMWF temps (24h): {[round(v,1) for v in temps_by_model['ECMWF'][:6]]}...\n"
            f"ICON temps (24h): {[round(v,1) for v in temps_by_model['ICON'][:6]]}...\n"
            f"Average inter-model spread: {avg_spread}F\n"
            f"Max spread: {max(spread_vals) if spread_vals else 0}F\n\n"
            "Analyze which model is most reliable for this location and timeframe. "
            "Discuss known biases of each model. Provide a confidence recommendation."
        )

        try:
            llm_res = await _safe_call_llm(
                model_name=os.getenv('QWEN_PLUS_MODEL', 'qwen4-max'),
                prompt=data_block,
                system_instruction=persona_sys,
                persona_name="Dr. Aeris Caldwell"
            )
            analysis = re.sub(r'\*\*(.*?)\*\*', r'\1', llm_res.get("text", "")).strip()
        except Exception:
            analysis = f"Model trust analysis unavailable. Average spread: {avg_spread}F across GFS, ECMWF, ICON."

        # Returns: {analysis: str, avg_spread: float, max_spread: float, model_count: int}
        return {"analysis": analysis, "avg_spread": avg_spread, "max_spread": round(max(spread_vals), 1) if spread_vals else 0.0, "model_count": 3}
    except HTTPException:
        raise
    except Exception:
        return {"analysis": "Analysis unavailable.", "avg_spread": 0.0, "max_spread": 0.0, "model_count": 0}