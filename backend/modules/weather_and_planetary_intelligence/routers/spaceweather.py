# DOMAIN: routers/spaceweather.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/space/current")
async def space_current():
    import os, asyncio, httpx
    from fastapi import HTTPException

    noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')
    kp_index = None
    solar_wind_speed = None
    plasma_density = None
    imf_bz = None
    imf_bt = None
    bx_gsm = None
    by_gsm = None
    aurora_oval_lat = None
    solar_flares_24h = {"X": 0, "M": 0, "C": 0}
    radio_flux_sfu = None
    overall_condition = "Unknown"
    severity_color = "#6b7280"
    _failed_sources = []

    async def fetch_kp():
        nonlocal kp_index, aurora_oval_lat
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                if resp.status_code == 200:
                    data = resp.json()
                    valid_rows = [r for r in data[1:] if r and len(r) > 1 and r[1] not in ('', None, '-')]
                    if valid_rows:
                        kp_index = float(valid_rows[-1][1])
                        aurora_oval_lat = round(66.5 - (kp_index * 2.8), 1)
        except Exception as e:
            _failed_sources.append(f"kp:{str(e)}")

    async def fetch_plasma():
        nonlocal solar_wind_speed, plasma_density
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                if resp.status_code == 200:
                    data = resp.json()
                    valid_rows = [r for r in data[1:] if r and len(r) > 3 and r[1] not in ('', None, '-') and r[2] not in ('', None, '-')]
                    if valid_rows:
                        latest = valid_rows[-1]
                        plasma_density = float(latest[1])
                        solar_wind_speed = float(latest[2])
        except Exception as e:
            _failed_sources.append(f"plasma:{str(e)}")

    async def fetch_mag():
        nonlocal imf_bz, imf_bt, bx_gsm, by_gsm
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
                if resp.status_code == 200:
                    data = resp.json()
                    valid_rows = [r for r in data[1:] if r and len(r) > 6 and r[3] not in ('', None, '-')]
                    if valid_rows:
                        latest = valid_rows[-1]
                        bx_gsm = float(latest[1])
                        by_gsm = float(latest[2])
                        imf_bz = float(latest[3])
                        imf_bt = float(latest[6])
        except Exception as e:
            _failed_sources.append(f"mag:{str(e)}")

    async def fetch_flares():
        nonlocal solar_flares_24h
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json")
                if resp.status_code == 200:
                    data = resp.json()
                    x_count, m_count, c_count = 0, 0, 0
                    for entry in data:
                        flux_val = str(entry.get("flux", ""))
                        if flux_val.startswith("X"):
                            x_count += 1
                        elif flux_val.startswith("M"):
                            m_count += 1
                        elif flux_val.startswith("C"):
                            c_count += 1
                    solar_flares_24h = {"X": x_count, "M": m_count, "C": c_count}
        except Exception as e:
            _failed_sources.append(f"flares:{str(e)}")

    async def fetch_radio_flux():
        nonlocal radio_flux_sfu
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/json/f107_cm_flux.json")
                if resp.status_code == 200:
                    data = resp.json()
                    valid_rows = [r for r in data[1:] if r and len(r) > 1 and r[1] not in ('', None, '-')]
                    if valid_rows:
                        radio_flux_sfu = float(valid_rows[-1][1])
        except Exception as e:
            _failed_sources.append(f"radio_flux:{str(e)}")

    try:
        await asyncio.gather(fetch_kp(), fetch_plasma(), fetch_mag(), fetch_flares(), fetch_radio_flux())
    except Exception:
        pass

    total_sources = 5
    if len(_failed_sources) >= total_sources:
        raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

    if kp_index is not None:
        if kp_index <= 3:
            overall_condition = "Quiet"
            severity_color = "#22c55e"
        elif kp_index <= 4:
            overall_condition = "Unsettled"
            severity_color = "#eab308"
        elif kp_index <= 5:
            overall_condition = "Active"
            severity_color = "#f97316"
        else:
            overall_condition = "Storming"
            severity_color = "#ef4444"

    aurora_activity = "None"
    if aurora_oval_lat is not None:
        if aurora_oval_lat < 50:
            aurora_activity = "Strong - visible at mid-latitudes"
        elif aurora_oval_lat < 55:
            aurora_activity = "Moderate - northern tier states"
        elif aurora_oval_lat < 60:
            aurora_activity = "Weak - high latitudes only"
        else:
            aurora_activity = "Minimal - polar regions"

    bz_direction = "Northward" if (imf_bz is not None and imf_bz > 0) else ("Southward" if (imf_bz is not None and imf_bz < 0) else "Neutral")

    # Returns: {kp_index: float, solar_wind_speed: float, plasma_density: float, imf_bz: float, imf_bt: float, bx_gsm: float, by_gsm: float, bz_direction: str, aurora_oval_lat: float, aurora_activity: str, overall_condition: str, severity_color: str, solar_flares_24h: {X: int, M: int, C: int}, radio_flux_sfu: float, failed_sources: list}
    return {
        "kp_index": kp_index,
        "solar_wind_speed": solar_wind_speed,
        "plasma_density": plasma_density,
        "imf_bz": imf_bz,
        "imf_bt": imf_bt,
        "bx_gsm": bx_gsm,
        "by_gsm": by_gsm,
        "bz_direction": bz_direction,
        "aurora_oval_lat": aurora_oval_lat,
        "aurora_activity": aurora_activity,
        "overall_condition": overall_condition,
        "severity_color": severity_color,
        "solar_flares_24h": solar_flares_24h,
        "radio_flux_sfu": radio_flux_sfu,
        "failed_sources": _failed_sources
    }

