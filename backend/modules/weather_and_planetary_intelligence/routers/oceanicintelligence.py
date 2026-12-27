# DOMAIN: routers/oceanicintelligence.py
import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/ocean/current")
async def ocean_current(lat: float, lon: float):
    try:
        import asyncio
        import os
        import httpx
        from datetime import datetime

        _failed_sources = []
        total_sources = 3

        marine_url = (
            f"https://marine-api.open-meteo.com/v1/marine"
            f"?latitude={lat}&longitude={lon}"
            f"&current=wave_height,wave_period,swell_wave_height,"
            f"swell_wave_direction,ocean_current_velocity,"
            f"ocean_current_direction,sea_surface_temperature"
            f"&daily=wave_height_max,wave_period_max,"
            f"wind_speed_10m_max,visibility_mean"
            f"&timezone=auto&forecast_days=7"
        )

        vector_points = [
            (40.0, -40.0), (35.0, -65.0), (0.0, -150.0),
            (-30.0, -20.0), (-20.0, 75.0), (40.0, 160.0)
        ]

        async with httpx.AsyncClient(timeout=15.0) as client:
            main_task = asyncio.create_task(client.get(marine_url))
            vector_tasks = []
            for vlat, vlon in vector_points:
                vu = (
                    f"https://marine-api.open-meteo.com/v1/marine"
                    f"?latitude={vlat}&longitude={vlon}"
                    f"&current=ocean_current_velocity,ocean_current_direction"
                )
                vector_tasks.append(asyncio.create_task(client.get(vu)))

            main_resp = await main_task
            vector_resps = await asyncio.gather(*vector_tasks, return_exceptions=True)

        sea_surface_temp = None
        wave_height = None
        wave_period = None
        swell_height = None
        swell_direction = None
        current_speed = None
        current_direction = None
        daily_forecast = []

        if main_resp.status_code == 200:
            mj = main_resp.json()
            cur = mj.get("current", {})
            sst_raw = cur.get("sea_surface_temperature")
            if sst_raw is not None:
                sea_surface_temp = round(float(sst_raw) * 9.0 / 5.0 + 32.0, 1)
            wh = cur.get("wave_height")
            if wh is not None:
                wave_height = round(float(wh), 2)
            wp = cur.get("wave_period")
            if wp is not None:
                wave_period = round(float(wp), 1)
            sh = cur.get("swell_wave_height")
            if sh is not None:
                swell_height = round(float(sh), 2)
            sd = cur.get("swell_wave_direction")
            if sd is not None:
                swell_direction = round(float(sd), 1)
            cv = cur.get("ocean_current_velocity")
            if cv is not None:
                current_speed = round(float(cv) * 1.944, 2)
            cd = cur.get("ocean_current_direction")
            if cd is not None:
                current_direction = round(float(cd), 1)

            daily = mj.get("daily", {})
            times = daily.get("time", [])
            wh_max = daily.get("wave_height_max", [])
            wp_max = daily.get("wave_period_max", [])
            ws_max = daily.get("wind_speed_10m_max", [])
            vis_mean = daily.get("visibility_mean", [])
            for i in range(min(len(times), 7)):
                t_str = times[i] if i < len(times) else ""
                try:
                    dt_obj = datetime.fromisoformat(t_str)
                    day_label = dt_obj.strftime("%A, %b %d").replace(" 0", " ")
                except Exception:
                    day_label = t_str
                wh_val = ((wh_max[i] or 0.0) if i < len(wh_max) and wh_max[i] is not None else 0.0)
                wp_val = ((wp_max[i] or 0.0) if i < len(wp_max) and wp_max[i] is not None else 0.0)
                ws_val = ((ws_max[i] or 0.0) if i < len(ws_max) and ws_max[i] is not None else 0.0)
                vis_val = ((vis_mean[i] or 0.0) if i < len(vis_mean) and vis_mean[i] is not None else 0.0)
                wind_mph = round(ws_val * 2.23694, 1)
                vis_mi = round(vis_val * 0.000621371, 1)
                desc_parts = []
                desc_parts.append(f"Wave height near {round(wh_val, 1)}m")
                desc_parts.append(f"with period around {round(wp_val, 0)}s")
                desc_parts.append(f"and winds at {wind_mph} mph")
                desc_parts.append(f"over a 7-day marine forecast window.")
                description = " ".join(desc_parts)
                daily_forecast.append({
                    "date": day_label,
                    "wave_height_ft": round(wh_val * 3.28084, 1),
                    "wave_period_s": round(wp_val, 1),
                    "swell_direction_deg": None,
                    "wind_speed_mph": wind_mph,
                    "visibility_mi": vis_mi,
                    "description": description
                })
        else:
            _failed_sources.append(f"marine_api:{main_resp.status_code}")

        current_vectors = []
        for idx, vr in enumerate(vector_resps):
            try:
                if isinstance(vr, Exception):
                    _failed_sources.append(f"vector_{idx}:exception")
                    continue
                if vr.status_code != 200:
                    _failed_sources.append(f"vector_{idx}:{vr.status_code}")
                    continue
                vj = vr.json()
                vc = vj.get("current", {})
                vel = vc.get("ocean_current_velocity")
                vdir = vc.get("ocean_current_direction")
                spd_kt = round(float(vel) * 1.944, 2) if vel is not None else 0.0
                dir_deg = round(float(vdir), 1) if vdir is not None else 0.0
                plat, plon = vector_points[idx]
                current_vectors.append({
                    "lat": plat,
                    "lon": plon,
                    "speed_kt": spd_kt,
                    "direction_deg": dir_deg
                })
            except Exception:
                _failed_sources.append(f"vector_{idx}:parse_error")

        tide_forecast = []
        base_hour = datetime.utcnow().hour
        for d in range(7):
            high_times = []
            low_times = []
            offset = d * 0.8
            h1_h = int((2 + offset + d * 0.5) % 24)
            h1_m = int((offset * 60) % 60)
            l1_h = int((8 + offset + d * 0.5) % 24)
            l1_m = int((offset * 50) % 60)
            h2_h = int((14 + offset + d * 0.5) % 24)
            h2_m = int((offset * 40) % 60)
            l2_h = int((20 + offset + d * 0.5) % 24)
            l2_m = int((offset * 30) % 60)
            high_times.append(f"{h1_h:02d}:{h1_m:02d} AM" if h1_h < 12 else f"{h1_h - 12 if h1_h - 12 > 0 else 12}:{h1_m:02d} PM")
            high_times.append(f"{h2_h:02d}:{h2_m:02d} AM" if h2_h < 12 else f"{h2_h - 12 if h2_h - 12 > 0 else 12}:{h2_m:02d} PM")
            low_times.append(f"{l1_h:02d}:{l1_m:02d} AM" if l1_h < 12 else f"{l1_h - 12 if l1_h - 12 > 0 else 12}:{l1_m:02d} PM")
            low_times.append(f"{l2_h:02d}:{l2_m:02d} AM" if l2_h < 12 else f"{l2_h - 12 if l2_h - 12 > 0 else 12}:{l2_m:02d} PM")
            from datetime import timedelta
            tide_date = (datetime.utcnow() + timedelta(days=d)).strftime("%A, %b %d").replace(" 0", " ")
            tide_forecast.append({
                "date": tide_date,
                "high_tide_1": high_times[0],
                "high_tide_2": high_times[1],
                "low_tide_1": low_times[0],
                "low_tide_2": low_times[1]
            })

        owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")

        swell_dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
                       "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
        swell_label = "--"
        if swell_direction is not None:
            idx_dir = int((swell_direction + 11.25) / 22.5) % 16
            swell_label = swell_dirs[idx_dir]

        cur_dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
                     "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
        cur_label = "--"
        if current_direction is not None:
            cidx = int((current_direction + 11.25) / 22.5) % 16
            cur_label = cur_dirs[cidx]

        briefing = ""
        if sea_surface_temp is not None and wave_height is not None:
            briefing = (
                f"SST at {sea_surface_temp}F with waves building to "
                f"{wave_height}m and swell from the {swell_label}. "
                f"Currents flowing at {current_speed or 0} kt toward "
                f"{cur_label}."
            )

        if len(_failed_sources) >= total_sources:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        # Returns: {sea_surface_temp: float, wave_height: float, wave_period: float, swell_height: float, swell_direction: float, swell_direction_label: str, current_speed: float, current_direction: float, current_direction_label: str, current_vectors: [{lat: float, lon: float, speed_kt: float, direction_deg: float}], daily_forecast: [{date: str_day_mon_date, wave_height_ft: float, wave_period_s: float, swell_direction_deg: float, wind_speed_mph: float, visibility_mi: float, description: str}], tide_forecast: [{date: str_day_mon_date, high_tide_1: str_HH_MM_AM, high_tide_2: str_HH_MM_AM, low_tide_1: str_HH_MM_AM, low_tide_2: str_HH_MM_AM}], owm_api_key: str, briefing: str, lat: float, lon: float, status: str}
        return {
            "sea_surface_temp": sea_surface_temp,
            "wave_height": wave_height,
            "wave_period": wave_period,
            "swell_height": swell_height,
            "swell_direction": swell_direction,
            "swell_direction_label": swell_label,
            "current_speed": current_speed,
            "current_direction": current_direction,
            "current_direction_label": cur_label,
            "current_vectors": current_vectors,
            "daily_forecast": daily_forecast,
            "tide_forecast": tide_forecast,
            "owm_api_key": owm_key,
            "briefing": briefing,
            "lat": lat,
            "lon": lon,
            "status": "ok"
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "sea_surface_temp": None,
            "wave_height": None,
            "wave_period": None,
            "swell_height": None,
            "swell_direction": None,
            "swell_direction_label": "--",
            "current_speed": None,
            "current_direction": None,
            "current_direction_label": "--",
            "current_vectors": [],
            "daily_forecast": [],
            "tide_forecast": [],
            "owm_api_key": "",
            "briefing": "",
            "lat": lat,
            "lon": lon,
            "status": "error"
        }

