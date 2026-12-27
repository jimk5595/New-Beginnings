# DOMAIN: routers/seismicvolcanic.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/seismic/stats")
async def seismic_stats():
    import os, asyncio, logging, httpx
    from datetime import datetime

    logger = logging.getLogger("seismic_stats")
    _failed_sources = []
    total_sources = 2

    usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
    volcano_url = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")

    async def fetch_usgs_quakes():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(usgs_url)
            if resp.status_code != 200:
                _failed_sources.append("usgs_quakes:http_" + str(resp.status_code))
                return {"earthquakes": [], "count_7d": 0, "count_24h": 0, "mag_ranges": {}, "most_significant": None}
            raw = resp.json()
            features = raw.get("features", []) if isinstance(raw, dict) else []
            now_ms = datetime.utcnow().timestamp() * 1000.0
            cutoff_24h = now_ms - 86400000.0
            earthquakes = []
            count_24h = 0
            mag_ranges = {"M2.5-4.0": 0, "M4.0-5.0": 0, "M5.0-6.0": 0, "M6.0+": 0}
            most_sig = None
            most_sig_mag = -1.0
            for f in features:
                props = f.get("properties", {}) if isinstance(f, dict) else {}
                geom = f.get("geometry", {}) if isinstance(f, dict) else {}
                coords = geom.get("coordinates", [0, 0, 0]) if isinstance(geom, dict) else [0, 0, 0]
                lat_val = float(coords[0]) if len(coords) > 0 and coords[0] is not None else 0.0
                lon_val = float(coords[1]) if len(coords) > 1 and coords[1] is not None else 0.0
                depth_val = float(coords[2]) if len(coords) > 2 and coords[2] is not None else 0.0
                mag_val = float(props.get("mag", 0.0) or 0.0)
                time_ms = float(props.get("time", 0) or 0)
                place_str = props.get("place", "Unknown") or "Unknown"
                event_id = f.get("id", "") or ""
                tsunami_flag = int(props.get("tsunami", 0) or 0)
                alert_lvl = props.get("alert")
                url_str = props.get("url", "") or ""
                mag_type = props.get("type", "magnitude") or "magnitude"
                try:
                    time_str = datetime.utcfromtimestamp(time_ms / 1000.0).strftime("%m/%d %I:%M %p UTC")
                except Exception:
                    time_str = "Unknown"
                eq_obj = {
                    "lat": lat_val, "lon": lon_val, "magnitude": round(mag_val, 1),
                    "depth_km": round(depth_val, 1), "place": place_str,
                    "time_str": time_str, "magnitude_type": mag_type,
                    "event_id": event_id, "tsunami": tsunami_flag,
                    "alert": alert_lvl, "url": url_str, "time_ms": time_ms
                }
                earthquakes.append(eq_obj)
                if time_ms >= cutoff_24h:
                    count_24h += 1
                    if mag_val >= 6.0:
                        mag_ranges["M6.0+"] += 1
                    elif mag_val >= 5.0:
                        mag_ranges["M5.0-6.0"] += 1
                    elif mag_val >= 4.0:
                        mag_ranges["M4.0-5.0"] += 1
                    else:
                        mag_ranges["M2.5-4.0"] += 1
                    if mag_val > most_sig_mag:
                        most_sig_mag = mag_val
                        most_sig = eq_obj
            count_7d = len(features)
            for k in list(mag_ranges.keys()):
                pass
            return {
                "earthquakes": earthquakes,
                "count_7d": count_7d,
                "count_24h": count_24h,
                "mag_ranges": mag_ranges,
                "most_significant": most_sig
            }
        except Exception as e:
            logger.warning("USGS quakes fetch failed: %s", e)
            _failed_sources.append("usgs_quakes:" + str(e))
            return {"earthquakes": [], "count_7d": 0, "count_24h": 0, "mag_ranges": {}, "most_significant": None}

    async def fetch_volcanoes():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(volcano_url)
            if resp.status_code != 200:
                _failed_sources.append("volcanoes:http_" + str(resp.status_code))
                return {"volcanoes": [], "active_count": 0, "alert_counts": {}}
            raw_list = resp.json() if isinstance(resp.json(), list) else []
            volcanoes = []
            alert_counts = {"Warning": 0, "Watch": 0, "Advisory": 0, "Normal": 0}
            active_count = 0
            for v in raw_list:
                if not isinstance(v, dict):
                    continue
                name = v.get("name", "Unknown") or "Unknown"
                raw_alert = (v.get("alert_level") or "Normal").strip()
                norm_alert = raw_alert.lower()
                lat_v = float(v.get("latitude", 0) or 0)
                lon_v = float(v.get("longitude", 0) or 0)
                elev = v.get("elevation")
                elev_f = float(elev) if elev is not None else None
                last_eruption = v.get("last_eruption") or ""
                status_code = v.get("status_code")
                status_code_i = int(status_code) if status_code is not None else None
                if norm_alert in ("warning", "watch", "advisory"):
                    active_count += 1
                cap_key = raw_alert.capitalize()
                if cap_key in alert_counts:
                    alert_counts[cap_key] += 1
                else:
                    alert_counts[cap_key] = 1
                volcanoes.append({
                    "name": name, "lat": lat_v, "lon": lon_v,
                    "alert_level": raw_alert, "alert_level_normalized": norm_alert,
                    "elevation_m": elev_f, "last_eruption": last_eruption,
                    "status_code": status_code_i
                })
            return {"volcanoes": volcanoes, "active_count": active_count, "alert_counts": alert_counts}
        except Exception as e:
            logger.warning("Volcano fetch failed: %s", e)
            _failed_sources.append("volcanoes:" + str(e))
            return {"volcanoes": [], "active_count": 0, "alert_counts": {}}

    quake_data, volc_data = await asyncio.gather(fetch_usgs_quakes(), fetch_volcanoes(), return_exceptions=True)

    if isinstance(quake_data, Exception):
        _failed_sources.append("quakes_gather:" + str(quake_data))
        quake_data = {"earthquakes": [], "count_7d": 0, "count_24h": 0, "mag_ranges": {}, "most_significant": None}
    if isinstance(volc_data, Exception):
        _failed_sources.append("volc_gather:" + str(volc_data))
        volc_data = {"volcanoes": [], "active_count": 0, "alert_counts": {}}

    if len(_failed_sources) >= total_sources:
        return {
            "count_7d": 0, "count_24h": 0, "mag_ranges": {},
            "most_significant": None, "active_volcanoes": 0,
            "volcano_alert_counts": {}, "source_status": "unavailable",
            "message": "All upstream sources temporarily unavailable"
        }

    ms = quake_data.get("most_significant")
    ms_out = None
    if ms and isinstance(ms, dict):
        ms_out = {
            "lat": ms.get("lat", 0.0), "lon": ms.get("lon", 0.0),
            "magnitude": ms.get("magnitude", 0.0), "depth_km": ms.get("depth_km", 0.0),
            "place": ms.get("place", ""), "time_str": ms.get("time_str", ""),
            "magnitude_type": ms.get("magnitude_type", ""), "event_id": ms.get("event_id", ""),
            "tsunami": ms.get("tsunami", 0), "alert": ms.get("alert"),
            "url": ms.get("url", "")
        }

    # Returns: {count_7d: int, count_24h: int, mag_ranges: {str: int}, most_significant: {lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str_MonDay_HHMM_AM_UTC, magnitude_type: str, event_id: str, tsunami: int, alert: str|null, url: str}|null, active_volcanoes: int, volcano_alert_counts: {str: int}, source_status: str, message: str}
    return {
        "count_7d": quake_data.get("count_7d", 0),
        "count_24h": quake_data.get("count_24h", 0),
        "mag_ranges": quake_data.get("mag_ranges", {}),
        "most_significant": ms_out,
        "active_volcanoes": volc_data.get("active_count", 0),
        "volcano_alert_counts": volc_data.get("alert_counts", {}),
        "source_status": "ok" if not _failed_sources else "partial",
        "message": ""
    }