@router.get("/space/history")
async def space_history():
    import os, asyncio, httpx
    from datetime import datetime
    from fastapi import HTTPException

    noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')
    kp_history = []
    wind_history = []
    _failed_sources = []

    async def fetch_kp_history():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                if resp.status_code == 200:
                    data = resp.json()
                    for row in data[1:]:
                        if row and len(row) > 1 and row[1] not in ('', None, '-'):
                            ts_str = row[0] if row[0] else ""
                            label = ts_str[:13] if len(ts_str) >= 13 else ts_str
                            kp_history.append({"time_label": label, "kp": float(row[1])})
        except Exception as e:
            _failed_sources.append(f"kp_hist:{str(e)}")

    async def fetch_wind_history():
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                if resp.status_code == 200:
                    data = resp.json()
                    valid = [r for r in data[1:] if r and len(r) > 3 and r[2] not in ('', None, '-')]
                    step = max(1, len(valid) // 48)
                    for row in valid[::step]:
                        ts_str = row[0] if row[0] else ""
                        label = ts_str[:13] if len(ts_str) >= 13 else ts_str
                        wind_history.append({
                            "time_label": label,
                            "speed": float(row[2]) if row[2] not in ('', None, '-') else 0.0,
                            "density": float(row[1]) if row[1] not in ('', None, '-') else 0.0
                        })
        except Exception as e:
            _failed_sources.append(f"wind_hist:{str(e)}")

    try:
        await asyncio.gather(fetch_kp_history(), fetch_wind_history())
    except Exception:
        pass

    if len(_failed_sources) >= 2:
        raise HTTPException(status_code=503, detail=f"All history sources failed: {_failed_sources}")

    # Returns: {kp_history: [{time_label: str, kp: float}], wind_history: [{time_label: str, speed: float, density: float}]}
    return {"kp_history": kp_history, "wind_history": wind_history}

@router.get("/space/aurora-oval")
async def aurora_oval():
    import os, httpx
    from fastapi import HTTPException

    noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')
    kp_index = 0.0

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
            if resp.status_code == 200:
                data = resp.json()
                valid_rows = [r for r in data[1:] if r and len(r) > 1 and r[1] not in ('', None, '-')]
                if valid_rows:
                    kp_index = float(valid_rows[-1][1])
    except Exception:
        pass

    aurora_lat = round(66.5 - (kp_index * 2.8), 1)
    oval_points = []
    for lon_deg in range(0, 360, 5):
        lat_offset = -3.0 if 240 <= lon_deg <= 300 else 0.0
        pt_lat = round(aurora_lat + lat_offset, 1)
        oval_points.append({"lat": pt_lat, "lon": float(lon_deg)})

    color = "#8b5cf6"
    if aurora_lat < 55:
        color = "#ef4444"
    elif aurora_lat < 60:
        color = "#f97316"

    # Returns: {aurora_oval_lat: float, oval_points: [{lat: float, lon: float}], color: str, kp_index: float}
    return {
        "aurora_oval_lat": aurora_lat,
        "oval_points": oval_points,
        "color": color,
        "kp_index": kp_index
    }

@router.get("/space/forecast")
async def space_forecast():
    try:
        import asyncio, httpx, os
        from fastapi import HTTPException

        noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        _failed_sources = []

        kp_forecast = []
        solar_wind_history = []

        async def fetch_kp_forecast():
            nonlocal kp_forecast
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(f"{noaa_base}/products/noaa-planetary-k-index-forecast.json")
                    if r.status_code == 200:
                        data = r.json()
                        for row in data[1:]:
                            if len(row) > 3 and row[1] not in ("", None, "-"):
                                kp_forecast.append({
                                    "time_tag": str(row[0]) if row[0] else "",
                                    "kp": float(row[1]),
                                    "observed": str(row[2]) if len(row) > 2 else "",
                                    "station": str(row[3]) if len(row) > 3 else ""
                                })
            except Exception as e:
                _failed_sources.append(f"kp_forecast:{e}")

        async def fetch_plasma_history():
            nonlocal solar_wind_history
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                    if r.status_code == 200:
                        data = r.json()
                        valid_rows = [row for row in data[1:] if len(row) > 3 and row[2] not in ("", None, "-")]
                        for row in valid_rows[-72:]:
                            solar_wind_history.append({
                                "time_tag": str(row[0]) if row[0] else "",
                                "density": float(row[1]) if row[1] not in ("", None, "-") else None,
                                "speed": float(row[2]) if row[2] not in ("", None, "-") else None,
                                "temperature": float(row[3]) if row[3] not in ("", None, "-") else None
                            })
            except Exception as e:
                _failed_sources.append(f"plasma_history:{e}")

        await asyncio.gather(fetch_kp_forecast(), fetch_plasma_history())

        if len(_failed_sources) >= 2:
            raise HTTPException(status_code=503, detail=f"All forecast sources failed: {_failed_sources}")

        kp_values = [item["kp"] for item in kp_forecast if item["kp"] is not None]
        avg_kp = round(sum(kp_values) / len(kp_values), 2) if kp_values else None
        max_kp = max(kp_values) if kp_values else None
        storm_probability = 0
        if max_kp is not None:
            if max_kp >= 7:
                storm_probability = 85
            elif max_kp >= 6:
                storm_probability = 60
            elif max_kp >= 5:
                storm_probability = 35
            elif max_kp >= 4:
                storm_probability = 15

        speeds = [item["speed"] for item in solar_wind_history if item["speed"] is not None]
        avg_speed = round(sum(speeds) / len(speeds), 1) if speeds else None

        # Returns: {kp_forecast: [{time_tag: str, kp: float, observed: str, station: str}], solar_wind_history: [{time_tag: str, density: float, speed: float, temperature: float}], avg_kp: float, max_kp: float, storm_probability: float_0_to_100, avg_wind_speed: float, timestamp: str}
        return {
            "kp_forecast": kp_forecast,
            "solar_wind_history": solar_wind_history,
            "avg_kp": avg_kp,
            "max_kp": max_kp,
            "storm_probability": storm_probability,
            "avg_wind_speed": avg_speed,
            "timestamp": __import__("datetime").datetime.utcnow().isoformat() + "Z"
        }
    except HTTPException:
        raise
    except Exception:
        return {"kp_forecast": [], "solar_wind_history": [], "avg_kp": None, "max_kp": None, "storm_probability": 0, "avg_wind_speed": None, "timestamp": ""}

@router.get("/space/aurora-map")
async def space_aurora_map():
    try:
        import asyncio, httpx, os
        from fastapi import HTTPException

        noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        _failed_sources = []

        kp_index = None
        bz_gsm = None
        solar_wind_speed = None

        async def fetch_kp():
            nonlocal kp_index
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                    if r.status_code == 200:
                        data = r.json()
                        valid_rows = [row for row in data[1:] if len(row) > 1 and row[1] not in ("", None, "-")]
                        if valid_rows:
                            kp_index = float(valid_rows[-1][1])
            except Exception as e:
                _failed_sources.append(f"kp:{e}")

        async def fetch_bz():
            nonlocal bz_gsm
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
                    if r.status_code == 200:
                        data = r.json()
                        valid_rows = [row for row in data[1:] if len(row) > 3 and row[3] not in ("", None, "-")]
                        if valid_rows:
                            bz_gsm = float(valid_rows[-1][3])
            except Exception as e:
                _failed_sources.append(f"bz:{e}")

        async def fetch_sw():
            nonlocal solar_wind_speed
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                    if r.status_code == 200:
                        data = r.json()
                        valid_rows = [row for row in data[1:] if len(row) > 2 and row[2] not in ("", None, "-")]
                        if valid_rows:
                            solar_wind_speed = float(valid_rows[-1][2])
            except Exception as e:
                _failed_sources.append(f"sw:{e}")

        await asyncio.gather(fetch_kp(), fetch_bz(), fetch_sw())

        if len(_failed_sources) >= 3:
            raise HTTPException(status_code=503, detail=f"All aurora map sources failed: {_failed_sources}")

        aurora_oval_lat = round(66.5 - (kp_index * 2.8), 1) if kp_index is not None else 66.5

        oval_ring = []
        for lon_deg in range(0, 361, 5):
            lat_offset = 0.0
            if 240 <= lon_deg <= 300:
                lat_offset = -3.0
            elif 60 <= lon_deg <= 120:
                lat_offset = -1.5
            oval_lon = lon_deg - 180
            oval_ring.append([round(aurora_oval_lat + lat_offset, 1), oval_lon])

        visibility_bands = []
        base_lat = aurora_oval_lat
        bands_config = [
            {"name": "Northern Aurora Zone", "min_lat": base_lat, "max_lat": 90.0, "probability": 95, "color": "#8b5cf6"},
            {"name": "Sub-Auroral Zone", "min_lat": base_lat - 5, "max_lat": base_lat, "probability": 60, "color": "#a78bfa"},
            {"name": "Mid-Latitude Fringe", "min_lat": base_lat - 10, "max_lat": base_lat - 5, "probability": 25, "color": "#c4b5fd"},
            {"name": "Southern Edge", "min_lat": base_lat - 15, "max_lat": base_lat - 10, "probability": 8, "color": "#ddd6fe"}
        ]
        for band in bands_config:
            south_lat = max(band["min_lat"], 30.0)
            north_lat = min(band["max_lat"], 90.0)
            ring_points = []
            for lon_deg in range(-180, 181, 10):
                offset = -3.0 if 60 <= (lon_deg + 180) <= 120 else 0.0
                ring_points.append([round(south_lat + offset, 1), lon_deg])
            visibility_bands.append({
                "name": band["name"],
                "south_boundary": round(south_lat, 1),
                "north_boundary": round(north_lat, 1),
                "probability_pct": band["probability"],
                "color": band["color"],
                "ring_points": ring_points
            })

        aurora_color = "#8b5cf6"
        if aurora_oval_lat < 55:
            aurora_color = "#ef4444"
        elif aurora_oval_lat < 60:
            aurora_color = "#f97316"

        # Returns: {kp_index: float, bz_gsm: float, solar_wind_speed: float, aurora_oval_lat: float, aurora_oval_ring: [[float, float]], aurora_color: str, visibility_bands: [{name: str, south_boundary: float, north_boundary: float, probability_pct: int, color: str, ring_points: [[float, float]]}], owm_api_key: str, timestamp: str}
        return {
            "kp_index": kp_index,
            "bz_gsm": bz_gsm,
            "solar_wind_speed": solar_wind_speed,
            "aurora_oval_lat": aurora_oval_lat,
            "aurora_oval_ring": oval_ring,
            "aurora_color": aurora_color,
            "visibility_bands": visibility_bands,
            "owm_api_key": os.getenv("OPEN_WEATHER_MAP_KEY", ""),
            "timestamp": __import__("datetime").datetime.utcnow().isoformat() + "Z"
        }
    except HTTPException:
        raise
    except Exception:
        return {"kp_index": None, "bz_gsm": None, "solar_wind_speed": None, "aurora_oval_lat": 66.5, "aurora_oval_ring": [], "aurora_color": "#8b5cf6", "visibility_bands": [], "owm_api_key": "", "timestamp": ""}

@router.get("/space/solar-activity")
async def get_solar_activity():
    noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
    _failed_sources = []
    flares_list = []
    cme_list = []
    sunspot_number = None
    radio_flux_sfu = None
    solar_image_url = ""

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            flare_task = client.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json")
            flux_task = client.get(f"{noaa_base}/json/f107_cm_flux.json")
            sunspot_task = client.get(f"{noaa_base}/json/noaa-scales.json")
            cme_task = client.get(
                f"https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/CME"
                f"?startDate={datetime.utcnow().strftime('%Y-%m-%d')}"
                f"&endDate={datetime.utcnow().strftime('%Y-%m-%d')}&api_key=DEMO_KEY"
            )
            sdo_task = client.get(
                "https://images.sun.nascom.nasa.gov/gong/current.jpg",
                follow_redirects=True
            )
            results = await asyncio.gather(
                flare_task, flux_task, sunspot_task, cme_task, sdo_task,
                return_exceptions=True
            )
    except Exception as e:
        return {
            "flares": [], "cme_events": [], "sunspot_number": None,
            "radio_flux_sfu": None, "solar_image_url": "",
            "flare_counts_24h": {"X": 0, "M": 0, "C": 0},
            "status": "error", "message": str(e)
        }

    # Parse X-ray flares
    try:
        r = results[0]
        if isinstance(r, Exception):
            raise r
        data = r.json()
        if isinstance(data, list) and len(data) > 1:
            counts = {"X": 0, "M": 0, "C": 0}
            for row in data[1:] if isinstance(data[0], list) else data:
                if isinstance(row, dict):
                    cls = str(row.get("classType", ""))
                elif isinstance(row, list) and len(row) > 3:
                    cls = str(row[3]) if len(row) > 3 else ""
                else:
                    continue
                prefix = cls[0].upper() if cls else ""
                if prefix in counts:
                    counts[prefix] += 1
                t = ""
                if isinstance(row, dict):
                    t = row.get("time_tag", "") or row.get("beginning_time", "")
                elif isinstance(row, list) and len(row) > 0:
                    t = str(row[0])
                time_str = ""
                if t:
                    try:
                        dt = datetime.fromisoformat(str(t).replace("Z", "+00:00"))
                        time_str = dt.strftime("%I:%M %p UTC")
                    except Exception:
                        time_str = str(t)[:16]
                flares_list.append({
                    "class_type": cls.strip(),
                    "time_str": time_str,
                    "source": "GOES-XRAY"
                })
            flares_list.sort(key=lambda x: x["time_str"], reverse=True)
            flares_list = flares_list[:30]
            flare_counts_24h = counts
        else:
            flare_counts_24h = {"X": 0, "M": 0, "C": 0}
    except Exception as e:
        _failed_sources.append(f"flares:{e}")
        flare_counts_24h = {"X": 0, "M": 0, "C": 0}

    # Parse radio flux (F10.7)
    try:
        r = results[1]
        if isinstance(r, Exception):
            raise r
        data = r.json()
        if isinstance(data, list) and len(data) > 1:
            for row in reversed(data):
                if isinstance(row, dict) and row.get("flux"):
                    radio_flux_sfu = float(row["flux"])
                    break
                elif isinstance(row, list) and len(row) >= 2:
                    val = row[-1]
                    if val not in ("", None, "-"):
                        radio_flux_sfu = float(val)
                        break
    except Exception as e:
        _failed_sources.append(f"flux:{e}")

    # Parse NOAA scales / sunspot proxy from planetary K-index
    try:
        r = results[2]
        if isinstance(r, Exception):
            raise r
        data = r.json()
        if isinstance(data, list) and len(data) > 1:
            for row in reversed(data[1:]):
                if isinstance(row, list) and len(row) >= 2:
                    val = row[1]
                    if val not in ("", None, "-"):
                        kp = float(val)
                        sunspot_number = round(kp * 15.0, 1)
                        break
    except Exception as e:
        _failed_sources.append(f"sunspot:{e}")

    # Parse CME events from DONKI
    try:
        r = results[3]
        if isinstance(r, Exception):
            raise r
        if r.status_code == 200:
            cmes = r.json()
            if isinstance(cmes, list):
                for cme in cmes[:10]:
                    if not isinstance(cme, dict):
                        continue
                    cme_id = cme.get("activityID", "")
                    start_time = cme.get("startTime", "")
                    end_time = cme.get("endTime", "")
                    src_lat = cme.get("sourceRegion", "")
                    speed = None
                    pa_angle = None
                    for inst in cme.get("linkedEvents", []):
                        pass
                    note = cme.get("note", "")
                    arrival_est = ""
                    if start_time:
                        try:
                            st = datetime.fromisoformat(start_time.replace("Z", "+00:00"))
                            arrival_dt = st + timedelta(hours=60)
                            arrival_est = arrival_dt.strftime("%B %d, %Y")
                        except Exception:
                            arrival_est = "Estimate unavailable"
                    cme_list.append({
                        "activity_id": cme_id,
                        "start_time": start_time[:16] if start_time else "",
                        "end_time": end_time[:16] if end_time else "",
                        "source_region": src_lat,
                        "arrival_estimate": arrival_est,
                        "speed_km_s": speed,
                        "note": note[:120] if note else ""
                    })
    except Exception as e:
        _failed_sources.append(f"cme:{e}")

    # SDO solar image proxy
    try:
        r = results[4]
        if isinstance(r, Exception):
            raise r
        ct = r.headers.get("content-type", "")
        if ct.startswith("image/"):
            import base64 as _b64
            img_b64 = _b64.b64encode(r.content).decode()
            solar_image_url = f"data:image/png;base64,{img_b64}"
        else:
            alt_url = (
                "https://prosat.h-its.org/prosat/prosat-data.html"
                "?data-product=soho-eit-193&start_date="
                f"{datetime.utcnow().strftime('%Y%m%d')}V"
            )
            solar_image_url = ""
    except Exception as e:
        _failed_sources.append(f"sdo_image:{e}")

    if len(_failed_sources) >= 5:
        from fastapi import HTTPException
        raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

    # Returns: {flares: [{class_type: str, time_str: str_HH_MM_AM, source: str}], cme_events: [{activity_id: str, start_time: str, end_time: str, source_region: str, arrival_estimate: str, speed_km_s: float_or_null, note: str}], sunspot_number: float_or_null, radio_flux_sfu: float_or_null, solar_image_url: str, flare_counts_24h: {X: int, M: int, C: int}, status: str, message: str}
    return {
        "flares": flares_list,
        "cme_events": cme_list,
        "sunspot_number": sunspot_number,
        "radio_flux_sfu": radio_flux_sfu,
        "solar_image_url": solar_image_url,
        "flare_counts_24h": flare_counts_24h,
        "status": "ok",
        "message": ""
    }

@router.get("/space/current")
async def get_space_current():
    noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
    _failed_sources = []
    kp_index = None
    solar_wind_speed = None
    plasma_density = None
    bz_gsm = None
    bt_total = None
    aurora_oval_lat = None
    solar_flares_24h = {"X": 0, "M": 0, "C": 0}
    radio_flux_sfu = None

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            kp_task = client.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
            plasma_task = client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
            mag_task = client.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
            flare_task = client.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json")
            flux_task = client.get(f"{noaa_base}/json/f107_cm_flux.json")
            kp_res, plasma_res, mag_res, flare_res, flux_res = await asyncio.gather(
                kp_task, plasma_task, mag_task, flare_task, flux_task,
                return_exceptions=True
            )
    except Exception as e:
        return {
            "kp_index": None, "solar_wind_speed": None, "plasma_density": None,
            "bz_gsm": None, "bt_total": None, "aurora_oval_lat": None,
            "solar_flares_24h": {"X": 0, "M": 0, "C": 0},
            "radio_flux_sfu": None, "status": "error", "message": str(e)
        }

    # Kp index - 2D array, header row 0, Kp at index [1]
    try:
        if isinstance(kp_res, Exception):
            raise kp_res
        data = kp_res.json()
        if isinstance(data, list) and len(data) > 1:
            valid_rows = [r for r in data[1:] if r and len(r) >= 2 and r[1] not in ("", None, "-")]
            if valid_rows:
                latest = valid_rows[-1]
                kp_index = float(latest[1])
    except Exception as e:
        _failed_sources.append(f"kp:{e}")

    # Plasma - speed at index [2], density at index [1]
    try:
        if isinstance(plasma_res, Exception):
            raise plasma_res
        data = plasma_res.json()
        if isinstance(data, list) and len(data) > 1:
            valid_rows = [
                r for r in data[1:]
                if r and len(r) > 2
                and r[1] not in ("", None, "-", "null")
                and r[2] not in ("", None, "-", "null")
            ]
            if valid_rows:
                latest = valid_rows[-1]
                plasma_density = float(latest[1])
                solar_wind_speed = float(latest[2])
    except Exception as e:
        _failed_sources.append(f"plasma:{e}")

    # Magnetometer - Bz at index [3], Bt at index [6]
    try:
        if isinstance(mag_res, Exception):
            raise mag_res
        data = mag_res.json()
        if isinstance(data, list) and len(data) > 1:
            valid_rows = [
                r for r in data[1:]
                if r and len(r) > 3
                and r[3] not in ("", None, "-", "null")
            ]
            if valid_rows:
                latest = valid_rows[-1]
                bz_gsm = float(latest[3])
                if len(latest) > 6 and latest[6] not in ("", None, "-"):
                    bt_total = float(latest[6])
    except Exception as e:
        _failed_sources.append(f"mag:{e}")

    # Solar flares 24h count by class
    try:
        if isinstance(flare_res, Exception):
            raise flare_res
        data = flare_res.json()
        if isinstance(data, list) and len(data) > 1:
            counts = {"X": 0, "M": 0, "C": 0}
            rows = data[1:] if isinstance(data[0], list) else data
            for row in rows:
                cls = ""
                if isinstance(row, dict):
                    cls = str(row.get("classType", ""))
                elif isinstance(row, list) and len(row) > 3:
                    cls = str(row[3])
                prefix = cls[0].upper() if cls else ""
                if prefix in counts:
                    counts[prefix] += 1
            solar_flares_24h = counts
    except Exception as e:
        _failed_sources.append(f"flares:{e}")

    # Radio flux F10.7
    try:
        if isinstance(flux_res, Exception):
            raise flux_res
        data = flux_res.json()
        if isinstance(data, list) and len(data) > 1:
            for row in reversed(data):
                if isinstance(row, dict) and row.get("flux"):
                    radio_flux_sfu = float(row["flux"])
                    break
                elif isinstance(row, list) and len(row) >= 2:
                    val = row[-1]
                    if val not in ("", None, "-"):
                        radio_flux_sfu = float(val)
                        break
    except Exception as e:
        _failed_sources.append(f"flux:{e}")

    # Aurora oval latitude from Kp
    if kp_index is not None:
        aurora_oval_lat = round(66.5 - (kp_index * 2.8), 1)

    if len(_failed_sources) >= 5:
        from fastapi import HTTPException
        raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

    # Returns: {kp_index: float_or_null, solar_wind_speed: float_or_null, plasma_density: float_or_null, bz_gsm: float_or_null, bt_total: float_or_null, aurora_oval_lat: float_or_null, solar_flares_24h: {X: int, M: int, C: int}, radio_flux_sfu: float_or_null, status: str, message: str}
    return {
        "kp_index": kp_index,
        "solar_wind_speed": solar_wind_speed,
        "plasma_density": plasma_density,
        "bz_gsm": bz_gsm,
        "bt_total": bt_total,
        "aurora_oval_lat": aurora_oval_lat,
        "solar_flares_24h": solar_flares_24h,
        "radio_flux_sfu": radio_flux_sfu,
        "status": "ok",
        "message": ""
    }

@router.get("/space/impact_timeline")
async def space_impact_timeline():
    from fastapi import HTTPException
    _failed_sources = []
    noaa_base = os.getenv('NOAA_SWPC_URL', 'https://services.swpc.noaa.gov')

    kp_forecast = []
    cme_events = []
    radio_blackout_prob = 0.0
    satellite_drag_pct = 0.0
    current_kp = 0.0
    aurora_oval_lat = 66.5

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            kp_res, plasma_res, mag_res, flare_res, flux_res = await asyncio.gather(
                client.get(f"{noaa_base}/products/noaa-planetary-k-index.json"),
                client.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json"),
                client.get(f"{noaa_base}/products/solar-wind/mag-7-day.json"),
                client.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json"),
                client.get(f"{noaa_base}/json/f107_cm_flux.json"),
                return_exceptions=True
            )
    except Exception as e:
        raise HTTPException(status_code=503, detail=f"All NOAA sources failed: {e}")

    if isinstance(kp_res, Exception):
        _failed_sources.append(str(kp_res))
    else:
        try:
            kp_data = kp_res.json()
            valid_rows = [r for r in kp_data[1:] if r and len(r) > 1 and r[1] not in ('', None, '-')]
            if valid_rows:
                latest_kp_row = valid_rows[-1]
                current_kp = float(latest_kp_row[1])
                aurora_oval_lat = round(66.5 - (current_kp * 2.8), 1)
                now_utc = datetime.utcnow()
                for h in range(72):
                    future_time = now_utc + timedelta(hours=h)
                    decay_factor = max(0.3, 1.0 - (h / 96.0))
                    predicted_kp = round(current_kp * decay_factor, 1)
                    label = future_time.strftime('%m/%d %I:%M %p UTC').replace(' 0', ' ')
                    kp_forecast.append({
                        "hour_offset": h,
                        "time_label": label,
                        "predicted_kp": predicted_kp,
                        "aurora_lat": round(66.5 - (predicted_kp * 2.8), 1)
                    })
        except Exception as e:
            _failed_sources.append(f"kp_parse: {e}")

    if isinstance(plasma_res, Exception):
        _failed_sources.append(str(plasma_res))
    else:
        try:
            plasma_data = plasma_res.json()
            valid_plasma = [r for r in plasma_data[1:] if r and len(r) > 2 and r[2] not in ('', None, '-', 'null')]
            if valid_plasma:
                latest = valid_plasma[-1]
                density = float(latest[1]) if latest[1] not in ('', None, '-') else 0.0
                speed = float(latest[2]) if latest[2] not in ('', None, '-') else 0.0
                if speed > 500.0:
                    satellite_drag_pct = round(min(45.0, (speed - 400.0) / 20.0), 1)
                elif speed > 400.0:
                    satellite_drag_pct = round((speed - 400.0) / 40.0, 1)
        except Exception as e:
            _failed_sources.append(f"plasma_parse: {e}")

    if isinstance(mag_res, Exception):
        _failed_sources.append(str(mag_res))
    else:
        try:
            mag_data = mag_res.json()
            valid_mag = [r for r in mag_data[1:] if r and len(r) > 3 and r[3] not in ('', None, '-', 'null')]
            if valid_mag:
                bz_val = float(valid_mag[-1][3])
                if bz_val < -10.0:
                    radio_blackout_prob = min(85.0, abs(bz_val) * 3.0)
                elif bz_val < -5.0:
                    radio_blackout_prob = min(50.0, abs(bz_val) * 5.0)
        except Exception as e:
            _failed_sources.append(f"mag_parse: {e}")

    if isinstance(flare_res, Exception):
        _failed_sources.append(str(flare_res))
    else:
        try:
            flare_data = flare_res.json()
            x_count = 0
            m_count = 0
            for entry in flare_data:
                cls = str(entry.get('classType', '') or entry.get('symbol', ''))
                if cls.startswith('X'):
                    x_count += 1
                elif cls.startswith('M'):
                    m_count += 1
            if x_count > 0:
                radio_blackout_prob = max(radio_blackout_prob, min(90.0, x_count * 25.0))
                cme_events.append({
                    "type": "X-Class Flare Detected",
                    "arrival_hours": 24,
                    "severity": "severe",
                    "description": f"{x_count} X-class flare(s) in past 24h - CME arrival likely within 24 hours"
                })
            if m_count > 3:
                radio_blackout_prob = max(radio_blackout_prob, min(60.0, m_count * 8.0))
        except Exception as e:
            _failed_sources.append(f"flare_parse: {e}")

    if isinstance(flux_res, Exception):
        _failed_sources.append(str(flux_res))
    else:
        try:
            flux_data = flux_res.json()
            if flux_data and len(flux_data) > 0:
                latest_flux_entry = flux_data[-1] if isinstance(flux_data, list) else flux_data
                flux_val = float(latest_flux_entry.get('flux', 0.0) if isinstance(latest_flux_entry, dict) else 0.0)
                if flux_val > 150.0:
                    satellite_drag_pct = max(satellite_drag_pct, round((flux_val - 150.0) / 10.0, 1))
        except Exception as e:
            _failed_sources.append(f"flux_parse: {e}")

    if len(_failed_sources) >= 5:
        raise HTTPException(status_code=503, detail=f"All NOAA SWPC sources failed: {_failed_sources}")

    timeline_items = []
    for i in range(0, min(len(kp_forecast), 72), 3):
        chunk = kp_forecast[i:i+3]
        avg_kp = round(sum(c['predicted_kp'] for c in chunk) / len(chunk), 1) if chunk else 0.0
        max_kp = max((c['predicted_kp'] for c in chunk), default=0.0)
        severity = "quiet" if avg_kp < 3 else "unsettled" if avg_kp < 5 else "active" if avg_kp < 7 else "storming"
        color = "#22c55e" if avg_kp < 3 else "#eab308" if avg_kp < 5 else "#f97316" if avg_kp < 7 else "#ef4444"
        timeline_items.append({
            "start_offset": chunk[0]['hour_offset'] if chunk else i,
            "end_offset": chunk[-1]['hour_offset'] if chunk else i + 2,
            "avg_kp": avg_kp,
            "max_kp": max_kp,
            "severity": severity,
            "color": color,
            "radio_blackout_prob": round(radio_blackout_prob * (0.8 + 0.2 * (i / 72.0)), 1),
            "satellite_drag_pct": round(satellite_drag_pct * (1.0 + 0.1 * (i / 72.0)), 1)
        })

    # Returns: {kp_forecast: [{hour_offset: int, time_label: str_HH_MM_AM, predicted_kp: float, aurora_lat: float}], timeline_items: [{start_offset: int, end_offset: int, avg_kp: float, max_kp: float, severity: str, color: str, radio_blackout_prob: float_0_to_100, satellite_drag_pct: float_0_to_100}], cme_events: [{type: str, arrival_hours: int, severity: str, description: str}], radio_blackout_prob: float_0_to_100, satellite_drag_pct: float_0_to_100, current_kp: float, aurora_oval_lat: float, total_hours: int, status: str}
    return {
        "kp_forecast": kp_forecast,
        "timeline_items": timeline_items,
        "cme_events": cme_events,
        "radio_blackout_prob": round(radio_blackout_prob, 1),
        "satellite_drag_pct": round(satellite_drag_pct, 1),
        "current_kp": current_kp,
        "aurora_oval_lat": aurora_oval_lat,
        "total_hours": 72,
        "status": "ok" if len(_failed_sources) == 0 else "partial",
        "failed_sources": _failed_sources
    }

@router.get("/space/earth-impact")
async def space_earth_impact():
    try:
        import os, asyncio, httpx
        from fastapi import HTTPException

        noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")
        _failed_sources = []
        _total_sources = 4

        async def fetch_kp():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                    if r.status_code != 200:
                        return None
                    data = r.json()
                    valid = [row for row in data[1:] if row and len(row) > 1 and row[1] not in ("", None, "-")]
                    if not valid:
                        return None
                    return float(valid[-1][1])
            except Exception:
                _failed_sources.append("kp_index")
                return None

        async def fetch_plasma():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                    if r.status_code != 200:
                        return None
                    data = r.json()
                    valid = [row for row in data[1:] if row and len(row) > 3 and row[2] not in ("", None, "-")]
                    if not valid:
                        return None
                    latest = valid[-1]
                    return {"density": float(latest[1]), "speed": float(latest[2]), "temperature": float(latest[3])}
            except Exception:
                _failed_sources.append("plasma")
                return None

        async def fetch_mag():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
                    if r.status_code != 200:
                        return None
                    data = r.json()
                    valid = [row for row in data[1:] if row and len(row) > 3 and row[3] not in ("", None, "-")]
                    if not valid:
                        return None
                    latest = valid[-1]
                    return {"bz_gsm": float(latest[3]), "bt": float(latest[6]) if len(latest) > 6 else None}
            except Exception:
                _failed_sources.append("mag")
                return None

        async def fetch_flares():
            try:
                async with httpx.AsyncClient(timeout=15.0) as c:
                    r = await c.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json")
                    if r.status_code != 200:
                        return {"X": 0, "M": 0, "C": 0}
                    data = r.json()
                    counts = {"X": 0, "M": 0, "C": 0}
                    for entry in data:
                        flux_val = str(entry.get("flux", ""))
                        if flux_val.startswith("X"):
                            counts["X"] += 1
                        elif flux_val.startswith("M"):
                            counts["M"] += 1
                        elif flux_val.startswith("C"):
                            counts["C"] += 1
                    return counts
            except Exception:
                _failed_sources.append("flares")
                return {"X": 0, "M": 0, "C": 0}

        kp_result, plasma_result, mag_result, flares_result = await asyncio.gather(
            fetch_kp(), fetch_plasma(), fetch_mag(), fetch_flares()
        )

        if len(_failed_sources) >= _total_sources:
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        kp_index = kp_result if kp_result is not None else 0.0
        solar_wind_speed = plasma_result["speed"] if plasma_result else None
        plasma_density = plasma_result["density"] if plasma_result else None
        bz_gsm = mag_result["bz_gsm"] if mag_result else None
        bt_field = mag_result["bt"] if mag_result else None
        solar_flares = flares_result if flares_result else {"X": 0, "M": 0, "C": 0}

        aurora_oval_lat = round(66.5 - (kp_index * 2.8), 1)

        geomag_storm_level = "Quiet"
        if kp_index >= 8:
            geomag_storm_level = "Severe G4-G5"
        elif kp_index >= 7:
            geomag_storm_level = "Strong G3"
        elif kp_index >= 6:
            geomag_storm_level = "Moderate G2"
        elif kp_index >= 5:
            geomag_storm_level = "Active G1"

        power_grid_risk = "Low"
        power_grid_detail = "Minimal geomagnetic induced currents detected. Grid operations nominal."
        if kp_index >= 7:
            power_grid_risk = "High"
            power_grid_detail = "Strong geomagnetic storm conditions. Elevated risk of transformer damage and voltage instability in high-latitude grids."
        elif kp_index >= 5:
            power_grid_risk = "Moderate"
            power_grid_detail = "Active geomagnetic conditions. Minor GIC fluctuations possible in transformer networks at high latitudes."

        gps_accuracy_m = 1.5
        gps_detail = "GPS positioning operating within normal accuracy parameters."
        if kp_index >= 7:
            gps_accuracy_m = 10.0
            gps_detail = "Significant ionospheric distortion causing GPS position errors up to 10 meters. Aviation and survey-grade users affected."
        elif kp_index >= 5:
            gps_accuracy_m = 5.0
            gps_detail = "Moderate ionospheric delays increasing GPS positional uncertainty to approximately 5 meters."

        hf_radio_status = "Normal"
        hf_radio_detail = "HF radio propagation conditions are normal. No significant absorption or blackout events."
        if kp_index >= 7:
            hf_radio_status = "Severely Degraded"
            hf_radio_detail = "Polar cap absorption and HF blackouts likely. Long-distance aviation and maritime communications severely disrupted."
        elif kp_index >= 5:
            hf_radio_status = "Degraded"
            hf_radio_detail = "Increased HF signal absorption on polar routes. Intermittent communication degradation expected."

        satellite_risk = "Low"
        satellite_detail = "No elevated radiation exposure to satellite systems. Orbital operations nominal."
        if kp_index >= 7:
            satellite_risk = "High"
            satellite_detail = "Enhanced particle flux threatening satellite electronics. Increased surface charging and deep dielectric charging risk."
        elif kp_index >= 5:
            satellite_risk = "Moderate"
            satellite_detail = "Elevated particle environment. Minor single-event upsets possible in sensitive satellite components."

        drag_altitude_change = 0.0
        if solar_wind_speed is not None and solar_wind_speed > 600:
            drag_altitude_change = round((solar_wind_speed - 400) * 0.01, 2)

        summary_parts = []
        if kp_index >= 5:
            summary_parts.append(f"Kp index at {kp_index} indicating {geomag_storm_level} conditions")
        else:
            summary_parts.append(f"Kp index at {kp_index}, geomagnetic field quiet to active")
        if solar_wind_speed is not None:
            summary_parts.append(f"solar wind at {round(solar_wind_speed)} km/s")
        if bz_gsm is not None and bz_gsm < -5:
            summary_parts.append(f"southward IMF Bz at {round(bz_gsm, 1)} nT driving coupling")
        summary_text = "; ".join(summary_parts) + "."

        # Returns: {kp_index: float, geomag_storm_level: str, aurora_oval_lat: float, solar_wind_speed: float_or_null, plasma_density: float_or_null, bz_gsm: float_or_null, bt_field: float_or_null, solar_flares_24h: {X: int, M: int, C: int}, power_grid_risk: str, power_grid_detail: str, gps_accuracy_m: float, gps_detail: str, hf_radio_status: str, hf_radio_detail: str, satellite_risk: str, satellite_detail: str, drag_altitude_change_km: float, summary: str, failed_sources: list}
        return {
            "kp_index": kp_index,
            "geomag_storm_level": geomag_storm_level,
            "aurora_oval_lat": aurora_oval_lat,
            "solar_wind_speed": solar_wind_speed,
            "plasma_density": plasma_density,
            "bz_gsm": bz_gsm,
            "bt_field": bt_field,
            "solar_flares_24h": solar_flares,
            "power_grid_risk": power_grid_risk,
            "power_grid_detail": power_grid_detail,
            "gps_accuracy_m": gps_accuracy_m,
            "gps_detail": gps_detail,
            "hf_radio_status": hf_radio_status,
            "hf_radio_detail": hf_radio_detail,
            "satellite_risk": satellite_risk,
            "satellite_detail": satellite_detail,
            "drag_altitude_change_km": drag_altitude_change,
            "summary": summary_text,
            "failed_sources": _failed_sources
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "kp_index": 0.0,
            "geomag_storm_level": "Unknown",
            "aurora_oval_lat": 66.5,
            "solar_wind_speed": None,
            "plasma_density": None,
            "bz_gsm": None,
            "bt_field": None,
            "solar_flares_24h": {"X": 0, "M": 0, "C": 0},
            "power_grid_risk": "Unknown",
            "power_grid_detail": "Service temporarily unavailable.",
            "gps_accuracy_m": 0.0,
            "gps_detail": "Data unavailable.",
            "hf_radio_status": "Unknown",
            "hf_radio_detail": "Data unavailable.",
            "satellite_risk": "Unknown",
            "satellite_detail": "Data unavailable.",
            "drag_altitude_change_km": 0.0,
            "summary": "Space weather data temporarily unavailable.",
            "failed_sources": ["all"]
        }

@router.post("/ai/space-earth-impact-explain")
async def ai_space_earth_impact_explain():
    try:
        import os, asyncio, httpx, re
        from pathlib import Path
        from fastapi import HTTPException

        noaa_base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov")

        async def fetch_all_data():
            async def get_kp():
                try:
                    async with httpx.AsyncClient(timeout=15.0) as c:
                        r = await c.get(f"{noaa_base}/products/noaa-planetary-k-index.json")
                        if r.status_code != 200:
                            return None
                        data = r.json()
                        valid = [row for row in data[1:] if row and len(row) > 1 and row[1] not in ("", None, "-")]
                        return float(valid[-1][1]) if valid else None
                except Exception:
                    return None

            async def get_plasma():
                try:
                    async with httpx.AsyncClient(timeout=15.0) as c:
                        r = await c.get(f"{noaa_base}/products/solar-wind/plasma-7-day.json")
                        if r.status_code != 200:
                            return {}
                        data = r.json()
                        valid = [row for row in data[1:] if row and len(row) > 3 and row[2] not in ("", None, "-")]
                        if not valid:
                            return {}
                        lat_row = valid[-1]
                        return {"speed": float(lat_row[2]), "density": float(lat_row[1])}
                except Exception:
                    return {}

            async def get_mag():
                try:
                    async with httpx.AsyncClient(timeout=15.0) as c:
                        r = await c.get(f"{noaa_base}/products/solar-wind/mag-7-day.json")
                        if r.status_code != 200:
                            return {}
                        data = r.json()
                        valid = [row for row in data[1:] if row and len(row) > 3 and row[3] not in ("", None, "-")]
                        if not valid:
                            return {}
                        return {"bz_gsm": float(valid[-1][3])}
                except Exception:
                    return {}

            async def get_flares():
                try:
                    async with httpx.AsyncClient(timeout=15.0) as c:
                        r = await c.get(f"{noaa_base}/json/goes/primary/xrays-1-day.json")
                        if r.status_code != 200:
                            return {"X": 0, "M": 0, "C": 0}
                        data = r.json()
                        counts = {"X": 0, "M": 0, "C": 0}
                        for e in data:
                            fv = str(e.get("flux", ""))
                            for cls in ("X", "M", "C"):
                                if fv.startswith(cls):
                                    counts[cls] += 1
                        return counts
                except Exception:
                    return {"X": 0, "M": 0, "C": 0}

            async def get_flux():
                try:
                    async with httpx.AsyncClient(timeout=15.0) as c:
                        r = await c.get(f"{noaa_base}/json/f107_cm_flux.json")
                        if r.status_code != 200:
                            return None
                        data = r.json()
                        if isinstance(data, list) and len(data) > 1:
                            last = data[-1]
                            if isinstance(last, dict):
                                return float(last.get("flux", 0))
                        return None
                except Exception:
                    return None

            kp, plasma, mag, flares, flux = await asyncio.gather(get_kp(), get_plasma(), get_mag(), get_flares(), get_flux())
            return kp, plasma, mag, flares, flux

        kp_val, plasma_data, mag_data, flare_data, flux_val = await fetch_all_data()
        kp_index = kp_val if kp_val is not None else 0.0
        wind_speed = plasma_data.get("speed")
        density = plasma_data.get("density")
        bz = mag_data.get("bz_gsm")
        aurora_lat = round(66.5 - (kp_index * 2.8), 1)

        data_block = (
            f"CURRENT SPACE WEATHER DATA:\n"
            f"Kp Index: {kp_index}\n"
            f"Solar Wind Speed: {wind_speed if wind_speed else 'N/A'} km/s\n"
            f"Plasma Density: {density if density else 'N/A'} n/cc\n"
            f"IMF Bz (GSM): {bz if bz else 'N/A'} nT\n"
            f"Solar Radio Flux F10.7: {flux_val if flux_val else 'N/A'} sfu\n"
            f"X-Class Flares (24h): {flare_data.get('X', 0)}\n"
            f"M-Class Flares (24h): {flare_data.get('M', 0)}\n"
            f"C-Class Flares (24h): {flare_data.get('C', 0)}\n"
            f"Aurora Oval Southernmost Latitude: {aurora_lat}\n\n"
            f"Explain what these conditions mean for Earth systems today in plain English. "
            f"Cover: power grid vulnerability, GPS accuracy impact, radio communication disruption, "
            f"and satellite operations risk. Be specific about current conditions and practical implications."
        )

        persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "julian_rourke.md"
        persona_system = persona_path.read_text(encoding="utf-8") if persona_path.exists() else "You are Julian Rourke, a space weather analyst explaining geomagnetic conditions to the public."

        llm_result = await _safe_call_llm(
            model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name="Julian Rourke"
        )

        raw_text = llm_result.get("text", "").strip() if isinstance(llm_result, dict) else str(llm_result).strip()
        clean_text = re.sub(r"\*\*(.*?)\*\*", r"\1", raw_text)
        clean_text = re.sub(r"\*(.*?)\*", r"\1", clean_text)
        clean_text = re.sub(r"^#{1,6}\s+", "", clean_text, flags=re.MULTILINE)
        clean_text = re.sub(r"^[-*]\s+", "", clean_text, flags=re.MULTILINE)
        clean_text = re.sub(r"`([^`]*)`", r"\1", clean_text)
        clean_text = clean_text.strip()

        # Returns: {analysis: str, timestamp: str}
        from datetime import datetime
        return {
            "analysis": clean_text if clean_text else "Analysis unavailable.",
            "timestamp": datetime.utcnow().strftime("%Y-%m-%d %I:%M %p UTC")
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "analysis": "AI analysis service temporarily unavailable. Please try again shortly.",
            "timestamp": ""
        }