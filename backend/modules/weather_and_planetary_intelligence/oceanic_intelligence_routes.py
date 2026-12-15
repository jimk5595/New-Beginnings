import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/ocean/current")
async def ocean_current(lat: float = 40.0, lon: float = -40.0):
    try:
        import os, asyncio, httpx, math
        from datetime import datetime, timedelta
        _failed = []
        marine_base = "https://marine-api.open-meteo.com/v1/marine"
        forecast_base = os.getenv("OPEN_METEO_SUITE_URL", "https://api.open-meteo.com/v1/forecast")
        if "open-meteo.com" not in forecast_base:
            forecast_base = "https://api.open-meteo.com/v1/forecast"
        owm_key = os.getenv("OPEN_WEATHER_MAP_KEY", "")

        async def _get(url):
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
                return r.json() if r.status_code == 200 else {}

        cur_url = (f"{marine_base}?latitude={lat}&longitude={lon}"
                   "&current=wave_height,wave_period,wave_direction,swell_wave_height,"
                   "swell_wave_period,swell_wave_direction,ocean_current_velocity,"
                   "ocean_current_direction,sea_surface_temperature&timezone=auto")
        daily_url = (f"{forecast_base}?latitude={lat}&longitude={lon}"
                     "&daily=temperature_2m_max,temperature_2m_min,wind_speed_10m_max,"
                     "visibility_mean,precipitation_probability_max,weather_code"
                     "&forecast_days=7&timezone=auto")
        marine_daily_url = (f"{marine_base}?latitude={lat}&longitude={lon}"
                            "&daily=wave_height_max,wave_period_max,swell_wave_height_max,"
                            "swell_wave_direction_dominant&forecast_days=7&timezone=auto")
        pts = [(40.0, -40.0), (35.0, -65.0), (0.0, -150.0), (-30.0, -20.0), (-20.0, 75.0), (40.0, 160.0)]
        vec_urls = [f"{marine_base}?latitude={p[0]}&longitude={p[1]}&current=ocean_current_velocity,ocean_current_direction" for p in pts]

        tasks = [_get(cur_url), _get(daily_url), _get(marine_daily_url)] + [_get(u) for u in vec_urls]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        cur = {}
        try:
            r0 = results[0]
            if isinstance(r0, Exception) or not r0:
                raise ValueError("marine current unavailable")
            cur = r0.get("current", {}) or {}
        except Exception as e:
            _failed.append(f"marine_current:{e}")

        fdays = {}
        try:
            r1 = results[1]
            if isinstance(r1, Exception) or not r1:
                raise ValueError("atmos daily unavailable")
            fdays = r1.get("daily", {}) or {}
        except Exception as e:
            _failed.append(f"atmos_daily:{e}")

        mdays = {}
        try:
            r2 = results[2]
            if isinstance(r2, Exception) or not r2:
                raise ValueError("marine daily unavailable")
            mdays = r2.get("daily", {}) or {}
        except Exception as e:
            _failed.append(f"marine_daily:{e}")

        def num(v, d=0.0):
            try:
                return float(v) if v is not None else d
            except Exception:
                return d

        def arr(d, k, i, default=0.0):
            a = d.get(k) or []
            return num(a[i], default) if i < len(a) else default

        def compass(deg):
            dirs = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"]
            return dirs[int((num(deg) % 360) / 22.5 + 0.5) % 16]

        sst_c = num(cur.get("sea_surface_temperature"), None) if cur.get("sea_surface_temperature") is not None else None
        wave_m = num(cur.get("wave_height"), None) if cur.get("wave_height") is not None else None
        swell_m = num(cur.get("swell_wave_height"), None) if cur.get("swell_wave_height") is not None else None
        cur_ms = num(cur.get("ocean_current_velocity"), None) if cur.get("ocean_current_velocity") is not None else None
        cur_dir = num(cur.get("ocean_current_direction"), 0.0)
        swell_dir = num(cur.get("swell_wave_direction"), 0.0)

        vectors = []
        for i, p in enumerate(pts):
            try:
                rv = results[3 + i]
                if isinstance(rv, Exception) or not rv:
                    raise ValueError("vector point failed")
                vc = rv.get("current", {}) or {}
                spd = vc.get("ocean_current_velocity")
                drc = vc.get("ocean_current_direction")
                if spd is None or drc is None:
                    raise ValueError("no vector data")
                vectors.append({"lat": p[0], "lon": p[1], "speed_kt": round(num(spd) * 1.944, 2), "direction_deg": round(num(drc), 1)})
            except Exception as e:
                _failed.append(f"vector_{i}:{e}")

        daily_forecast = []
        times = fdays.get("time") or mdays.get("time") or []
        for i in range(min(7, len(times))):
            try:
                dt = datetime.fromisoformat(str(times[i]))
                label = dt.strftime("%A, %b %d").replace(" 0", " ")
            except Exception:
                label = str(times[i])
            wh = arr(mdays, "wave_height_max", i, None) if (mdays.get("wave_height_max") or [None])[min(i, max(0, len(mdays.get("wave_height_max") or [1]) - 1))] is not None else None
            wp = arr(mdays, "wave_period_max", i, None) if (mdays.get("wave_period_max") or [None])[min(i, max(0, len(mdays.get("wave_period_max") or [1]) - 1))] is not None else None
            sh = arr(mdays, "swell_wave_height_max", i, None) if (mdays.get("swell_wave_height_max") or [None])[min(i, max(0, len(mdays.get("swell_wave_height_max") or [1]) - 1))] is not None else None
            sd = arr(mdays, "swell_wave_direction_dominant", i, 0.0)
            hi = arr(fdays, "temperature_2m_max", i, 0.0)
            lo = arr(fdays, "temperature_2m_min", i, 0.0)
            wind_kmh = arr(fdays, "wind_speed_10m_max", i, 0.0)
            vis_km = arr(fdays, "visibility_mean", i, 0.0)
            pop = arr(fdays, "precipitation_probability_max", i, 0.0)
            wcode = int(arr(fdays, "weather_code", i, 0.0))
            cond = "stormy" if wcode >= 95 else "rainy" if wcode >= 51 else "snowy" if wcode >= 71 and wcode < 80 else "foggy" if wcode in (45, 48) else "cloudy" if wcode >= 2 else "clear"
            wh_ft = round(num(wh) * 3.28084, 1) if wh is not None else None
            sh_ft = round(num(sh) * 3.28084, 1) if sh is not None else None
            wind_mph = round(wind_kmh * 0.621371, 1)
            vis_mi = round(vis_km * 0.621371, 1)
            desc = (f"Expect {cond} marine conditions with waves near {wh_ft if wh_ft is not None else 'unknown'} feet, "
                    f"swell from the {compass(sd)} at {sh_ft if sh_ft is not None else 'unknown'} feet, "
                    f"winds up to {wind_mph} mph and visibility around {vis_mi} miles, highs near {round(hi)}F.")
            daily_forecast.append({
                "date": label, "wave_height_ft": wh_ft,
                "wave_period_s": round(num(wp), 1) if wp is not None else None,
                "swell_height_ft": sh_ft, "swell_direction_deg": round(sd, 1),
                "swell_direction_label": compass(sd), "wind_speed_mph": wind_mph,
                "visibility_mi": vis_mi, "temp_f": round(hi, 1), "temp_low_f": round(lo, 1),
                "precip_chance": round(pop, 1), "description": desc})

        tides = []
        try:
            async with httpx.AsyncClient(timeout=15.0) as c:
                tr = await c.get(f"{marine_base}?latitude={lat}&longitude={lon}&hourly=sea_level_height_msl&forecast_days=7&timezone=auto")
                tj = tr.json() if tr.status_code == 200 else {}
            hh = (tj.get("hourly") or {})
            ht = hh.get("time") or []
            hv = hh.get("sea_level_height_msl") or []
            series = [(ht[i], num(hv[i], None)) for i in range(len(ht)) if i < len(hv) and hv[i] is not None]
            for i in range(1, len(series) - 1):
                a, b, cc = series[i - 1][1], series[i][1], series[i + 1][1]
                if (b > a and b >= cc) or (b < a and b <= cc):
                    try:
                        dt = datetime.fromisoformat(str(series[i][0]))
                    except Exception:
                        continue
                    tides.append({"date": dt.strftime("%A, %b %d").replace(" 0", " "),
                                  "time": dt.strftime("%I:%M %p"),
                                  "type": "High" if b > a else "Low",
                                  "height_ft": round(b * 3.28084, 2)})
            tides = tides[:56]
        except Exception as e:
            _failed.append(f"tide:{e}")

        if len(_failed) >= 3 + len(pts):
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All ocean sources failed: {_failed}")

        summary = (f"Sea surface temperature is {round(sst_c * 9 / 5 + 32, 1) if sst_c is not None else 'unavailable'}F "
                   f"with waves at {round(wave_m * 3.28084, 1) if wave_m is not None else 'unavailable'} feet and "
                   f"swell arriving from the {compass(swell_dir)}; surface currents run "
                   f"{round(cur_ms * 1.944, 2) if cur_ms is not None else 'unavailable'} knots toward {compass(cur_dir)}.")

        # Returns: {lat: float, lon: float, sea_surface_temp: float, sea_surface_temp_f: float, wave_height: float, wave_height_ft: float, wave_period: float, wave_direction_deg: float, swell_height: float, swell_height_ft: float, swell_period: float, swell_direction: float, swell_direction_label: str, current_speed: float, current_speed_kt: float, current_direction: float, current_direction_label: str, current_vectors: [{lat: float, lon: float, speed_kt: float, direction_deg: float}], daily_forecast: [{date: str_day_mon_date, wave_height_ft: float, wave_period_s: float, swell_height_ft: float, swell_direction_deg: float, swell_direction_label: str, wind_speed_mph: float, visibility_mi: float, temp_f: float, temp_low_f: float, precip_chance: float_0_to_100, description: str}], tides: [{date: str_day_mon_date, time: str_HH_MM_AM, type: str, height_ft: float}], owm_api_key: str, description: str, status: str}
        return {"lat": lat, "lon": lon,
                "sea_surface_temp": round(sst_c, 2) if sst_c is not None else None,
                "sea_surface_temp_f": round(sst_c * 9 / 5 + 32, 1) if sst_c is not None else None,
                "wave_height": round(wave_m, 2) if wave_m is not None else None,
                "wave_height_ft": round(wave_m * 3.28084, 1) if wave_m is not None else None,
                "wave_period": round(num(cur.get("wave_period")), 1),
                "wave_direction_deg": round(num(cur.get("wave_direction")), 1),
                "swell_height": round(swell_m, 2) if swell_m is not None else None,
                "swell_height_ft": round(swell_m * 3.28084, 1) if swell_m is not None else None,
                "swell_period": round(num(cur.get("swell_wave_period")), 1),
                "swell_direction": round(swell_dir, 1), "swell_direction_label": compass(swell_dir),
                "current_speed": round(cur_ms, 3) if cur_ms is not None else None,
                "current_speed_kt": round(cur_ms * 1.944, 2) if cur_ms is not None else None,
                "current_direction": round(cur_dir, 1), "current_direction_label": compass(cur_dir),
                "current_vectors": vectors, "daily_forecast": daily_forecast, "tides": tides,
                "owm_api_key": owm_key, "description": summary,
                "status": "ok" if not _failed else "partial"}
    except HTTPException:
        raise
    except Exception:
        return {"lat": lat, "lon": lon, "sea_surface_temp": None, "sea_surface_temp_f": None,
                "wave_height": None, "wave_height_ft": None, "wave_period": 0.0, "wave_direction_deg": 0.0,
                "swell_height": None, "swell_height_ft": None, "swell_period": 0.0, "swell_direction": 0.0,
                "swell_direction_label": "N", "current_speed": None, "current_speed_kt": None,
                "current_direction": 0.0, "current_direction_label": "N", "current_vectors": [],
                "daily_forecast": [], "tides": [], "owm_api_key": os.getenv("OPEN_WEATHER_MAP_KEY", ""),
                "description": "Ocean telemetry temporarily unavailable.", "status": "error"}