@router.get("/seismic/narrative")
async def seismic_narrative():
    import os, asyncio, logging, httpx, re
    from pathlib import Path
    from datetime import datetime

    logger = logging.getLogger("seismic_narrative")

    def strip_markdown(text):
        if not text:
            return ""
        text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
        text = re.sub(r'\*(.*?)\*', r'\1', text)
        text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
        text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)
        text = re.sub(r'`([^`]*)`', r'\1', text)
        return text.strip()

    usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
    volcano_url = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")

    async def fetch_seismic_context():
        quake_block = ""
        volc_block = ""
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(usgs_url)
            if resp.status_code == 200:
                feats = resp.json().get("features", [])
                recent = []
                for f in feats[:30]:
                    p = f.get("properties", {})
                    g = f.get("geometry", {})
                    c = g.get("coordinates", [0, 0, 0])
                    t_ms = float(p.get("time", 0) or 0)
                    try:
                        ts = datetime.utcfromtimestamp(t_ms / 1000.0).strftime("%m/%d %I:%M %p UTC")
                    except Exception:
                        ts = "?"
                    recent.append(f"M{float(p.get('mag',0) or 0):.1f} at {p.get('place','?')} depth={float(c[2] or 0):.1f}km {ts}")
                quake_block = "\n".join(recent) if recent else "No recent events"
        except Exception as e:
            logger.warning("Narrative USGS fail: %s", e)
            quake_block = "USGS feed unavailable"

        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(volcano_url)
            if resp.status_code == 200:
                vl = resp.json() if isinstance(resp.json(), list) else []
                active = []
                for v in vl:
                    if not isinstance(v, dict):
                        continue
                    al = (v.get("alert_level") or "Normal").strip().lower()
                    if al in ("warning", "watch", "advisory"):
                        active.append(f"{v.get('name','?')} ({v.get('alert_level','?')})")
                volc_block = ", ".join(active) if active else "No active volcano alerts"
        except Exception as e:
            logger.warning("Narrative volcano fail: %s", e)
            volc_block = "Volcano API unavailable"

        return quake_block, volc_block

    quake_block, volc_block = await fetch_seismic_context()

    persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "dr_lena_vance.md"
    persona_system = persona_path.read_text(encoding="utf-8") if persona_path.exists() else "You are Dr. Lena Vance, a geohazard specialist analyzing seismic data."

    data_block = (
        f"SEISMIC DATA SUMMARY\n"
        f"Recent M2.5+ Earthquakes (last 30 from 7-day feed):\n{quake_block}\n\n"
        f"Active Volcanoes:\n{volc_block}\n\n"
        f"Current UTC: {datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')}\n\n"
        f"Generate a concise seismic risk narrative covering: current seismicity level, notable events, "
        f"volcanic alert status, and 72-hour outlook. Keep under 200 words."
    )

    try:
        from core.llm_client import call_llm_async
        llm_result = await call_llm_async(
            model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name="Dr. Lena Vance"
        )
        raw_text = llm_result.get("text", "") if isinstance(llm_result, dict) else str(llm_result)
        narrative = strip_markdown(raw_text)
    except Exception as e:
        logger.warning("LLM narrative call failed: %s", e)
        narrative = f"Seismic monitoring active. {len([l for l in quake_block.split(chr(10)) if l.strip()])} recent events tracked. {volc_block}."

    # Returns: {narrative: str, timestamp: str_iso_utc}
    return {
        "narrative": narrative,
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }

@router.get("/seismic/feed")
async def seismic_feed():
    try:
        import httpx, asyncio, os, logging
        from datetime import datetime
        logger = logging.getLogger("seismic")
        earthquakes = []
        source_ok = False
        url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(url)
            if resp.status_code == 200:
                geojson = resp.json()
                features = geojson.get('features', [])
                for f in features:
                    props = f.get('properties', {})
                    coords = f.get('geometry', {}).get('coordinates', [None, None, None])
                    lon_val = coords[0] if len(coords) > 0 else None
                    lat_val = coords[1] if len(coords) > 1 else None
                    depth_val = coords[2] if len(coords) > 2 else None
                    time_ms = props.get('time', 0)
                    try:
                        time_str = datetime.utcfromtimestamp(time_ms / 1000.0).strftime('%m/%d %I:%M %p UTC')
                    except Exception:
                        time_str = ''
                    earthquakes.append({
                        'lat': float(lat_val) if lat_val is not None else None,
                        'lon': float(lon_val) if lon_val is not None else None,
                        'magnitude': float(props.get('mag', 0) or 0),
                        'depth_km': float(depth_val) if depth_val is not None else None,
                        'place': props.get('place', '') or '',
                        'time_str': time_str,
                        'magnitude_type': props.get('type', '') or '',
                        'event_id': f.get('id', ''),
                        'tsunami': int(props.get('tsunami', 0) or 0),
                        'alert': props.get('alert', None),
                        'url': props.get('url', '') or ''
                    })
                source_ok = True
        except Exception as e:
            logger.warning("USGS earthquake fetch failed: %s", e)
        count = len(earthquakes)
        # Returns: {earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str, magnitude_type: str, event_id: str, tsunami: int, alert: str|null, url: str}], count: int, source_status: str}
        return {"earthquakes": earthquakes, "count": count, "source_status": "ok" if source_ok else "unavailable"}
    except HTTPException:
        raise
    except Exception:
        return {"earthquakes": [], "count": 0, "source_status": "unavailable"}