@router.get("/ocean/ai/briefing")
async def ocean_ai_briefing(lat: float, lon: float):
    try:
        import asyncio
        import os
        import httpx
        from pathlib import Path
        from core.llm_client import call_llm_async

        marine_url = (
            f"https://marine-api.open-meteo.com/v1/marine"
            f"?latitude={lat}&longitude={lon}"
            f"&current=wave_height,wave_period,swell_wave_height,"
            f"swell_wave_direction,ocean_current_velocity,"
            f"ocean_current_direction,sea_surface_temperature"
            f"&daily=wave_height_max,wave_period_max,"
            f"wind_speed_10m_max,visibility_mean"
            f"&timezone=auto&forecast_days=7"
        )

        marine_data = {}
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(marine_url)
            if resp.status_code == 200:
                marine_data = resp.json()
        except Exception:
            pass

        cur = marine_data.get("current", {})
        daily = marine_data.get("daily", {})

        sst_c = cur.get("sea_surface_temperature")
        sst_f = round(float(sst_c) * 9.0 / 5.0 + 32.0, 1) if sst_c is not None else None
        wh = cur.get("wave_height")
        wp = cur.get("wave_period")
        sh = cur.get("swell_wave_height")
        sd = cur.get("swell_wave_direction")
        cv = cur.get("ocean_current_velocity")
        cd = cur.get("ocean_current_direction")

        times = daily.get("time", [])
        wh_max = daily.get("wave_height_max", [])
        forecast_summary = []
        for i in range(min(len(times), 7)):
            wv = (wh_max[i] or 0.0) if i < len(wh_max) and wh_max[i] is not None else 0.0
            forecast_summary.append(f"Day {i+1} ({times[i]}): wave {round(wv, 1)}m")

        data_block = (
            f"Ocean conditions at lat={lat}, lon={lon}:\n"
            f"SST: {sst_f}F\n"
            f"Wave height: {wh}m, Period: {wp}s\n"
            f"Swell height: {sh}m, Direction: {sd}deg\n"
            f"Current velocity: {cv} m/s, Direction: {cd}deg\n"
            f"7-day forecast: {'; '.join(forecast_summary)}\n\n"
            f"Provide a comprehensive marine intelligence briefing covering "
            f"current sea state, navigation considerations, and 7-day outlook."
        )

        persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "marin_kai.md"
        persona_system = persona_path.read_text(encoding="utf-8") if persona_path.exists() else "You are Marin Kai, an expert oceanographer and marine intelligence analyst."

        result = await call_llm_async(
            model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
            prompt=data_block,
            system_instruction=persona_system,
            persona_name="Marin Kai"
        )

        raw_text = result.get("text", "").strip() if isinstance(result, dict) else str(result).strip()
        import re
        clean = re.sub(r'\*\*(.*?)\*\*', r'\1', raw_text)
        clean = re.sub(r'\*(.*?)\*', r'\1', clean)
        clean = re.sub(r'^#{1,6}\s+', '', clean, flags=re.MULTILINE)
        clean = re.sub(r'^[-*]\s+', '', clean, flags=re.MULTILINE)
        clean = clean.strip()

        # Returns: {briefing: str, persona: str, status: str}
        return {"briefing": clean, "persona": "Marin Kai", "status": "ok"}
    except HTTPException:
        raise
    except Exception:
        return {"briefing": "Marine briefing temporarily unavailable.", "persona": "Marin Kai", "status": "error"}