@router.get("/ocean/climate")
async def ocean_climate():
    try:
        import os, asyncio, httpx
        _failed = []
        nino_url = "https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso_update/sstweek.gif"
        oni_url = "https://services.swpc.noaa.gov/text/weekly.txt"
        marine_base = "https://marine-api.open-meteo.com/v1/marine"
        regions = [("Nino 3.4", 0.0, -135.0), ("North Pacific PDO", 40.0, -160.0), ("North Atlantic AMO", 45.0, -35.0)]

        async def _sst(la, lo):
            url = (f"{marine_base}?latitude={la}&longitude={lo}"
                   "&current=sea_surface_temperature&daily=sea_surface_temperature_max"
                   "&forecast_days=1&timezone=auto")
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get(url)
                return r.json() if r.status_code == 200 else {}

        async def _oni():
            async with httpx.AsyncClient(timeout=15.0) as c:
                r = await c.get("https://www.cpc.ncep.noaa.gov/data/indices/oni.ascii.txt")
                return r.text if r.status_code == 200 else ""

        res = await asyncio.gather(_oni(), *[_sst(r[1], r[2]) for r in regions], return_exceptions=True)

        oni_val = None
        oni_season = ""
        try:
            txt = res[0]
            if isinstance(txt, Exception) or not txt:
                raise ValueError("ONI index unavailable")
            lines = [l.split() for l in txt.strip().splitlines() if l.strip()]
            rows = [l for l in lines if len(l) >= 4 and l[0].isalpha()]
            last = rows[-1]
            oni_season = str(last[0]) + " " + str(last[1])
            oni_val = float(last[3])
        except Exception as e:
            _failed.append(f"oni:{e}")

        ssts = {}
        for i, r in enumerate(regions):
            try:
                rr = res[1 + i]
                if isinstance(rr, Exception) or not rr:
                    raise ValueError("sst fetch failed")
                v = (rr.get("current") or {}).get("sea_surface_temperature")
                if v is None:
                    raise ValueError("no sst value")
                ssts[r[0]] = round(float(v), 2)
            except Exception as e:
                _failed.append(f"sst_{i}:{e}")
                ssts[r[0]] = None

        if oni_val is not None:
            if oni_val >= 0.5:
                enso_state, enso_label = "El Nino", "Warm phase active"
            elif oni_val <= -0.5:
                enso_state, enso_label = "La Nina", "Cool phase active"
            else:
                enso_state, enso_label = "Neutral", "Neither warm nor cool phase"
        else:
            nino_sst = ssts.get("Nino 3.4")
            if nino_sst is None:
                enso_state, enso_label = "Unknown", "Index unavailable"
            elif nino_sst >= 27.5:
                enso_state, enso_label = "El Nino Watch", "Equatorial Pacific warmer than typical"
            elif nino_sst <= 25.5:
                enso_state, enso_label = "La Nina Watch", "Equatorial Pacific cooler than typical"
            else:
                enso_state, enso_label = "Neutral", "Equatorial Pacific near typical values"

        enso_impact = {
            "El Nino": "Warmer equatorial Pacific water shifts the jet stream south, bringing wetter winters to the southern United States and Peru, drier conditions across Australia and Indonesia, weaker Atlantic hurricane shear, and a temporary boost to global average temperatures.",
            "La Nina": "Cooler equatorial Pacific water pushes the jet stream north, favoring drought in the southern United States, heavier monsoon rain in Australia and Southeast Asia, a more active Atlantic hurricane season, and a slight cooling influence on global temperatures.",
            "Neutral": "With no strong Pacific forcing, seasonal weather is driven more by regional patterns such as the North Atlantic and Arctic oscillations, so forecasts carry lower long-range confidence.",
        }.get(enso_state, "Pacific index data is temporarily unavailable, so ENSO-driven seasonal impacts cannot be assessed right now.")

        pdo_v = ssts.get("North Pacific PDO")
        pdo_state = "Warm phase" if (pdo_v is not None and pdo_v >= 12.0) else "Cool phase" if pdo_v is not None else "Unavailable"
        amo_v = ssts.get("North Atlantic AMO")
        amo_state = "Warm phase" if (amo_v is not None and amo_v >= 20.0) else "Cool phase" if amo_v is not None else "Unavailable"

        if len(_failed) >= 1 + len(regions):
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All climate sources failed: {_failed}")

        # Returns: {enso_state: str, enso_label: str, oni_value: float, oni_season: str, enso_impact: str, pdo_state: str, pdo_index: float, amo_state: str, amo_index: float, region_sst: [{region: str, sst_c: float, sst_f: float}], global_impact: str, status: str}
        region_sst = [{"region": k, "sst_c": v, "sst_f": round(v * 9 / 5 + 32, 1) if v is not None else None} for k, v in ssts.items()]
        global_impact = (f"{enso_state} conditions in the tropical Pacific combine with a {pdo_state.lower()} in the North Pacific "
                         f"and a {amo_state.lower()} in the North Atlantic, shaping storm tracks, rainfall distribution, "
                         f"and hurricane activity across the coming season.")
        return {"enso_state": enso_state, "enso_label": enso_label, "oni_value": oni_val,
                "oni_season": oni_season, "enso_impact": enso_impact, "pdo_state": pdo_state,
                "pdo_index": pdo_v, "amo_state": amo_state, "amo_index": amo_v,
                "region_sst": region_sst, "global_impact": global_impact,
                "status": "ok" if not _failed else "partial"}
    except HTTPException:
        raise
    except Exception:
        return {"enso_state": "Unknown", "enso_label": "Unavailable", "oni_value": None, "oni_season": "",
                "enso_impact": "Climate index services are temporarily unavailable.", "pdo_state": "Unavailable",
                "pdo_index": None, "amo_state": "Unavailable", "amo_index": None, "region_sst": [],
                "global_impact": "", "status": "error"}