@router.get("/volcano/feed")
async def volcano_feed():
    try:
        import httpx, os, logging
        logger = logging.getLogger("volcano")
        volcanoes = []
        active_count = 0
        url = os.getenv('USGS_VOLCANOES_URL', 'https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes')
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(url)
            if resp.status_code == 200:
                raw = resp.json()
                items = raw if isinstance(raw, list) else raw.get('results', raw.get('volcanoes', []))
                for v in items:
                    alert_level = (v.get('alert_level') or 'Normal').strip().lower()
                    color = (v.get('color_code') or '').strip().lower() if v.get('color_code') else ''
                    lat_val = v.get('latitude') or v.get('lat')
                    lon_val = v.get('longitude') or v.get('lon')
                    elev = v.get('elev') or v.get('elevation')
                    last_spray = v.get('last_eruption_date') or v.get('last_eruption') or ''
                    is_active = alert_level in ('warning', 'watch', 'advisory')
                    if is_active:
                        active_count += 1
                    volcanoes.append({
                        'name': v.get('site_name') or v.get('name') or 'Unknown',
                        'lat': float(lat_val) if lat_val is not None else None,
                        'lon': float(lon_val) if lon_val is not None else None,
                        'alert_level': alert_level,
                        'color_code': color,
                        'elevation_m': float(elev) if elev is not None else None,
                        'last_eruption': str(last_spray) if last_spray else '',
                        'region': v.get('region') or '',
                        'is_active': is_active
                    })
        except Exception as e:
            logger.warning("USGS volcano fetch failed: %s", e)
        # Returns: {volcanoes: [{name: str, lat: float, lon: float, alert_level: str, color_code: str, elevation_m: float|null, last_eruption: str, region: str, is_active: bool}], active_count: int, total_count: int}
        return {"volcanoes": volcanoes, "active_count": active_count, "total_count": len(volcanoes)}
    except HTTPException:
        raise
    except Exception:
        return {"volcanoes": [], "active_count": 0, "total_count": 0}

