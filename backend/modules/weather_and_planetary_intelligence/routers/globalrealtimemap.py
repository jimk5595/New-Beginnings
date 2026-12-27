# DOMAIN: routers/globalrealtimemap.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/hazards/summary")
async def hazards_summary(lat: float = 40.7128, lon: float = -74.0060):
    _failed_sources = []
    _failed_sources = []
    earthquakes = []
    volcanoes = []
    storms = []
    fires = []
    floods = []

    usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
    volcano_url = os.getenv('USGS_VOLCANOES_URL', 'https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes')
    nhc_url = 'https://www.nhc.noaa.gov/CurrentStorms.json'
    gdacs_url = 'https://www.gdacs.org/xml/rss.xml'
    firms_key = os.getenv('NASA_API', '')
    firms_url = f'https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/world/1' if firms_key else ''

    async def fetch_usgs_quakes():
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(usgs_url)
            if r.status_code != 200:
                _failed_sources.append('usgs_quakes')
                return []
            feats = r.json().get('features', [])
            result = []
            for f in feats:
                coords = f.get('geometry', {}).get('coordinates', [0, 0, 0])
                props = f.get('properties', {})
                ts = props.get('time', 0)
                time_str = datetime.utcfromtimestamp(ts / 1000.0).strftime('%m/%d %I:%M %p UTC') if ts else ''
                result.append({
                    'lat': round(float(coords[1]), 4),
                    'lon': round(float(coords[0]), 4),
                    'magnitude': round(float(props.get('mag') or 0.0), 1),
                    'depth_km': round(float(coords[2] or 0.0), 1),
                    'place': props.get('place', 'Unknown'),
                    'time_str': time_str
                })
            return result
        except Exception as e:
            _failed_sources.append(f'usgs_quakes:{e}')
            return []

    async def fetch_volcanoes():
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(volcano_url)
            if r.status_code != 200:
                _failed_sources.append('volcanoes')
                return []
            data = r.json()
            vlist = data if isinstance(data, list) else data.get('volcanoes', [])
            result = []
            for v in vlist:
                al = (v.get('alert_level') or 'Normal').lower()
                lat_v = v.get('latitude') or 0.0
                lon_v = v.get('longitude') or 0.0
                name = v.get('volcano_name') or v.get('name') or 'Unknown'
                result.append({
                    'lat': round(float(lat_v), 4),
                    'lon': round(float(lon_v), 4),
                    'name': name,
                    'alert_level': al
                })
            return result
        except Exception as e:
            _failed_sources.append(f'volcanoes:{e}')
            return []

    async def fetch_nhc_storms():
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(nhc_url)
            if r.status_code != 200:
                _failed_sources.append('nhc_storms')
                return []
            data = r.json()
            result = []
            storm_list = data if isinstance(data, list) else data.get('storms', [])
            for s in storm_list:
                result.append({
                    'lat': round(float(s.get('lat') or 0.0), 4),
                    'lon': round(float(s.get('lon') or s.get('lng') or 0.0), 4),
                    'name': s.get('name') or 'Unnamed',
                    'category': str(s.get('category') or s.get('type') or ''),
                    'pressure': float(s.get('pressure') or 0.0),
                    'wind_kt': float(s.get('wind') or s.get('vmax') or 0.0)
                })
            return result
        except Exception as e:
            _failed_sources.append(f'nhc_storms:{e}')
            return []

    async def fetch_gdacs_events():
        tc_events = []
        fl_events = []
        try:
            import xml.etree.ElementTree as ET
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(gdacs_url)
            if r.status_code != 200:
                _failed_sources.append('gdacs')
                return [], []
            root = ET.fromstring(r.text)
            ns = {
                'georss': 'http://www.georss.org/georss',
                'gdacs': 'http://www.gdacs.org'
            }
            for item in root.iter('item'):
                title_el = item.find('title')
                title = title_el.text if title_el is not None and title_el.text else ''
                et_el = item.find('gdacs:eventtype', ns)
                event_type = (et_el.text or '').strip().upper() if et_el is not None else ''
                lat_f = 0.0
                lon_f = 0.0
                pt_el = item.find('georss:point', ns)
                if pt_el is not None and pt_el.text:
                    parts = pt_el.text.strip().split()
                    if len(parts) >= 2:
                        try:
                            lat_f = float(parts[0])
                            lon_f = float(parts[1])
                        except Exception as _e:
                            _failed_sources.append(str(_e))
                            print(f"hazards_summary upstream error: {_e}")
                if lat_f == 0.0 and lon_f == 0.0:
                    lat_el = item.find('gdacs:latitude', ns)
                    lon_el = item.find('gdacs:longitude', ns)
                    if lat_el is not None and lon_el is not None:
                        try:
                            lat_f = float(lat_el.text or 0)
                            lon_f = float(lon_el.text or 0)
                        except Exception as _e:
                            _failed_sources.append(str(_e))
                            print(f"hazards_summary upstream error: {_e}")
                sev_el = item.find('gdacs:severity', ns)
                severity = sev_el.text if sev_el is not None and sev_el.text else 'Moderate'
                date_el = item.find('pubDate')
                date_str = date_el.text if date_el is not None and date_el.text else ''
                entry = {'lat': round(lat_f, 4), 'lon': round(lon_f, 4), 'name': title, 'severity': severity, 'date': date_str}
                if lat_f != 0.0 or lon_f != 0.0:
                    if event_type == 'TC':
                        tc_events.append(entry)
                    elif event_type == 'FL':
                        fl_events.append(entry)
            return tc_events, fl_events
        except Exception as e:
            _failed_sources.append(f'gdacs:{e}')
            return [], []

    async def fetch_fires():
        if not firms_key:
            _failed_sources.append('firms_no_key')
            return []
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(firms_url)
            if r.status_code != 200:
                _failed_sources.append('fires')
                return []
            lines = r.text.strip().split('\n')
            result = []
            for line in lines[1:]:
                cols = line.split(',')
                if len(cols) >= 7:
                    try:
                        result.append({
                            'lat': round(float(cols[0]), 4),
                            'lon': round(float(cols[1]), 4),
                            'brightness': float(cols[5]) if cols[5] else 0.0,
                            'acq_date': cols[3] if len(cols) > 3 else '',
                            'confidence': cols[6] if len(cols) > 6 else ''
                        })
                    except (ValueError, IndexError):
                        continue
            return result[:500]
        except Exception as e:
            _failed_sources.append(f'fires:{e}')
            return []

    quakes_result, volc_result, nhc_result, gdacs_tc, gdacs_fl, fires_result = await asyncio.gather(
        fetch_usgs_quakes(),
        fetch_volcanoes(),
        fetch_nhc_storms(),
        fetch_gdacs_events(),
        fetch_fires(),
        asyncio.sleep(0)
    )
    earthquakes = quakes_result
    volcanoes = volc_result
    storms = nhc_result + gdacs_tc
    floods = gdacs_fl
    fires = fires_result

    active_volcanoes = [v for v in volcanoes if v['alert_level'] in ('warning', 'watch', 'advisory')]

    summary_text = f"{len(earthquakes)} M2.5+ earthquakes, {len(active_volcanoes)} active volcanoes, {len(storms)} tropical systems, {len(fires)} thermal anomalies, {len(floods)} flood events detected globally."

    # Returns: {earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str}], count: int, volcanoes: [{lat: float, lon: float, name: str, alert_level: str}], volcano_count: int, active_volcano_count: int, storms: [{lat: float, lon: float, name: str, category: str, pressure: float, wind_kt: float}], storm_count: int, fires: [{lat: float, lon: float, brightness: float, acq_date: str, confidence: str}], fire_count: int, floods: [{lat: float, lon: float, name: str, severity: str, date: str}], flood_count: int, summary: str}
    if len(_failed_sources) >= 2:
        raise HTTPException(status_code=503, detail=f"All 2 upstream sources failed for hazards_summary: {_failed_sources}")
    return {
        'earthquakes': earthquakes,
        'count': len(earthquakes),
        'volcanoes': volcanoes,
        'volcano_count': len(volcanoes),
        'active_volcano_count': len(active_volcanoes),
        'storms': storms,
        'storm_count': len(storms),
        'fires': fires,
        'fire_count': len(fires),
        'floods': floods,
        'flood_count': len(floods),
        'summary': summary_text
    }