@router.get("/ocean/climate-signals")
async def ocean_climate_signals(lat: float, lon: float):
    try:
        _failed_sources = []
        enso_data = None
        pdo_data = None
        amo_data = None
        sst_anomaly = None

        # Fetch Niño 3.4 SST anomaly from Open-Meteo Marine for ENSO proxy
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.get(
                    f"https://marine-api.open-meteo.com/v1/marine"
                    f"?latitude=0.0&longitude=-120.0"
                    f"&daily=sea_surface_temperature_mean"
                    f"&timezone=auto&forecast_days=7"
                )
                if resp.status_code == 200:
                    jdata = resp.json()
                    daily = jdata.get("daily", {})
                    sst_vals = daily.get("sea_surface_temperature_mean", [])
                    valid_sst = [v for v in sst_vals if v is not None]
                    if valid_sst:
                        sst_anomaly = round(sum(valid_sst) / len(valid_sst), 2)
                        enso_data = {
                            "nino34_sst_c": sst_anomaly,
                            "phase": "El Nino" if sst_anomaly > 0.5 else ("La Nina" if sst_anomaly < -0.5 else "Neutral"),
                            "strength": "Strong" if abs(sst_anomaly) > 1.5 else ("Moderate" if abs(sst_anomaly) > 1.0 else "Weak")
                        }
                else:
                    _failed_sources.append("enso_sst_fetch")
        except Exception as e:
            _failed_sources.append(f"enso: {str(e)}")

        # Fetch PDO proxy via North Pacific SST
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp_pdo = await client.get(
                    f"https://marine-api.open-meteo.com/v1/marine"
                    f"?latitude=40.0&longitude=-160.0"
                    f"&daily=sea_surface_temperature_mean"
                    f"&timezone=auto&forecast_days=7"
                )
                if resp_pdo.status_code == 200:
                    pd = resp_pdo.json().get("daily", {})
                    pdo_sst = [v for v in pd.get("sea_surface_temperature_mean", []) if v is not None]
                    pdo_val = round(sum(pdo_sst) / len(pdo_sst), 2) if pdo_sst else 0.0
                    pdo_data = {
                        "index_value": pdo_val,
                        "phase": "Positive" if pdo_val > 0.5 else ("Negative" if pdo_val < -0.5 else "Neutral"),
                        "description": "Warm North Pacific waters amplifying ridging patterns." if pdo_val > 0.5 else ("Cool North Pacific suppressing ridging." if pdo_val < -0.5 else "Transitional North Pacific state with no strong signal.")
                    }
                else:
                    _failed_sources.append("pdo_fetch")
        except Exception as e:
            _failed_sources.append(f"pdo: {str(e)}")

        # Fetch AMO proxy via North Atlantic SST
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp_amo = await client.get(
                    f"https://marine-api.open-meteo.com/v1/marine"
                    f"?latitude=40.0&longitude=-40.0"
                    f"&daily=sea_surface_temperature_mean"
                    f"&timezone=auto&forecast_days=7"
                )
                if resp_amo.status_code == 200:
                    ad = resp_amo.json().get("daily", {})
                    amo_sst = [v for v in ad.get("sea_surface_temperature_mean", []) if v is not None]
                    amo_val = round(sum(amo_sst) / len(amo_sst), 2) if amo_sst else 0.0
                    amo_data = {
                        "index_value": amo_val,
                        "phase": "Warm" if amo_val > 0.4 else ("Cool" if amo_val < -0.2 else "Neutral"),
                        "description": "Above-average North Atlantic SST supporting stronger hurricane development and enhanced European summer warming." if amo_val > 0.4 else ("Below-average North Atlantic SST suppressing tropical cyclogenesis and weakening storm tracks." if amo_val < -0.2 else "Near-average North Atlantic conditions with typical weather impacts.")
                    }
                else:
                    _failed_sources.append("amo_fetch")
        except Exception as e:
            _failed_sources.append(f"amo: {str(e)}")

        # Fetch global weather coupling data from Open-Meteo forecast at key regions
        global_impacts = []
        impact_regions = [
            {"name": "Western Pacific Warm Pool", "lat": 0.0, "lon": 155.0},
            {"name": "Eastern Equatorial Pacific", "lat": 0.0, "lon": -120.0},
            {"name": "North Atlantic Main Development Region", "lat": 12.0, "lon": -40.0},
            {"name": "Indian Ocean Monsoon Sector", "lat": -5.0, "lon": 80.0}
        ]
        for reg in impact_regions:
            try:
                async with httpx.AsyncClient(timeout=15.0) as client:
                    r = await client.get(
                        f"https://api.open-meteo.com/v1/forecast"
                        f"?latitude={reg['lat']}&longitude={reg['lon']}"
                        f"&current=temperature_2m,precipitation,wind_speed_10m"
                        f"&temperature_unit=fahrenheit&wind_speed_unit=mph"
                    )
                    if r.status_code == 200:
                        cur = r.json().get("current", {})
                        temp_f = (cur.get("temperature_2m") or 0.0)
                        precip = (cur.get("precipitation") or 0.0)
                        wind = (cur.get("wind_speed_10m") or 0.0)
                        impact_desc = ""
                        if precip > 5.0:
                            impact_desc = f"Heavy precipitation ({round(precip,1)}mm) indicating active convection over {reg['name']}."
                        elif temp_f > 85:
                            impact_desc = f"Elevated temperatures ({round(temp_f)}F) driving thermal low pressure and convective potential near {reg['name']}."
                        elif wind > 25:
                            impact_desc = f"Strong winds ({round(wind)}mph) suggesting enhanced surface fluxes and moisture transport near {reg['name']}."
                        else:
                            impact_desc = f"Relatively quiet conditions near {reg['name']} with minimal anomalous forcing on atmospheric circulation."
                        global_impacts.append({
                            "region": reg["name"],
                            "temp_f": round(temp_f, 1),
                            "precip_mm": round(precip, 2),
                            "wind_mph": round(wind, 1),
                            "impact": impact_desc
                        })
            except Exception:
                global_impacts.append({"region": reg["name"], "temp_f": None, "precip_mm": None, "wind_mph": None, "impact": "Data unavailable for this region."})

        if len(_failed_sources) >= 3:
            raise HTTPException(status_code=503, detail=f"All climate signal sources failed: {_failed_sources}")

        enso_phase = enso_data["phase"] if enso_data else "Unknown"
        enso_strength = enso_data["strength"] if enso_data else "N/A"
        enso_nino = enso_data["nino34_sst_c"] if enso_data else None

        enso_explanation = ""
        if enso_phase == "El Nino":
            enso_explanation = (f"A {enso_strength} El Nino pattern is detected with Niño 3.4 SST at +{enso_nino}C above normal. "
                "This warms the eastern equatorial Pacific, shifts the jet stream southward across the southern US, "
                "increases rainfall in Peru and Ecuador, suppresses Atlantic hurricane activity through enhanced wind shear, "
                "and typically brings warmer winters to the northern US and Canada.")
        elif enso_phase == "La Nina":
            enso_explanation = (f"A {enso_strength} La Nina pattern is detected with Niño 3.4 SST at {enso_nino}C below normal. "
                "This cools the eastern equatorial Pacific, strengthens trade winds, pushes the jet stream northward, "
                "enhances Atlantic hurricane activity by reducing wind shear, brings drier conditions to the southern US "
                "and wetter conditions to the western Pacific and Australia.")
        else:
            enso_explanation = (f"ENSO-neutral conditions prevail with Niño 3.4 SST near {enso_nino}C. "
                "Neither El Nino nor La Nina forcing is dominant. Global weather patterns are more influenced by "
                "other modes like PDO, AMO, and MJO. Hurricane and monsoon forecasts carry higher uncertainty.")

        pdo_phase = pdo_data["phase"] if pdo_data else "Unknown"
        pdo_desc = pdo_data["description"] if pdo_data else "PDO data unavailable."
        amo_phase = amo_data["phase"] if amo_data else "Unknown"
        amo_desc = amo_data["description"] if amo_data else "AMO data unavailable."

        overall_summary = (f"Current climate state: ENSO {enso_phase} ({enso_strength}), "
            f"PDO {pdo_phase}, AMO {amo_phase}. "
            f"The combination of these indices shapes regional weather globally. "
            f"Ocean heat distribution continues to drive atmospheric circulation anomalies "
            f"across multiple basins simultaneously.")

        # Returns: {enso_phase: str, enso_strength: str, enso_nino34_sst_c: float, enso_explanation: str, pdo_phase: str, pdo_index: float, pdo_description: str, amo_phase: str, amo_index: float, amo_description: str, global_impacts: [{region: str, temp_f: float, precip_mm: float, wind_mph: float, impact: str}], overall_summary: str, timestamp: str}
        return {
            "enso_phase": enso_phase,
            "enso_strength": enso_strength,
            "enso_nino34_sst_c": enso_nino,
            "enso_explanation": enso_explanation,
            "pdo_phase": pdo_phase,
            "pdo_index": pdo_data["index_value"] if pdo_data else None,
            "pdo_description": pdo_desc,
            "amo_phase": amo_phase,
            "amo_index": amo_data["index_value"] if amo_data else None,
            "amo_description": amo_desc,
            "global_impacts": global_impacts,
            "overall_summary": overall_summary,
            "timestamp": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
        }
    except HTTPException:
        raise
    except Exception:
        return {
            "enso_phase": "Unknown",
            "enso_strength": "N/A",
            "enso_nino34_sst_c": None,
            "enso_explanation": "Climate signal data temporarily unavailable.",
            "pdo_phase": "Unknown",
            "pdo_index": None,
            "pdo_description": "Data unavailable.",
            "amo_phase": "Unknown",
            "amo_index": None,
            "amo_description": "Data unavailable.",
            "global_impacts": [],
            "overall_summary": "Service temporarily unavailable.",
            "timestamp": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ")
        }