@router.get("/precursor/analysis")
async def precursor_analysis_get():
    _failed_sources = []
    import time, asyncio, os, logging
    from pathlib import Path
    from datetime import datetime
    logger = logging.getLogger("precursor")
    now = time.time()
    cache = _precursor_cache
    if cache["result"] and (now - cache["timestamp"] < 1800):
        return cache["result"]
    if cache["running"]:
        return cache["result"] or {"domain_reports": {}, "synthesis": "Analysis in progress...", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}
    cache["running"] = True
    try:
        import httpx
        persona_dir = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"
        async def load_persona(fn):
            p = persona_dir / fn
            return p.read_text(encoding="utf-8") if p.exists() else ""
        usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
        noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')
        marine_url = os.getenv('WAVEWATCH_III_URL', 'https://marine-api.open-meteo.com/v1/marine')
        async def fetch_usgs():
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(usgs_url)
                return r.json() if r.status_code == 200 else {}
        async def fetch_noaa_kp():
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                return r.json() if r.status_code == 200 else []
        async def fetch_noaa_plasma():
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                return r.json() if r.status_code == 200 else []
        async def fetch_noaa_mag():
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
                return r.json() if r.status_code == 200 else []
        async def fetch_marine():
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(f"{marine_url}?latitude=40&longitude=-40&current=wave_height,ocean_current_velocity,ocean_current_direction,sea_surface_temperature")
                return r.json() if r.status_code == 200 else {}
        quake_data, kp_data, plasma_data, mag_data, marine_data = await asyncio.gather(fetch_usgs(), fetch_noaa_kp(), fetch_noaa_plasma(), fetch_noaa_mag(), fetch_marine(), return_exceptions=True)
        quake_count = len(quake_data.get('features', [])) if not isinstance(quake_data, Exception) else 0
        kp_index = 0.0
        if not isinstance(kp_data, Exception) and isinstance(kp_data, list) and len(kp_data) > 1:
            valid_rows = [r for r in kp_data[1:] if r and len(r) > 1 and r[1] not in ('', None, '-')]
            if valid_rows:
                try: kp_index = float(valid_rows[-1][1])
                except Exception as _e:
                    _failed_sources.append(str(_e))
                    print(f"precursor_analysis_get upstream error: {_e}")
        solar_wind_speed = None
        plasma_density = None
        if not isinstance(plasma_data, Exception) and isinstance(plasma_data, list) and len(plasma_data) > 1:
            valid = [r for r in plasma_data[1:] if r and len(r) > 2 and r[2] not in ('', None, '-')]
            if valid:
                try: solar_wind_speed = float(valid[-1][2]); plasma_density = float(valid[-1][1])
                except Exception as _e:
                    _failed_sources.append(str(_e))
                    print(f"precursor_analysis_get upstream error: {_e}")
        bz_gsm = None
        if not isinstance(mag_data, Exception) and isinstance(mag_data, list) and len(mag_data) > 1:
            valid = [r for r in mag_data[1:] if r and len(r) > 3 and r[3] not in ('', None, '-')]
            if valid:
                try: bz_gsm = float(valid[-1][3])
                except Exception as _e:
                    _failed_sources.append(str(_e))
                    print(f"precursor_analysis_get upstream error: {_e}")
        sst = None; wave_h = None; cur_speed = None; cur_dir = None
        if not isinstance(marine_data, Exception) and isinstance(marine_data, dict):
            cur = marine_data.get('current', {})
            sst = cur.get('sea_surface_temperature')
            wave_h = cur.get('wave_height')
            cur_speed = cur.get('ocean_current_velocity')
            cur_dir = cur.get('ocean_current_direction')
        data_block_seismic = f"Seismic baseline: {quake_count} M2.5+ events globally in past 7 days. Kp={kp_index}. Solar wind speed={solar_wind_speed} km/s. Plasma density={plasma_density}. IMF Bz={bz_gsm} nT. SST North Atlantic={sst}C. Wave height={wave_h}m. Current speed={cur_speed} m/s dir={cur_dir} deg. UTC={datetime.utcnow().strftime('%Y-%m-%dT%H:%M:%SZ')}"
        lena_system = await load_persona("dr_lena_vance.md")
        synthesis_result = {"text": ""}
        import re
        def strip_md(text):
            text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
            text = re.sub(r'\*(.*?)\*', r'\1', text)
            text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
            text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)
            text = re.sub(r'`([^`]*)`', r'\1', text)
            return text.strip()
        synthesis_text = strip_md(synthesis_result.get('text', '') if isinstance(synthesis_result, dict) else '')
        domain_reports = {"Dr. Lena Vance": synthesis_text}
        result = {"domain_reports": domain_reports, "synthesis": synthesis_text, "convergence_score": min(10.0, quake_count / 50.0 + kp_index * 0.5), "anomalies": [], "timestamp": datetime.utcnow().isoformat() + "Z"}
        cache.update({"result": result, "timestamp": time.time(), "running": False})
        return result
    except HTTPException:
        raise
    except Exception as e:
        cache["running"] = False
        logger.warning("Precursor analysis failed: %s", e)
        if len(_failed_sources) >= 3:
            raise HTTPException(status_code=503, detail=f"All 3 upstream sources failed for precursor_analysis_get: {_failed_sources}")
        return {"domain_reports": {}, "synthesis": "Analysis temporarily unavailable.", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}

@router.post("/precursor/analysis")
async def precursor_analysis_post():
    _precursor_cache["timestamp"] = 0.0
    _precursor_cache["result"] = None
    return await precursor_analysis_get()