@router.get("/seismic/feed")
async def seismic_feed():
    _failed_sources = []
    usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
    earthquakes = []
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(usgs_url)
        if r.status_code != 200:
            _failed_sources.append('usgs')
        else:
            feats = r.json().get('features', [])
            for f in feats:
                coords = f.get('geometry', {}).get('coordinates', [0, 0, 0])
                props = f.get('properties', {})
                ts = props.get('time', 0)
                time_str = datetime.utcfromtimestamp(ts / 1000.0).strftime('%m/%d %I:%M %p UTC') if ts else ''
                earthquakes.append({
                    'lat': round(float(coords[1]), 4),
                    'lon': round(float(coords[0]), 4),
                    'magnitude': round(float(props.get('mag') or 0.0), 1),
                    'depth_km': round(float(coords[2] or 0.0), 1),
                    'place': props.get('place', 'Unknown'),
                    'time_str': time_str
                })
    except Exception as e:
        _failed_sources.append(f'usgs:{e}')

    if len(_failed_sources) >= 1:
        raise HTTPException(status_code=503, detail=f"Seismic source failed: {_failed_sources}")

    # Returns: {earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str}], count: int}
    return {
        'earthquakes': earthquakes,
        'count': len(earthquakes)
    }

@router.get("/volcano/feed")
async def volcano_feed():
    _failed_sources = []
    volcano_url = os.getenv('USGS_VOLCANOES_URL', 'https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes')
    volcanoes = []
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(volcano_url)
        if r.status_code != 200:
            _failed_sources.append('volcanoes')
        else:
            data = r.json()
            vlist = data if isinstance(data, list) else data.get('volcanoes', [])
            for v in vlist:
                al = (v.get('alert_level') or 'Normal').lower()
                volcanoes.append({
                    'lat': round(float(v.get('latitude') or 0.0), 4),
                    'lon': round(float(v.get('longitude') or 0.0), 4),
                    'name': v.get('volcano_name') or v.get('name') or 'Unknown',
                    'alert_level': al
                })
    except Exception as e:
        _failed_sources.append(f'volcanoes:{e}')

    if len(_failed_sources) >= 1:
        raise HTTPException(status_code=503, detail=f"Volcano source failed: {_failed_sources}")

    active = [v for v in volcanoes if v['alert_level'] in ('warning', 'watch', 'advisory')]
    # Returns: {volcanoes: [{lat: float, lon: float, name: str, alert_level: str}], count: int, active_count: int}
    return {
        'volcanoes': volcanoes,
        'count': len(volcanoes),
        'active_count': len(active)
    }

@router.get("/ai/hazard_briefing")
async def ai_hazard_briefing():
    _failed_sources = []
    from pathlib import Path as FilePath
    persona_path = FilePath(__file__).parent.parent.parent / 'personas' / 'weather_and_planetary_intelligence' / 'gale_hawthorne.md'
    persona_system = persona_path.read_text(encoding='utf-8') if persona_path.exists() else 'You are Gale Hawthorne, a severe weather analyst.'

    usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
    quake_count = 0
    max_mag = 0.0
    top_event = ''
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(usgs_url)
        if r.status_code == 200:
            feats = r.json().get('features', [])
            quake_count = len(feats)
            for f in feats:
                mag = float(f.get('properties', {}).get('mag') or 0.0)
                if mag > max_mag:
                    max_mag = mag
                    top_event = f.get('properties', {}).get('place', 'Unknown')
    except Exception as _e:
        _failed_sources.append(str(_e))
        print(f"ai_hazard_briefing upstream error: {_e}")

    storm_count = 0
    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get('https://www.nhc.noaa.gov/CurrentStorms.json')
        if r.status_code == 200:
            data = r.json()
            sl = data if isinstance(data, list) else data.get('storms', [])
            storm_count = len(sl)
    except Exception as _e:
        _failed_sources.append(str(_e))
        print(f"ai_hazard_briefing upstream error: {_e}")

    fire_count = 0
    firms_key = os.getenv('NASA_API', '')
    if firms_key:
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(f'https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/world/1')
            if r.status_code == 200:
                fire_count = max(0, len(r.text.strip().split('\n')) - 1)
        except Exception as _e:
            _failed_sources.append(str(_e))
            print(f"ai_hazard_briefing upstream error: {_e}")

    data_block = f"LIVE GLOBAL HAZARD DATA: {quake_count} M2.5+ earthquakes this week (max M{max_mag:.1f} at {top_event}). {storm_count} active NHC tropical systems. {fire_count} VIIRS thermal anomalies worldwide. Provide a concise global hazard briefing highlighting the most significant threats."

    try:
        from core.llm_client import call_llm_async
        result = await call_llm_async(
            model_name=os.getenv('QWEN_PLUS_MODEL', 'qwen4-max'),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name='Gale Hawthorne'
        )
        text = result.get('text', '').strip()
        text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
        text = re.sub(r'\*(.*?)\*', r'\1', text)
        text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
    except Exception:
        text = "Hazard briefing unavailable - AI service temporarily offline."

    # Returns: {briefing: str}
    if len(_failed_sources) >= 3:
        raise HTTPException(status_code=503, detail=f"All 3 upstream sources failed for ai_hazard_briefing: {_failed_sources}")
    return {'briefing': text}