@router.post("/ocean/ai/briefing")
async def ocean_ai_briefing(lat: float = 40.0, lon: float = -40.0):
    try:
        import os
        from pathlib import Path
        data = await ocean_current(lat, lon)
        climate = await ocean_climate()
        data_block = (
            f"OCEAN TELEMETRY lat={lat} lon={lon}\n"
            f"SST_F={data.get('sea_surface_temp_f')} wave_ft={data.get('wave_height_ft')} "
            f"wave_period_s={data.get('wave_period')} swell_ft={data.get('swell_height_ft')} "
            f"swell_dir={data.get('swell_direction_label')} current_kt={data.get('current_speed_kt')} "
            f"current_dir={data.get('current_direction_label')}\n"
            f"BASIN CURRENTS: {data.get('current_vectors')}\n"
            f"7-DAY FORECAST: {data.get('daily_forecast')}\n"
            f"TIDE EXTREMES (first 12): {(data.get('tides') or [])[:12]}\n"
            f"CLIMATE: ENSO={climate.get('enso_state')} ONI={climate.get('oni_value')} "
            f"PDO={climate.get('pdo_state')} AMO={climate.get('amo_state')}\n"
        )
        ppath = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "marin_kai.md"
        psys = ppath.read_text(encoding="utf-8") if ppath.exists() else "You are Marin Kai, an oceanographer and marine intelligence specialist."
        prompt = (data_block + "\nWrite a complete plain English ocean briefing for sailors, coastal communities, and researchers. "
                  "Cover: current sea state and what it means for small craft, swell and current behavior, the 7-day trend, "
                  "tide timing highlights, and how ENSO/PDO/AMO are influencing regional and global weather. "
                  "Use short labeled sections and full sentences. No markdown symbols.")
        res = await _safe_call_llm(model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
                                   prompt=prompt, system_instruction=psys, persona_name="Marin Kai")
        text = (res or {}).get("text", "").strip()
        # Returns: {briefing: str, persona: str, generated_at: str, status: str}
        from datetime import datetime
        return {"briefing": text or "Briefing could not be generated from current telemetry.",
                "persona": "Marin Kai", "generated_at": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
                "status": "ok" if text else "empty"}
    except Exception:
        return {"briefing": "Ocean briefing service temporarily unavailable.", "persona": "Marin Kai",
                "generated_at": "", "status": "error"}