@router.get("/precursor/analysis")
async def precursor_analysis():
    import httpx, os, asyncio, time, logging
    from pathlib import Path
    from datetime import datetime
    from fastapi import HTTPException

    logger = logging.getLogger("precursor")
    global _precursor_cache

    now = time.time()
    if _precursor_cache.get("result") and (now - _precursor_cache.get("timestamp", 0.0) < 1800):
        return _precursor_cache["result"]
    if _precursor_cache.get("running"):
        return _precursor_cache.get("result") or {"domain_reports": {}, "synthesis": "Analysis in progress...", "timestamp": "", "convergence_score": 0.0, "anomalies": []}

    _precursor_cache["running"] = True
    try:
        persona_dir = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence"

        def load_persona(filename):
            p = persona_dir / filename
            return p.read_text(encoding="utf-8") if p.exists() else ""

        def strip_markdown(text):
            import re
            text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
            text = re.sub(r'\*(.*?)\*', r'\1', text)
            text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
            text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)
            text = re.sub(r'`([^`]*)`', r'\1', text)
            return text.strip()

        usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
        noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')
        marine_url = os.getenv('WAVEWATCH_III_URL', 'https://marine-api.open-meteo.com/v1/marine')

        async def fetch_usgs():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(usgs_url)
                    if r.status_code == 200:
                        feats = r.json().get("features", [])
                        quakes = []
                        for f in feats[:50]:
                            p = f.get("properties", {}) or {}
                            g = f.get("geometry", {}) or {}
                            co = g.get("coordinates", [0, 0, 0])
                            quakes.append({"mag": float(p.get("mag") or 0), "depth": float(co[2] or 0), "place": p.get("place", ""), "lat": co[1], "lon": co[0]})
                        return quakes
            except Exception as e:
                logger.warning("Precursor USGS fail: %s", e)
            return []

        async def fetch_noaa_kp():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                    if r.status_code == 200:
                        data = r.json()
                        valid = [row for row in data[1:] if len(row) > 1 and row[1] not in ('', None, '-')]
                        if valid:
                            return float(valid[-1][1])
            except Exception as e:
                logger.warning("Precursor NOAA Kp fail: %s", e)
            return 0.0

        async def fetch_noaa_plasma():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                    if r.status_code == 200:
                        data = r.json()
                        valid = [row for row in data[1:] if len(row) > 2 and row[2] not in ('', None, '-')]
                        if valid:
                            return {"speed": float(valid[-1][2]), "density": float(valid[-1][1])}
            except Exception as e:
                logger.warning("Precursor NOAA plasma fail: %s", e)
            return {"speed": 0.0, "density": 0.0}

        async def fetch_ocean():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{marine_url}?latitude=40&longitude=-40&current=sea_surface_temperature,wave_height,ocean_current_velocity,ocean_current_direction")
                    if r.status_code == 200:
                        cur = r.json().get("current", {})
                        return {"sst": float(cur.get("sea_surface_temperature") or 0), "wave_h": float(cur.get("wave_height") or 0), "current_v": float(cur.get("ocean_current_velocity") or 0), "current_d": float(cur.get("ocean_current_direction") or 0)}
            except Exception as e:
                logger.warning("Precursor ocean fail: %s", e)
            return {"sst": 0.0, "wave_h": 0.0, "current_v": 0.0, "current_d": 0.0}

        usgs_data, kp_data, plasma_data, ocean_data = await asyncio.gather(fetch_usgs(), fetch_noaa_kp(), fetch_noaa_plasma(), fetch_ocean(), return_exceptions=True)
        if isinstance(usgs_data, Exception): usgs_data = []
        if isinstance(kp_data, Exception): kp_data = 0.0
        if isinstance(plasma_data, Exception): plasma_data = {"speed": 0.0, "density": 0.0}
        if isinstance(ocean_data, Exception): ocean_data = {"sst": 0.0, "wave_h": 0.0, "current_v": 0.0, "current_d": 0.0}

        quake_count = len(usgs_data) if isinstance(usgs_data, list) else 0
        high_mag_events = [q for q in (usgs_data if isinstance(usgs_data, list) else []) if q.get("mag", 0) >= 4.5]
        deep_events = [q for q in (usgs_data if isinstance(usgs_data, list) else []) if q.get("depth", 0) > 100]

        data_block_seismic = f"Seismic Data: {quake_count} M2.5+ events this week. High-magnitude (M4.5+) events: {len(high_mag_events)}. Deep events (>100km): {len(deep_events)}. Recent notable: {[q['place'] for q in (usgs_data[:5] if isinstance(usgs_data, list) else [])]}"
        data_block_space = f"Space Weather: Kp={kp_data}, Solar wind speed={plasma_data.get('speed',0)} km/s, density={plasma_data.get('density',0)} n/cc"
        data_block_ocean = f"Ocean: SST={ocean_data.get('sst',0)}C, Wave height={ocean_data.get('wave_h',0)}m, Current velocity={ocean_data.get('current_v',0)} m/s dir={ocean_data.get('current_d',0)}deg"

        lena_system = load_persona("dr_lena_vance.md")
        model_name = os.getenv('QWEN_PLUS_MODEL', 'qwen4-max')

        try:
            from core.llm_client import call_llm_async
            lena_res = {"text": ""}
            domain_reports = {"Dr. Lena Vance": strip_markdown(lena_res.get("text", "") if isinstance(lena_res, dict) else str(lena_res))}
        except Exception as e:
            logger.warning("Lena LLM call failed: %s", e)
            domain_reports = {"Dr. Lena Vance": f"Seismic baseline: {quake_count} M2.5+ events detected globally over the past 7 days with {len(high_mag_events)} high-magnitude events."}

        try:
            julian_system = load_persona("julian_rourke.md")
            julian_res = {"text": ""}
            domain_reports["Julian Rourke"] = strip_markdown(julian_res.get("text", "") if isinstance(julian_res, dict) else str(julian_res))
        except Exception as e:
            logger.warning("Rourke LLM call failed: %s", e)
            domain_reports["Julian Rourke"] = f"Geomagnetic state: Kp index at {kp_data}, solar wind {plasma_data.get('speed',0)} km/s."

        try:
            kai_system = load_persona("marin_kai.md")
            kai_res = {"text": ""}
            domain_reports["Marin Kai"] = strip_markdown(kai_res.get("text", "") if isinstance(kai_res, dict) else str(kai_res))
        except Exception as e:
            logger.warning("Kai LLM call failed: %s", e)
            domain_reports["Marin Kai"] = f"Oceanic conditions: SST {ocean_data.get('sst',0)}C, wave height {ocean_data.get('wave_h',0)}m."

        synthesis_prompt = f"DOMAIN REPORTS:\n\n{'---'.join([f'{k}: {v}' for k,v in domain_reports.items()])}\n\nIdentify convergent precursor signals across all domains. Score risk 1-10. Output sections: [CONVERGENT SIGNALS], [RISK ASSESSMENT], [72H OUTLOOK], [CONFIDENCE], [WATCH ZONES]. When writing [WATCH ZONES], reference only real geographic regions, named fault systems, named subduction zones, named volcanic arcs, or named ocean basins with their approximate lat/lon bounding box. NEVER use invented alphanumeric codes like Sector 4-B or Zone 9-C."

        try:
            synth_res = {"text": ""}
            synthesis = strip_markdown(synth_res.get("text", "") if isinstance(synth_res, dict) else str(synth_res))
        except Exception as e:
            logger.warning("Synthesis LLM call failed: %s", e)
            synthesis = f"Cross-domain assessment based on {quake_count} seismic events, Kp={kp_data}, and oceanic monitoring data. Risk level moderate-normal."

        anomalies = []
        if len(high_mag_events) > 3:
            anomalies.append(f"Elevated high-magnitude seismicity: {len(high_mag_events)} M4.5+ events this week")
        if kp_data >= 5:
            anomalies.append(f"Elevated geomagnetic activity: Kp={kp_data}")
        if abs(ocean_data.get("sst", 0)) > 25:
            anomalies.append(f"SST anomaly detected: {ocean_data.get('sst',0)}C")

        result = {
            "domain_reports": domain_reports,
            "synthesis": synthesis,
            "convergence_score": min(10.0, float(quake_count * 0.01 + len(high_mag_events) * 0.5 + (kp_data * 0.3))),
            "anomalies": anomalies,
            "timestamp": datetime.utcnow().isoformat() + "Z"
        }
        _precursor_cache.update({"result": result, "timestamp": time.time(), "running": False})
        return result
    except HTTPException:
        raise
    except Exception as e:
        logger.error("Precursor analysis unexpected error: %s", e)
        _precursor_cache["running"] = False
        return {"domain_reports": {}, "synthesis": "Service temporarily unavailable", "convergence_score": 0.0, "anomalies": [], "timestamp": ""}
    finally:
        _precursor_cache["running"] = False

@router.post("/precursor/analysis")
async def precursor_analysis_refresh():
    global _precursor_cache
    _precursor_cache["timestamp"] = 0.0
    _precursor_cache["result"] = None
    return await precursor_analysis()