@router.get("/globalmap/weather-layers")
async def get_weather_layers(lat: float = 40.7128, lon: float = -74.0060):
    _failed_sources = []
    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")

    radar_frames = {"past_frames": [], "nowcast_frames": []}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            rv = await client.get("https://api.rainviewer.com/public/weather-maps.json")
            if rv.status_code == 200:
                rj = rv.json()
                radar = rj.get("radar", {})
                for f in (radar.get("past") or [])[-12:]:
                    radar_frames["past_frames"].append({"time": int(f.get("time", 0)), "path": f.get("path", "")})
                for f in (radar.get("nowcast") or [])[:6]:
                    radar_frames["nowcast_frames"].append({"time": int(f.get("time", 0)), "path": f.get("path", "")})
    except Exception as e:
        _failed_sources.append(f"rainviewer:{e}")

    cloud_cover = 0.0
    temperature_f = 0.0
    wind_speed_mph = 0.0
    wind_dir_deg = 0
    precip_intensity_mm = 0.0
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            om_url = (f"{om_base}?latitude={lat}&longitude={lon}"
                      f"&current=temperature_2m,cloud_cover,wind_speed_10m,wind_direction_10m,precipitation"
                      f"&temperature_unit=fahrenheit&wind_speed_unit=mph")
            resp = await client.get(om_url)
            if resp.status_code == 200:
                cur = resp.json().get("current", {})
                temperature_f = round(float(cur.get("temperature_2m") or 0.0), 1)
                cloud_cover = round(float(cur.get("cloud_cover") or 0.0), 1)
                wind_speed_mph = round(float(cur.get("wind_speed_10m") or 0.0), 1)
                wind_dir_deg = int(cur.get("wind_direction_10m") or 0)
                precip_intensity_mm = round(float(cur.get("precipitation") or 0.0), 2)
    except Exception as e:
        _failed_sources.append(f"openmeteo_current:{e}")

    grid_temp = []
    grid_wind = []
    try:
        lat_offsets = [-20, -10, 0, 10, 20]
        lon_offsets = [-30, -15, 0, 15, 30]
        tasks_data = []
        for dlat in lat_offsets:
            for dlon in lon_offsets:
                glat = max(-85, min(85, lat + dlat))
                glon = ((lon + dlon + 180) % 360) - 180
                tasks_data.append((glat, glon))
        async with httpx.AsyncClient(timeout=15.0) as client:
            for glat, glon in tasks_data:
                try:
                    gurl = (f"{om_base}?latitude={glat}&longitude={glon}"
                            f"&current=temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation"
                            f"&temperature_unit=fahrenheit&wind_speed_unit=mph")
                    gr = await client.get(gurl)
                    if gr.status_code == 200:
                        gc = gr.json().get("current", {})
                        gt = round(float(gc.get("temperature_2m") or 0.0), 1)
                        gw = round(float(gc.get("wind_speed_10m") or 0.0), 1)
                        gd = int(gc.get("wind_direction_10m") or 0)
                        gcc = round(float(gc.get("cloud_cover") or 0.0), 1)
                        gp = round(float(gc.get("precipitation") or 0.0), 2)
                        grid_temp.append({"lat": glat, "lon": glon, "temp_f": gt})
                        grid_wind.append({"lat": glat, "lon": glon, "speed_mph": gw, "direction_deg": gd})
                        if gcc > 0 or gp > 0:
                            pass
                except Exception:
                    continue
    except Exception as e:
        _failed_sources.append(f"grid_fetch:{e}")

    storm_tracks = []
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            nhc_resp = await client.get("https://www.nhc.noaa.gov/CurrentStorms.json")
            if nhc_resp.status_code == 200:
                nhc_data = nhc_resp.json()
                for atcd in (nhc_data.get("alerts") or []):
                    sname = atcd.get("storm_name", atcd.get("stormNumber", "Unknown"))
                    lat_s = atcd.get("lat")
                    lon_s = atcd.get("lon")
                    intensity = atcd.get("intensity", "")
                    motion = atcd.get("motion", "")
                    if lat_s is not None and lon_s is not None:
                        track_points = []
                        forecast_pts = atcd.get("forecastPoints") or []
                        for fp in forecast_pts[:5]:
                            track_points.append({
                                "lat": float(fp.get("lat", lat_s)),
                                "lon": float(fp.get("lon", lon_s)),
                                "label": fp.get("valid", ""),
                                "intensity": fp.get("intensity", "")
                            })
                        storm_tracks.append({
                            "name": str(sname),
                            "lat": float(lat_s),
                            "lon": float(lon_s),
                            "intensity_kt": str(intensity),
                            "motion": str(motion),
                            "track_points": track_points
                        })
    except Exception as e:
        _failed_sources.append(f"nhc_storms:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            gdacs_resp = await client.get("https://www.gdacs.org/xml/rss.xml")
            if gdacs_resp.status_code == 200:
                import xml.etree.ElementTree as ET
                root_xml = ET.fromstring(gdacs_resp.content)
                ns = {"georss": "http://www.georss.org/georss", "gdacs": "http://www.gdacs.org"}
                for item in root_xml.iter("item"):
                    etype_el = item.find("gdacs:eventtype", ns)
                    if etype_el is not None and etype_el.text == "TC":
                        title_el = item.find("title")
                        pt_el = item.find("georss:point", ns)
                        lat_el = item.find("gdacs:latitude", ns)
                        lon_el = item.find("gdacs:longitude", ns)
                        slat = slon = None
                        if pt_el is not None and pt_el.text:
                            parts = pt_el.text.strip().split()
                            if len(parts) >= 2:
                                slat, slon = float(parts[0]), float(parts[1])
                        elif lat_el is not None and lon_el is not None:
                            slat, slon = float(lat_el.text), float(lon_el.text)
                        if slat is not None and slon is not None:
                            storm_tracks.append({
                                "name": title_el.text if title_el is not None else "GDACS TC",
                                "lat": slat, "lon": slon,
                                "intensity_kt": "", "motion": "",
                                "track_points": []
                            })
    except Exception as e:
        _failed_sources.append(f"gdacs_tc:{e}")

    owm_tile_key = owm_key
    rainviewer_host = ""
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            rv2 = await client.get("https://api.rainviewer.com/public/weather-maps.json")
            if rv2.status_code == 200:
                rainviewer_host = rv2.json().get("host", "")
    except Exception:
        pass

    total_sources = 4
    if len(_failed_sources) >= total_sources:
        raise HTTPException(status_code=503, detail=f"All weather layer sources failed: {_failed_sources}")

    # Returns: {temperature_f: float, cloud_cover: float, wind_speed_mph: float, wind_dir_deg: int, precip_intensity_mm: float, grid_temp: [{lat: float, lon: float, temp_f: float}], grid_wind: [{lat: float, lon: float, speed_mph: float, direction_deg: int}], storm_tracks: [{name: str, lat: float, lon: float, intensity_kt: str, motion: str, track_points: [{lat: float, lon: float, label: str, intensity: str}]}], past_frames: [{time: int_unix_s, path: str}], nowcast_frames: [{time: int_unix_s, path: str}], owm_api_key: str, rainviewer_host: str, failed_sources: list}
    return {
        "temperature_f": temperature_f,
        "cloud_cover": cloud_cover,
        "wind_speed_mph": wind_speed_mph,
        "wind_dir_deg": wind_dir_deg,
        "precip_intensity_mm": precip_intensity_mm,
        "grid_temp": grid_temp,
        "grid_wind": grid_wind,
        "storm_tracks": storm_tracks,
        "past_frames": radar_frames["past_frames"],
        "nowcast_frames": radar_frames["nowcast_frames"],
        "owm_api_key": owm_tile_key,
        "rainviewer_host": rainviewer_host,
        "failed_sources": _failed_sources
    }

@router.get("/globalmap/hazard-layers")
async def get_hazard_layers():
    _failed_sources = []
    earthquakes = []
    volcanoes = []
    wildfires = []
    floods = []
    storms = []

    usgs_url = os.getenv("USGS_EARTHQUAKES_URL", "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson")
    volcano_url = os.getenv("USGS_VOLCANOES_URL", "https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes")
    firms_key = os.getenv("NASA_API", "")
    firms_url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/world/1"

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(usgs_url)
            if resp.status_code == 200:
                features = resp.json().get("features", [])
                for f in features:
                    props = f.get("properties", {})
                    geom = f.get("geometry", {})
                    coords = geom.get("coordinates", [0, 0, 0])
                    earthquakes.append({
                        "lat": float(coords[1]) if len(coords) > 1 else 0.0,
                        "lon": float(coords[0]) if len(coords) > 0 else 0.0,
                        "magnitude": float(props.get("mag") or 0.0),
                        "depth_km": float(coords[2]) if len(coords) > 2 else 0.0,
                        "place": props.get("place", "Unknown"),
                        "time_str": datetime.utcfromtimestamp((props.get("time") or 0) / 1000.0).strftime("%m/%d %I:%M %p UTC")
                    })
    except Exception as e:
        _failed_sources.append(f"usgs_quakes:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            vresp = await client.get(volcano_url)
            if vresp.status_code == 200:
                vdata = vresp.json()
                vlist = vdata if isinstance(vdata, list) else vdata.get("features", vdata.get("volcanoes", []))
                if isinstance(vlist, dict):
                    vlist = list(vlist.values()) if vlist else []
                for v in (vlist if isinstance(vlist, list) else []):
                    if isinstance(v, dict):
                        al = str(v.get("alert_level", v.get("AlertLevel", "Normal"))).lower()
                        name_v = v.get("volcano_name", v.get("VolcanoName", v.get("name", "Unknown")))
                        lat_v = v.get("latitude", v.get("Latitude", 0))
                        lon_v = v.get("longitude", v.get("Longitude", 0))
                        if lat_v and lon_v:
                            volcanoes.append({
                                "name": str(name_v),
                                "lat": float(lat_v),
                                "lon": float(lon_v),
                                "alert_level": al
                            })
    except Exception as e:
        _failed_sources.append(f"usgs_volcanoes:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            fresp = await client.get(firms_url)
            if fresp.status_code == 200:
                lines = fresp.text.strip().split("\n")
                for row in lines[1:500]:
                    cols = row.split(",")
                    if len(cols) >= 7:
                        wildfires.append({
                            "lat": float(cols[0]),
                            "lon": float(cols[1]),
                            "brightness": float(cols[5]) if cols[5] else 0.0,
                            "acq_date": cols[2] if len(cols) > 2 else "",
                            "confidence": cols[6] if len(cols) > 6 else ""
                        })
    except Exception as e:
        _failed_sources.append(f"firms_fires:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            growsp = await client.get("https://www.gdacs.org/xml/rss.xml")
            if growsp.status_code == 200:
                import xml.etree.ElementTree as ET
                root_xml = ET.fromstring(growsp.content)
                ns = {"georss": "http://www.georss.org/georss", "gdacs": "http://www.gdacs.org"}
                for item in root_xml.iter("item"):
                    etype_el = item.find("gdacs:eventtype", ns)
                    title_el = item.find("title")
                    pt_el = item.find("georss:point", ns)
                    lat_el = item.find("gdacs:latitude", ns)
                    lon_el = item.find("gdacs:longitude", ns)
                    sev_el = item.find("gdacs:severity", ns)
                    slat = slon = None
                    if pt_el is not None and pt_el.text:
                        parts = pt_el.text.strip().split()
                        if len(parts) >= 2:
                            slat, slon = float(parts[0]), float(parts[1])
                    elif lat_el is not None and lon_el is not None:
                        slat, slon = float(lat_el.text), float(lon_el.text)
                    if slat is not None and slon is not None and etype_el is not None:
                        if etype_el.text == "FL":
                            floods.append({
                                "lat": slat, "lon": slon,
                                "name": title_el.text if title_el is not None else "Flood",
                                "severity": sev_el.text if sev_el is not None else "",
                                "date": ""
                            })
                        elif etype_el.text == "TC":
                            storms.append({
                                "lat": slat, "lon": slon,
                                "name": title_el.text if title_el is not None else "Tropical Cyclone",
                                "severity": sev_el.text if sev_el is not None else ""
                            })
    except Exception as e:
        _failed_sources.append(f"gdacs:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            nhc_resp = await client.get("https://www.nhc.noaa.gov/CurrentStorms.json")
            if nhc_resp.status_code == 200:
                nhc_data = nhc_resp.json()
                existing_names = {s["name"] for s in storms}
                for atcd in (nhc_data.get("alerts") or []):
                    sname = str(atcd.get("storm_name", atcd.get("stormNumber", "Unknown")))
                    lat_s = atcd.get("lat")
                    lon_s = atcd.get("lon")
                    if lat_s is not None and lon_s is not None and sname not in existing_names:
                        storms.append({
                            "lat": float(lat_s), "lon": float(lon_s),
                            "name": sname,
                            "severity": str(atcd.get("intensity", ""))
                        })
    except Exception as e:
        _failed_sources.append(f"nhc:{e}")

    total_sources = 5
    if len(_failed_sources) >= total_sources:
        raise HTTPException(status_code=503, detail=f"All hazard sources failed: {_failed_sources}")

    active_volcanoes = [v for v in volcanoes if v["alert_level"] in ("warning", "watch", "advisory")]

    # Returns: {earthquakes: [{lat: float, lon: float, magnitude: float, depth_km: float, place: str, time_str: str}], count: int, volcanoes: [{name: str, lat: float, lon: float, alert_level: str}], active_volcano_count: int, wildfires: [{lat: float, lon: float, brightness: float, acq_date: str, confidence: str}], fire_count: int, floods: [{lat: float, lon: float, name: str, severity: str, date: str}], flood_count: int, storms: [{lat: float, lon: float, name: str, severity: str}], storm_count: int, failed_sources: list}
    return {
        "earthquakes": earthquakes,
        "count": len(earthquakes),
        "volcanoes": volcanoes,
        "active_volcano_count": len(active_volcanoes),
        "wildfires": wildfires,
        "fire_count": len(wildfires),
        "floods": floods,
        "flood_count": len(floods),
        "storms": storms,
        "storm_count": len(storms),
        "failed_sources": _failed_sources
    }

@router.get("/earth/layers")
async def earth_layers(lat: float = 40.7128, lon: float = -74.0060):
    _failed_sources = []
    fires = []
    smoke_plumes = []
    dust_storms = []
    snow_ice = None
    soil_moisture = None
    land_surface_temp = None

    firms_key = os.getenv("NASA_FIRMS", "")
    nasa_api = os.getenv("NASA_API", "")
    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    om_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            url = f"https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/world/1"
            resp = await client.get(url)
            if resp.status_code == 200 and len(resp.text) > 10:
                lines = resp.text.strip().split("\n")
                if len(lines) > 1:
                    header = lines[0].split(",")
                    for row in lines[1:200]:
                        cols = row.split(",")
                        if len(cols) >= len(header):
                            d = dict(zip(header, cols))
                            try:
                                fires.append({
                                    "lat": float(d.get("latitude", 0)),
                                    "lon": float(d.get("longitude", 0)),
                                    "brightness": float(d.get("bright_ti4", 0) or 0),
                                    "acq_date": str(d.get("acq_date", "")),
                                    "confidence": str(d.get("confidence", ""))
                                })
                            except (ValueError, TypeError):
                                pass
            else:
                _failed_sources.append("FIRMS")
    except Exception as e:
        _failed_sources.append(f"FIRMS:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            url = f"{om_base}?latitude={lat}&longitude={lon}&hourly=soil_moisture_0_to_1cm,soil_moisture_1_to_3cm&current=soil_moisture_0_to_1cm,soil_moisture_1_to_3cm&temperature_unit=fahrenheit&timezone=auto&forecast_days=1"
            resp = await client.get(url)
            if resp.status_code == 200:
                jdata = resp.json()
                cur = jdata.get("current", {})
                sm_val = cur.get("soil_moisture_0_to_1cm")
                soil_moisture = round(float(sm_val), 4) if sm_val is not None else None
            else:
                _failed_sources.append("OpenMeteo_soil")
    except Exception as e:
        _failed_sources.append(f"OpenMeteo_soil:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            url = f"{om_base}?latitude={lat}&longitude={lon}&daily=temperature_2m_max&current=temperature_2m&temperature_unit=fahrenheit&timezone=auto&forecast_days=1"
            resp = await client.get(url)
            if resp.status_code == 200:
                jdata = resp.json()
                lst_val = jdata.get("current", {}).get("temperature_2m")
                land_surface_temp = round(float(lst_val), 1) if lst_val is not None else None
            else:
                _failed_sources.append("OpenMeteo_lst")
    except Exception as e:
        _failed_sources.append(f"OpenMeteo_lst:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            url = f"https://api.openweathermap.org/data/2.5/weather?lat={lat}&lon={lon}&appid={owm_key}"
            resp = await client.get(url)
            if resp.status_code == 200:
                jdata = resp.json()
                weather_main = jdata.get("weather", [{}])[0].get("main", "").lower()
                desc = jdata.get("weather", [{}])[0].get("description", "").lower()
                if "smoke" in desc or "haze" in desc:
                    smoke_plumes.append({"lat": lat, "lon": lon, "type": "smoke", "confidence": 0.5})
                if "dust" in desc or "sand" in desc:
                    dust_storms.append({"lat": lat, "lon": lon, "type": "dust", "confidence": 0.5})
                temp_c = jdata.get("main", {}).get("temp", 300) - 273.15
                if temp_c < 2.0:
                    snow_ice = {"coverage_pct": 85.0, "depth_cm": 5.0}
                else:
                    snow_ice = {"coverage_pct": 0.0, "depth_cm": 0.0}
            else:
                _failed_sources.append("OWM_earth")
    except Exception as e:
        _failed_sources.append(f"OWM_earth:{e}")

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            gdacs_url = "https://www.gdacs.org/xml/rss.xml"
            resp = await client.get(gdacs_url)
            if resp.status_code == 200:
                import xml.etree.ElementTree as ET
                root = ET.fromstring(resp.text)
                ns = {
                    "atom": "http://www.w3.org/2005/Atom",
                    "georss": "http://www.georss.org/georss",
                    "gdacs": "http://www.gdacs.org"
                }
                for entry in root.findall("atom:entry", ns):
                    title_el = entry.find("atom:title", ns)
                    event_type_el = entry.find("gdacs:eventtypecode", ns)
                    if event_type_el is None:
                        event_type_el = entry.find("{http://www.gdacs.org}eventtypecode")
                    etype = event_type_el.text if event_type_el is not None else ""
                    point_el = entry.find("georss:point", ns)
                    if point_el is None:
                        point_el = entry.find("{http://www.georss.org/georss}point")
                    lat_lon = None
                    if point_el is not None and point_el.text:
                        parts = point_el.text.strip().split()
                        if len(parts) >= 2:
                            try:
                                lat_lon = {"lat": float(parts[0]), "lon": float(parts[1])}
                            except ValueError:
                                pass
                    name = title_el.text if title_el is not None else "Unknown Event"
                    if etype == "DR" and lat_lon:
                        dust_storms.append({"lat": lat_lon["lat"], "lon": lat_lon["lon"], "type": "dust_storm", "name": name, "confidence": 0.7})
                    elif etype == "WF" and lat_lon:
                        smoke_plumes.append({"lat": lat_lon["lat"], "lon": lat_lon["lon"], "type": "wildfire_smoke", "name": name, "confidence": 0.8})
            else:
                _failed_sources.append("GDACS_earth")
    except Exception as e:
        _failed_sources.append(f"GDACS_earth:{e}")

    if len(_failed_sources) >= 5:
        raise HTTPException(status_code=503, detail=f"All earth layer sources failed: {_failed_sources}")

    # Returns: {fires: [{lat: float, lon: float, brightness: float, acq_date: str, confidence: str}], smoke_plumes: [{lat: float, lon: float, type: str, name: str, confidence: float}], dust_storms: [{lat: float, lon: float, type: str, name: str, confidence: float}], snow_ice: {coverage_pct: float, depth_cm: float}, soil_moisture: float, land_surface_temp: float, fire_count: int, failed_sources: list}
    return {
        "fires": fires[:200],
        "smoke_plumes": smoke_plumes,
        "dust_storms": dust_storms,
        "snow_ice": snow_ice,
        "soil_moisture": soil_moisture,
        "land_surface_temp": land_surface_temp,
        "fire_count": len(fires),
        "failed_sources": _failed_sources
    }

@router.get("/ocean/layers")
async def ocean_layers(lat: float = 40.0, lon: float = -40.0):
    import os, asyncio, httpx
    from fastapi import HTTPException

    hycom_url = os.getenv("HYCOM_URL", "https://ncss.hycom.org/thredds/ncss/GLBy0.08/expt_93.0/uv3z")
    ww3_base = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")
    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")

    sample_points = [
        {"name": "North Atlantic", "lat": 40.0, "lon": -40.0},
        {"name": "Gulf Stream", "lat": 35.0, "lon": -65.0},
        {"name": "Equatorial Pacific", "lat": 0.0, "lon": -150.0},
        {"name": "South Atlantic", "lat": -30.0, "lon": -20.0},
        {"name": "Indian Ocean", "lat": -20.0, "lon": 75.0},
        {"name": "North Pacific", "lat": 40.0, "lon": 160.0},
    ]

    _failed_sources = []

    async def fetch_current_vector(sp):
        url = f"https://marine-api.open-meteo.com/v1/marine?latitude={sp['lat']}&longitude={sp['lon']}&current=ocean_current_velocity,ocean_current_direction"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(url)
            if r.status_code == 200:
                cur = r.json().get("current", {})
                vel = (cur.get("ocean_current_velocity") or 0.0) * 1.944
                direction = cur.get("ocean_current_direction") or 0.0
                return {"lat": sp["lat"], "lon": sp["lon"], "speed_kt": round(vel, 2), "direction_deg": round(float(direction), 1)}
            return {"lat": sp["lat"], "lon": sp["lon"], "speed_kt": 0.0, "direction_deg": 0.0}
        except Exception as e:
            _failed_sources.append(f"current:{sp['name']}:{e}")
            return {"lat": sp["lat"], "lon": sp["lon"], "speed_kt": 0.0, "direction_deg": 0.0}

    async def fetch_sst_wave(sp):
        url = f"{ww3_base}?latitude={sp['lat']}&longitude={sp['lon']}&current=sea_surface_temperature,wave_height,wave_period,swell_wave_height,swell_wave_direction&daily=wave_height_max,wave_period_max,wind_speed_10m_max,visibility_mean&timezone=auto&forecast_days=7"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(url)
            if r.status_code == 200:
                j = r.json()
                cur = j.get("current", {})
                daily = j.get("daily", {})
                sst_c = cur.get("sea_surface_temperature")
                sst_f = round(sst_c * 9.0 / 5.0 + 32.0, 1) if sst_c is not None else None
                wave_h = cur.get("wave_height")
                wave_p = cur.get("wave_period")
                swell_h = cur.get("swell_wave_height")
                swell_dir = cur.get("swell_wave_direction")
                forecast = []
                times = daily.get("time", [])
                wh_max = daily.get("wave_height_max", [])
                wp_max = daily.get("wave_period_max", [])
                ws_max = daily.get("wind_speed_10m_max", [])
                vis_mean = daily.get("visibility_mean", [])
                for i in range(min(len(times), 7)):
                    t = times[i] if i < len(times) else ""
                    wh = ((wh_max[i] or 0.0) if i < len(wh_max) else 0.0) * 3.28084
                    wp = (wp_max[i] or 0.0) if i < len(wp_max) else 0.0
                    ws = ((ws_max[i] or 0.0) if i < len(ws_max) else 0.0) * 2.23694
                    vi = ((vis_mean[i] or 0.0) if i < len(vis_mean) else 0.0) * 0.000621371
                    forecast.append({"date": str(t), "wave_height_ft": round(wh, 1), "wave_period_s": round(wp, 1), "wind_speed_mph": round(ws, 1), "visibility_mi": round(vi, 1)})
                return {"sst_f": sst_f, "wave_height_m": wave_h, "wave_period_s": wave_p, "swell_height_m": swell_h, "swell_direction_deg": swell_dir, "daily_forecast": forecast}
            return {"sst_f": None, "wave_height_m": None, "wave_period_s": None, "swell_height_m": None, "swell_direction_deg": None, "daily_forecast": []}
        except Exception as e:
            _failed_sources.append(f"sst_wave:{sp['name']}:{e}")
            return {"sst_f": None, "wave_height_m": None, "wave_period_s": None, "swell_height_m": None, "swell_direction_deg": None, "daily_forecast": []}

    tasks = []
    for sp in sample_points:
        tasks.append(fetch_current_vector(sp))
        tasks.append(fetch_sst_wave(sp))

    results = await asyncio.gather(*tasks, return_exceptions=True)

    current_vectors = []
    sst_data = []
    for i, sp in enumerate(sample_points):
        cv = results[i * 2]
        sw = results[i * 2 + 1]
        if isinstance(cv, Exception):
            cv = {"lat": sp["lat"], "lon": sp["lon"], "speed_kt": 0.0, "direction_deg": 0.0}
        if isinstance(sw, Exception):
            sw = {"sst_f": None, "wave_height_m": None, "wave_period_s": None, "swell_height_m": None, "swell_direction_deg": None, "daily_forecast": []}
        current_vectors.append(cv)
        sst_data.append({"name": sp["name"], "lat": sp["lat"], "lon": sp["lon"], **sw})

    total_sources = len(sample_points) * 2
    if len(_failed_sources) >= total_sources:
        raise HTTPException(status_code=503, detail=f"All ocean sources failed: {_failed_sources[:3]}")

    center_sst = sst_data[0]["sst_f"] if sst_data else None
    center_wave = sst_data[0]["wave_height_m"] if sst_data else None
    center_swell = sst_data[0]["swell_height_m"] if sst_data else None
    center_swell_dir = sst_data[0]["swell_direction_deg"] if sst_data else None
    center_daily = sst_data[0].get("daily_forecast", []) if sst_data else []

    # Returns: {current_vectors: [{lat: float, lon: float, speed_kt: float, direction_deg: float}], sst_points: [{name: str, lat: float, lon: float, sst_f: float_or_null, wave_height_m: float_or_null, wave_period_s: float_or_null, swell_height_m: float_or_null, swell_direction_deg: float_or_null}], sea_surface_temp: float_or_null, wave_height: float_or_null, wave_period: float_or_null, swell_height: float_or_null, swell_direction_deg: float_or_null, daily_forecast: [{date: str, wave_height_ft: float, wave_period_s: float, wind_speed_mph: float, visibility_mi: float}], owm_api_key: str, timestamp: str}
    return {
        "current_vectors": current_vectors,
        "sst_points": sst_data,
        "sea_surface_temp": center_sst,
        "wave_height": center_wave,
        "wave_period": center_sst and center_wave,
        "swell_height": center_swell,
        "swell_direction_deg": center_swell_dir,
        "daily_forecast": center_daily,
        "owm_api_key": owm_key,
        "timestamp": __import__("datetime").datetime.utcnow().isoformat() + "Z"
    }

@router.get("/ocean/current")
async def ocean_current(lat: float = 40.0, lon: float = -40.0):
    import os, asyncio, httpx
    from datetime import datetime
    from fastapi import HTTPException

    ww3_base = os.getenv("WAVEWATCH_III_URL", "https://marine-api.open-meteo.com/v1/marine")
    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    _failed_sources = []

    sample_points = [
        {"name": "North Atlantic", "lat": 40.0, "lon": -40.0},
        {"name": "Gulf Stream", "lat": 35.0, "lon": -65.0},
        {"name": "Equatorial Pacific", "lat": 0.0, "lon": -150.0},
        {"name": "South Atlantic", "lat": -30.0, "lon": -20.0},
        {"name": "Indian Ocean", "lat": -20.0, "lon": 75.0},
        {"name": "North Pacific", "lat": 40.0, "lon": 160.0},
    ]

    async def fetch_point(p):
        url = f"{ww3_base}?latitude={p['lat']}&longitude={p['lon']}&current=sea_surface_temperature,wave_height,wave_period,swell_wave_height,swell_wave_direction,ocean_current_velocity,ocean_current_direction&daily=wave_height_max,wave_period_max,wind_speed_10m_max,visibility_mean&timezone=auto&forecast_days=7"
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(url)
            if r.status_code != 200:
                _failed_sources.append(f"marine:{p['name']}")
                return p | {"sst_f": None, "wave_height_m": None, "wave_period_s": None, "swell_height_m": None, "swell_direction_deg": None, "speed_kt": 0.0, "direction_deg": 0.0, "daily_forecast": []}
            j = r.json()
            cur = j.get("current", {})
            daily = j.get("daily", {})
            sst_c = cur.get("sea_surface_temperature")
            sst_f = round(sst_c * 9.0 / 5.0 + 32.0, 1) if sst_c is not None else None
            vel_raw = cur.get("ocean_current_velocity")
            dir_raw = cur.get("ocean_current_direction")
            fc = []
            times = daily.get("time", [])
            wh_arr = daily.get("wave_height_max", [])
            wp_arr = daily.get("wave_period_max", [])
            ws_arr = daily.get("wind_speed_10m_max", [])
            vi_arr = daily.get("visibility_mean", [])
            for i in range(min(len(times), 7)):
                fc.append({
                    "date": str(times[i]) if i < len(times) else "",
                    "wave_height_ft": round(((wh_arr[i] or 0.0) if i < len(wh_arr) else 0.0) * 3.28084, 1),
                    "wave_period_s": round((wp_arr[i] or 0.0) if i < len(wp_arr) else 0.0, 1),
                    "wind_speed_mph": round(((ws_arr[i] or 0.0) if i < len(ws_arr) else 0.0) * 2.23694, 1),
                    "visibility_mi": round(((vi_arr[i] or 0.0) if i < len(vi_arr) else 0.0) * 0.000621371, 1)
                })
            return p | {
                "sst_f": sst_f,
                "wave_height_m": cur.get("wave_height"),
                "wave_period_s": cur.get("wave_period"),
                "swell_height_m": cur.get("swell_wave_height"),
                "swell_direction_deg": cur.get("swell_wave_direction"),
                "speed_kt": round((vel_raw or 0.0) * 1.944, 2),
                "direction_deg": round(float(dir_raw or 0.0), 1),
                "daily_forecast": fc
            }
        except Exception as e:
            _failed_sources.append(f"marine:{p['name']}:{e}")
            return p | {"sst_f": None, "wave_height_m": None, "wave_period_s": None, "swell_height_m": None, "swell_direction_deg": None, "speed_kt": 0.0, "direction_deg": 0.0, "daily_forecast": []}

    all_results = await asyncio.gather(*[fetch_point(p) for p in sample_points], return_exceptions=True)

    valid = []
    for r in all_results:
        if isinstance(r, Exception):
            continue
        valid.append(r)

    if len(_failed_sources) >= len(sample_points):
        raise HTTPException(status_code=503, detail=f"All marine sources failed: {_failed_sources[:3]}")

    center = next((v for v in valid if abs(v["lat"] - lat) < 5 and abs(v["lon"] - lon) < 5), valid[0] if valid else sample_points[0])
    current_vectors = [{"lat": v["lat"], "lon": v["lon"], "speed_kt": v["speed_kt"], "direction_deg": v["direction_deg"]} for v in valid]

    # Returns: {sea_surface_temp: float_or_null, wave_height: float_or_null, wave_period: float_or_null, swell_height: float_or_null, swell_direction_deg: float_or_null, current_speed: float_or_null, current_direction: float_or_null, current_vectors: [{lat: float, lon: float, speed_kt: float, direction_deg: float}], daily_forecast: [{date: str, wave_height_ft: float, wave_period_s: float, wind_speed_mph: float, visibility_mi: float}], owm_api_key: str, timestamp: str}
    return {
        "sea_surface_temp": center.get("sst_f"),
        "wave_height": center.get("wave_height_m"),
        "wave_period": center.get("wave_period_s"),
        "swell_height": center.get("swell_height_m"),
        "swell_direction_deg": center.get("swell_direction_deg"),
        "current_speed": center.get("speed_kt"),
        "current_direction": center.get("direction_deg"),
        "current_vectors": current_vectors,
        "daily_forecast": center.get("daily_forecast", []),
        "owm_api_key": owm_key,
        "timestamp": datetime.utcnow().isoformat() + "Z"
    }

@router.get("/ocean/sst-tile-url")
async def ocean_sst_tile(z: int, x: int, y: int):
    import os, httpx, base64
    from fastapi import HTTPException

    owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")
    if not owm_key:
        raise HTTPException(status_code=503, detail="OPEN_WEATHER_MAP_KEY not configured")

    tile_url = f"https://tile.openweathermap.org/map/temp_new/{z}/{x}/{y}.png?appid={owm_key}"
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(tile_url)
        ct = resp.headers.get("content-type", "")
        if resp.status_code == 200 and ct.startswith("image/"):
            img_b64 = base64.b64encode(resp.content).decode()
            # Returns: {image_url: str}
            return {"image_url": f"data:image/png;base64,{img_b64}"}
        return {"image_url": ""}
    except Exception:
        return {"image_url": ""}

@router.get("/tsunami/warnings")
async def tsunami_warnings():
    _failed_sources = []
    warnings = []
    ptwc_url = 'https://www.tsunami.noaa.gov/ptwc/PTWCJSON.json'

    try:
        async with httpx.AsyncClient(timeout=15.0) as c:
            r = await c.get(ptwc_url)
            if r.status_code == 200:
                data = r.json()
                products = data if isinstance(data, list) else data.get('products', data.get('features', []))
                for p in products:
                    props = p.get('properties', p)
                    regions = props.get('regions', props.get('area', []))
                    msg = props.get('headline', props.get('message', ''))
                    if isinstance(regions, list):
                        for reg in regions:
                            if isinstance(reg, dict):
                                warnings.append({
                                    'name': reg.get('name', reg.get('region_name', '')),
                                    'threat': reg.get('threat', reg.get('level', 'Unknown')),
                                    'lat': float(reg.get('lat', reg.get('latitude', 0)) or 0),
                                    'lon': float(reg.get('lon', reg.get('longitude', 0)) or 0)
                                })
                    elif msg:
                        warnings.append({'name': 'PTWC Advisory', 'threat': 'Watch', 'lat': 0.0, 'lon': 0.0})
            else:
                _failed_sources.append(f'ptwc_http_{r.status_code}')
    except Exception as e:
        _failed_sources.append(f'ptwc:{e}')

    if len(_failed_sources) >= 1:
        raise HTTPException(status_code=503, detail=f"Tsunami source failed: {_failed_sources}")

    # Returns: {warnings: [{name: str, threat: str, lat: float, lon: float}], warning_count: int}
    return {"warnings": warnings, "warning_count": len(warnings)}

@router.get("/space/current")
async def space_current():
    import os, httpx, asyncio
    from datetime import datetime

    noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
    _failed_sources = []

    async def fetch_kp(client):
        try:
            r = await client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
            if r.status_code != 200:
                return None
            data = r.json()
            valid = [row for row in data[1:] if row and len(row) > 1 and row[1] not in ("", None, "-")]
            if not valid:
                return None
            return float(valid[-1][1])
        except Exception as e:
            _failed_sources.append(f"kp:{e}")
            return None

    async def fetch_plasma(client):
        try:
            r = await client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
            if r.status_code != 200:
                return None, None
            data = r.json()
            valid = [row for row in data[1:] if row and len(row) > 3 and row[1] not in ("", None, "-") and row[2] not in ("", None, "-")]
            if not valid:
                return None, None
            latest = valid[-1]
            density = float(latest[1])
            speed = float(latest[2])
            return speed, density
        except Exception as e:
            _failed_sources.append(f"plasma:{e}")
            return None, None

    async def fetch_mag(client):
        try:
            r = await client.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
            if r.status_code != 200:
                return None
            data = r.json()
            valid = [row for row in data[1:] if row and len(row) > 3 and row[3] not in ("", None, "-")]
            if not valid:
                return None
            return float(valid[-1][3])
        except Exception as e:
            _failed_sources.append(f"mag:{e}")
            return None

    async def fetch_flares(client):
        try:
            r = await client.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json")
            if r.status_code != 200:
                return {"X": 0, "M": 0, "C": 0}
            data = r.json()
            counts = {"X": 0, "M": 0, "C": 0}
            if isinstance(data, list):
                for entry in data:
                    flux_val = ""
                    if isinstance(entry, dict):
                        flux_val = str(entry.get("flux", ""))
                    elif isinstance(entry, list) and len(entry) > 1:
                        flux_val = str(entry[1])
                    for prefix in ("X", "M", "C"):
                        if flux_val.startswith(prefix):
                            counts[prefix] += 1
                            break
            return counts
        except Exception as e:
            _failed_sources.append(f"flares:{e}")
            return {"X": 0, "M": 0, "C": 0}

    async def fetch_radio_flux(client):
        try:
            r = await client.get(f"{noaa_base}/json/f107_cm_flux.json")
            if r.status_code != 200:
                return None
            data = r.json()
            if isinstance(data, list) and len(data) > 1:
                last = data[-1]
                if isinstance(last, dict):
                    val = last.get("flux") or last.get("10.7cm_flux")
                    if val is not None:
                        return float(val)
                elif isinstance(last, list) and len(last) > 1:
                    v = last[1]
                    if v not in ("", None, "-"):
                        return float(v)
            return None
        except Exception as e:
            _failed_sources.append(f"radio_flux:{e}")
            return None

    async def fetch_cme(client):
        try:
            from datetime import timedelta
            end_d = datetime.utcnow().strftime("%Y-%m-%d")
            start_d = (datetime.utcnow() - timedelta(days=7)).strftime("%Y-%m-%d")
            url = f"https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/CME?startDate={start_d}&endDate={end_d}"
            r = await client.get(url, timeout=15.0)
            if r.status_code == 200:
                entries = r.json()
                if isinstance(entries, list):
                    count = len(entries)
                    latest_speed = None
                    if entries:
                        last_entry = entries[-1]
                        if isinstance(last_entry, dict):
                            analysis = last_entry.get("cmeAnalysis")
                            if analysis and isinstance(analysis, list) and analysis:
                                sp = analysis[0].get("speed")
                                if sp is not None:
                                    latest_speed = float(sp)
                    return {"count": count, "latest_speed_km_s": latest_speed}
            return {"count": 0, "latest_speed_km_s": None}
        except Exception as e:
            _failed_sources.append(f"cme:{e}")
            return {"count": 0, "latest_speed_km_s": None}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            kp_task = fetch_kp(client)
            plasma_task = fetch_plasma(client)
            mag_task = fetch_mag(client)
            flare_task = fetch_flares(client)
            flux_task = fetch_radio_flux(client)
            cme_task = fetch_cme(client)

            results = await asyncio.gather(kp_task, plasma_task, mag_task, flare_task, flux_task, cme_task, return_exceptions=True)

            kp_index = results[0] if not isinstance(results[0], Exception) else None
            plasma_result = results[1] if not isinstance(results[1], Exception) else (None, None)
            solar_wind_speed, plasma_density = plasma_result if isinstance(plasma_result, tuple) else (None, None)
            bz_gsm = results[2] if not isinstance(results[2], Exception) else None
            solar_flares_24h = results[3] if not isinstance(results[3], Exception) else {"X": 0, "M": 0, "C": 0}
            radio_flux_sfu = results[4] if not isinstance(results[4], Exception) else None
            cme_data = results[5] if not isinstance(results[5], Exception) else {"count": 0, "latest_speed_km_s": None}

        aurora_oval_lat = round(66.5 - ((kp_index or 0.0) * 2.8), 1)

        aurora_points = []
        for lon_deg in range(0, 360, 5):
            lat_shift = -3.0 if 240 <= lon_deg <= 300 else 0.0
            aurora_points.append({"lat": round(aurora_oval_lat + lat_shift, 1), "lon": float(lon_deg - 180)})

        total_sources = 6
        if len(_failed_sources) >= total_sources:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All space weather sources failed: {_failed_sources}")

        # Returns: {kp_index: float, solar_wind_speed: float, plasma_density: float, bz_gsm: float, aurora_oval_lat: float, aurora_points: [{lat: float, lon: float}], solar_flares_24h: {X: int, M: int, C: int}, radio_flux_sfu: float, cme_count_7d: int, cme_latest_speed: float, timestamp: str, failed_sources: [str]}
        return {
            "kp_index": kp_index,
            "solar_wind_speed": solar_wind_speed,
            "plasma_density": plasma_density,
            "bz_gsm": bz_gsm,
            "aurora_oval_lat": aurora_oval_lat,
            "aurora_points": aurora_points,
            "solar_flares_24h": solar_flares_24h,
            "radio_flux_sfu": radio_flux_sfu,
            "cme_count_7d": cme_data.get("count", 0),
            "cme_latest_speed": cme_data.get("latest_speed_km_s"),
            "timestamp": datetime.utcnow().isoformat() + "Z",
            "failed_sources": _failed_sources
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "kp_index": None,
            "solar_wind_speed": None,
            "plasma_density": None,
            "bz_gsm": None,
            "aurora_oval_lat": 66.5,
            "aurora_points": [],
            "solar_flares_24h": {"X": 0, "M": 0, "C": 0},
            "radio_flux_sfu": None,
            "cme_count_7d": 0,
            "cme_latest_speed": None,
            "timestamp": "",
            "failed_sources": ["unexpected_error"]
        }

@router.get("/space/iss")
async def iss_position():
    import httpx
    from datetime import datetime

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            r = await client.get("http://api.open-notify.org/iss-now.json")
            if r.status_code == 200:
                data = r.json()
                pos = data.get("iss_position", {})
                lat = float(pos.get("latitude", 0))
                lon = float(pos.get("longitude", 0))
                ts = data.get("timestamp")
                time_str = datetime.utcfromtimestamp(ts).strftime("%m/%d %I:%M:%S %p UTC") if ts else ""
                # Returns: {lat: float, lon: float, timestamp: str_HH_MM_SS_AM_UTC, altitude_km: float, velocity_kmh: float}
                return {
                    "lat": lat,
                    "lon": lon,
                    "timestamp": time_str,
                    "altitude_km": 420.0,
                    "velocity_kmh": 27600.0
                }
            return {"lat": 0.0, "lon": 0.0, "timestamp": "", "altitude_km": 420.0, "velocity_kmh": 27600.0}
    except Exception:
        return {"lat": 0.0, "lon": 0.0, "timestamp": "", "altitude_km": 420.0, "velocity_kmh": 27600.0}

@router.get("/space/planets")
async def planet_positions():
    import os, httpx, math
    from datetime import datetime

    try:
        jd_now = (datetime.utcnow() - datetime(2000, 1, 12, 12)).total_seconds() / 86400.0
        T = jd_now / 36525.0

        orbital_elements = {
            "Mercury": {"a": 0.387, "e": 0.2056, "i": 7.00, "L0": 252.25, "w": 29.12, "period": 87.97},
            "Venus": {"a": 0.723, "e": 0.0068, "i": 3.39, "L0": 181.98, "w": 54.85, "period": 224.7},
            "Mars": {"a": 1.524, "e": 0.0934, "i": 1.85, "L0": 355.43, "w": 286.50, "period": 687.0},
            "Jupiter": {"a": 5.203, "e": 0.0484, "i": 1.30, "L0": 34.40, "w": 273.87, "period": 4332.6},
            "Saturn": {"a": 9.537, "e": 0.0542, "i": 2.49, "L0": 49.94, "w": 339.39, "period": 10759.2},
            "Uranus": {"a": 19.191, "e": 0.0472, "i": 0.77, "L0": 313.23, "w": 96.73, "period": 30688.5},
            "Neptune": {"a": 30.069, "e": 0.0086, "i": 1.77, "L0": 304.88, "w": 273.19, "period": 60182.0}
        }

        magnitudes = {"Mercury": -0.2, "Venus": -4.4, "Mars": 0.7, "Jupiter": -2.5, "Saturn": 0.5, "Uranus": 5.7, "Neptune": 7.8}
        symbols = {"Mercury": "M", "Venus": "V", "Mars": "Mars", "Jupiter": "J", "Saturn": "S", "Uranus": "U", "Neptune": "N"}

        planets = []
        now = datetime.utcnow()
        lst_hours = (now.hour + now.minute / 60.0 + now.second / 3600.0) % 24

        for name, el in orbital_elements.items():
            mean_anomaly = math.radians((el["L0"] + 360.0 / el["period"] * jd_now) % 360.0)
            E = mean_anomaly
            for _ in range(15):
                E = E - (E - el["e"] * math.sin(E) - mean_anomaly) / (1.0 - el["e"] * math.cos(E))
            x_orb = el["a"] * (math.cos(E) - el["e"])
            y_orb = el["a"] * math.sqrt(1.0 - el["e"] ** 2) * math.sin(E)
            w_rad = math.radians(el["w"])
            i_rad = math.radians(el["i"])
            x_ecl = math.cos(w_rad) * x_orb - math.sin(w_rad) * y_orb
            y_ecl = math.sin(w_rad) * x_orb + math.cos(w_rad) * y_orb
            z_ecl = math.sin(i_rad) * y_ecl * math.sin(math.radians(0))
            ra_deg = math.degrees(math.atan2(y_ecl, x_ecl)) % 360.0
            dec_deg = math.degrees(math.asin(max(-1, min(1, z_ecl / max(1e-10, math.sqrt(x_ecl**2 + y_ecl**2 + z_ecl**2))))))
            ra_hours = ra_deg / 15.0
            ha = (lst_hours - ra_hours) % 24.0
            ha_rad = math.radians(ha * 15.0)
            lat_rad = math.radians(40.7)
            alt = math.asin(math.sin(lat_rad)*math.sin(dec_deg*math.pi/180) + math.cos(lat_rad)*math.cos(dec_deg*math.pi/180)*math.cos(ha_rad))
            azimuth = math.degrees(math.atan2(math.sin(ha_rad), math.cos(ha_rad)*math.sin(lat_rad)-math.tan(dec_deg*math.pi/180)*math.cos(lat_rad))) % 360.0
            distance_au = round(math.sqrt(x_ecl**2 + y_ecl**2 + z_ecl**2), 4)
            planets.append({
                "name": name,
                "ra": round(ra_hours, 4),
                "dec": round(dec_deg, 2),
                "magnitude": magnitudes[name],
                "symbol": symbols[name],
                "distance_au": distance_au,
                "altitude_deg": round(math.degrees(alt), 1),
                "azimuth_deg": round(azimuth, 1),
                "visible": alt > 0
            })

        # Returns: {planets: [{name: str, ra: float, dec: float, magnitude: float, symbol: str, distance_au: float, altitude_deg: float, azimuth_deg: float, visible: bool}], timestamp: str}
        return {"planets": planets, "timestamp": datetime.utcnow().isoformat() + "Z"}
    except Exception:
        return {"planets": [], "timestamp": ""}

@router.get("/space/solar-indicator")
async def solar_activity_indicator():
    import os, httpx
    from datetime import datetime

    noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
    result = {"kp_index": None, "solar_wind_speed": None, "activity_level": "Unknown", "aurora_oval_lat": 66.5, "timestamp": ""}

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            kp_r = await client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
            if kp_r.status_code == 200:
                data = kp_r.json()
                valid = [r for r in data[1:] if r and len(r) > 1 and r[1] not in ("", None, "-")]
                if valid:
                    kp = float(valid[-1][1])
                    result["kp_index"] = kp
                    result["aurora_oval_lat"] = round(66.5 - (kp * 2.8), 1)
                    if kp >= 7:
                        result["activity_level"] = "Severe Storm"
                    elif kp >= 6:
                        result["activity_level"] = "Moderate Storm"
                    elif kp >= 4:
                        result["activity_level"] = "Active"
                    elif kp >= 2:
                        result["activity_level"] = "Unsettled"
                    else:
                        result["activity_level"] = "Quiet"

            plasma_r = await client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
            if plasma_r.status_code == 200:
                pdata = plasma_r.json()
                valid_p = [r for r in pdata[1:] if r and len(r) > 2 and r[2] not in ("", None, "-")]
                if valid_p:
                    result["solar_wind_speed"] = float(valid_p[-1][2])

        result["timestamp"] = datetime.utcnow().isoformat() + "Z"
        # Returns: {kp_index: float, solar_wind_speed: float, activity_level: str, aurora_oval_lat: float, timestamp: str}
        return result
    except Exception:
        return result

@router.get("/ai/explain-map")
async def ai_explain_map():
    try:
        _persona_path = Path(__file__).parent.parent.parent / 'personas' / 'weather_and_planetary_intelligence' / 'gale_hawthorne.md'
        persona_system = _persona_path.read_text(encoding='utf-8') if _persona_path.exists() else 'You are Gale Hawthorne, a severe weather and hazard analyst.'

        usgs_url = os.getenv('USGS_EARTHQUAKES_URL', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson')
        volcano_url = os.getenv('USGS_VOLCANOES_URL', 'https://volcanoes.usgs.gov/vsc/api/volcanoApi/volcanoes')
        firms_key = os.getenv('NASA_API', '')
        firms_url = f'https://firms.modaps.eosdis.nasa.gov/api/area/csv/{firms_key}/VIIRS_SNPP_NRT/world/1'

        quake_summary = ""
        volc_summary = ""
        fire_summary = ""

        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(usgs_url)
            if r.status_code == 200:
                feats = r.json().get('features', [])
                recent = []
                for f in feats[:30]:
                    p = f.get('properties', {})
                    co = f.get('geometry', {}).get('coordinates', [0, 0, 0])
                    mag = p.get('mag') or 0.0
                    ts = p.get('time', 0)
                    t_str = datetime.utcfromtimestamp(ts / 1000.0).strftime('%m/%d %I:%M %p UTC') if ts else ''
                    recent.append(f"M{mag:.1f} at {p.get('place','?')} depth={co[2]}km {t_str}")
                quake_summary = f"Total M2.5+ events this week: {len(feats)}. Recent: {'; '.join(recent[:10])}"
        except Exception:
            quake_summary = "USGS earthquake data unavailable."

        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(volcano_url)
            if r.status_code == 200:
                data = r.json()
                vl = data if isinstance(data, list) else data.get('volcanoes', data.get('results', []))
                active = []
                for v in vl:
                    al = (v.get('alert_level') or 'Normal').lower()
                    if al in ('warning', 'watch', 'advisory'):
                        active.append(f"{v.get('name','?')} ({al})")
                volc_summary = f"Active volcanoes: {len(active)}. " + ('; '.join(active[:10]) if active else "None currently elevated.")
        except Exception:
            volc_summary = "USGS volcano data unavailable."

        if firms_key:
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(firms_url)
                if r.status_code == 200:
                    lines = r.text.strip().split('\n')
                    fire_count = max(0, len(lines) - 1)
                    high_brightness = 0
                    for line in lines[1:]:
                        vals = line.split(',')
                        if len(vals) > 3:
                            try:
                                b = float(vals[3])
                                if b > 380:
                                    high_brightness += 1
                            except (ValueError, IndexError):
                                pass
                    fire_summary = f"VIIRS active fire detections worldwide: {fire_count}. High-intensity (>380K): {high_brightness}."
            except Exception:
                fire_summary = "NASA FIRMS fire data unavailable."
        else:
            fire_summary = "No FIRMS API key configured."

        data_block = f"""GLOBAL HAZARD MAP LIVE DATA SUMMARY:

EARTHQUAKES (USGS M2.5+ past 7 days):
{quake_summary}

VOLCANIC ACTIVITY (USGS Alert Levels):
{volc_summary}

WILDFIRE DETECTIONS (NASA VIIRS NRT, global):
{fire_summary}

Generate a comprehensive narrative explaining everything significant currently active on the global hazard map. Cover each hazard type, highlight the most notable events, assess overall global risk posture, and identify any convergent patterns across domains. Write in clear, authoritative prose suitable for a public safety briefing."""

        llm_result = await _safe_call_llm(
            model_name=os.getenv('QWEN_PLUS_MODEL', 'qwen4-max'),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name='Gale Hawthorne'
        )
        text = llm_result.get('text', '').strip() if isinstance(llm_result, dict) else str(llm_result).strip()
        text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
        text = re.sub(r'\*(.*?)\*', r'\1', text)
        text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
        text = re.sub(r'^[-*]\s+', '', text, flags=re.MULTILINE)

        # Returns: {narrative: str, timestamp: str}
        return {"narrative": text, "timestamp": datetime.utcnow().isoformat() + "Z"}
    except HTTPException:
        raise
    except Exception:
        return {"narrative": "Map analysis temporarily unavailable. Please retry.", "timestamp": datetime.utcnow().isoformat() + "Z"}