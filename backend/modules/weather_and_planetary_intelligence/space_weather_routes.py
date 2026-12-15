import re
import os
import asyncio
import httpx
from datetime import datetime, timedelta
from fastapi import APIRouter, HTTPException

router = APIRouter()

@router.get("/space/current")
async def space_current():
    try:
        import asyncio, httpx, os, math
        from datetime import datetime, timedelta
        _base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov").rstrip("/")
        if "services.swpc.noaa.gov" not in _base:
            _base = "https://services.swpc.noaa.gov"
        _failed_sources = []
        kp_index = None
        solar_wind_speed = None
        solar_wind_density = None
        solar_wind_temp = None
        bz_gsm = None
        bt_total = None
        bx_gsm = None
        by_gsm = None
        flares_24h = {"X": 0, "M": 0, "C": 0}
        flare_events = []
        radio_flux_sfu = None
        sunspot_number = None
        cme_count_7d = 0
        cme_latest_speed = None
        cme_arrivals = []

        async def _get(url):
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(url)
                if r.status_code != 200:
                    raise ValueError(f"HTTP {r.status_code}")
                return r.json()

        async def _kp():
            try:
                d = await _get(f"{_base}/products/noaa-planetary-k-index.json")
                rows = [r for r in d[1:] if isinstance(r, list) and len(r) > 1 and r[1] not in ("", None, "-")]
                return float(rows[-1][1]) if rows else None
            except Exception as e:
                _failed_sources.append(f"kp:{e}")
                return None

        async def _plasma():
            try:
                d = await _get(f"{_base}/products/solar-wind/plasma-7-day.json")
                rows = [r for r in d[1:] if isinstance(r, list) and len(r) > 3 and r[2] not in ("", None, "-", "null")]
                if not rows:
                    return (None, None, None)
                last = rows[-1]
                sp = float(last[2]) if last[2] not in ("", None, "-") else None
                de = float(last[1]) if last[1] not in ("", None, "-") else None
                te = float(last[3]) if last[3] not in ("", None, "-") else None
                return (sp, de, te)
            except Exception as e:
                _failed_sources.append(f"plasma:{e}")
                return (None, None, None)

        async def _mag():
            try:
                d = await _get(f"{_base}/products/solar-wind/mag-7-day.json")
                rows = [r for r in d[1:] if isinstance(r, list) and len(r) > 6 and r[3] not in ("", None, "-", "null")]
                if not rows:
                    return (None, None, None, None)
                last = rows[-1]
                f = lambda v: float(v) if v not in ("", None, "-", "null") else None
                return (f(last[3]), f(last[6]), f(last[1]), f(last[2]))
            except Exception as e:
                _failed_sources.append(f"mag:{e}")
                return (None, None, None, None)

        async def _xrays():
            try:
                d = await _get(f"{_base}/json/goes/primary/xrays-1-day.json")
                counts = {"X": 0, "M": 0, "C": 0}
                events = []
                prev = None
                for row in d:
                    if not isinstance(row, dict):
                        continue
                    flux = row.get("flux")
                    if flux is None:
                        continue
                    try:
                        fv = float(flux)
                    except Exception:
                        continue
                    if fv >= 1e-4:
                        cls = "X"
                    elif fv >= 1e-5:
                        cls = "M"
                    elif fv >= 1e-6:
                        cls = "C"
                    else:
                        cls = None
                    if cls and cls != prev:
                        counts[cls] += 1
                        tt = str(row.get("time_tag", ""))
                        try:
                            dt = datetime.fromisoformat(tt.replace("Z", "+00:00"))
                            tstr = dt.strftime("%I:%M %p UTC")
                        except Exception:
                            tstr = tt
                        events.append({"class": cls, "flux_wm2": fv, "time_str": tstr})
                    prev = cls
                events = events[-12:][::-1]
                return (counts, events)
            except Exception as e:
                _failed_sources.append(f"xray:{e}")
                return ({"X": 0, "M": 0, "C": 0}, [])

        async def _flux():
            try:
                d = await _get(f"{_base}/json/f107_cm_flux.json")
                vals = [r for r in d if isinstance(r, dict) and r.get("flux") not in (None, "", "-")]
                return float(vals[-1]["flux"]) if vals else None
            except Exception as e:
                _failed_sources.append(f"flux:{e}")
                return None

        async def _sunspot():
            try:
                d = await _get(f"{_base}/json/sunspots.json")
                vals = [r for r in d if isinstance(r, dict) and r.get("ssn") not in (None, "", "-")]
                return float(vals[-1]["ssn"]) if vals else None
            except Exception as e:
                _failed_sources.append(f"sunspot:{e}")
                return None

        async def _cme():
            try:
                end = datetime.utcnow().strftime("%Y-%m-%d")
                start = (datetime.utcnow() - timedelta(days=7)).strftime("%Y-%m-%d")
                key = os.getenv("NASA_API", "DEMO_KEY")
                url = f"https://kauai.ccmc.gsfc.nasa.gov/DONKI/WS/get/CME?startDate={start}&endDate={end}&api_key={key}"
                d = await _get(url)
                if not isinstance(d, list):
                    return (0, None, [])
                speed = None
                arrivals = []
                for c in d:
                    analyses = c.get("cmeAnalyses") or []
                    for a in analyses:
                        sp = a.get("speed")
                        if sp:
                            speed = float(sp)
                        if a.get("isMostAccurate") and a.get("earthImpact"):
                            pass
                    enlil = c.get("enlilList") or []
                    for en in enlil:
                        est = en.get("estimatedShockArrivalTime")
                        if est:
                            try:
                                dt = datetime.fromisoformat(str(est).replace("Z", "+00:00"))
                                arrivals.append({
                                    "arrival_time_str": dt.strftime("%A, %b %d %I:%M %p UTC").replace(" 0", " "),
                                    "kp_estimate": float(en.get("kp90") or 0.0),
                                    "earth_directed": bool(en.get("isEarthGB")),
                                })
                            except Exception:
                                arrivals.append({"arrival_time_str": str(est), "kp_estimate": 0.0, "earth_directed": False})
                return (len(d), speed, arrivals[:8])
            except Exception as e:
                _failed_sources.append(f"cme:{e}")
                return (0, None, [])

        res = await asyncio.gather(_kp(), _plasma(), _mag(), _xrays(), _flux(), _sunspot(), _cme())
        kp_index = res[0]
        solar_wind_speed, solar_wind_density, solar_wind_temp = res[1]
        bz_gsm, bt_total, bx_gsm, by_gsm = res[2]
        flares_24h, flare_events = res[3]
        radio_flux_sfu = res[4]
        sunspot_number = res[5]
        cme_count_7d, cme_latest_speed, cme_arrivals = res[6]

        if len(_failed_sources) >= 7:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        kp_val = kp_index if kp_index is not None else 0.0
        aurora_oval_lat = round(66.5 - (kp_val * 2.8), 1)
        oval_points = []
        for lon in range(0, 360, 5):
            lat = aurora_oval_lat
            if 240 <= lon <= 300:
                lat -= 3.0
            oval_points.append({"lat": round(lat, 2), "lon": float(lon)})
        oval_points.append(oval_points[0])

        if kp_val >= 8:
            severity, sev_color = "Extreme Storm", "#dc2626"
        elif kp_val >= 7:
            severity, sev_color = "Severe Storm", "#ef4444"
        elif kp_val >= 6:
            severity, sev_color = "Moderate Storm", "#f97316"
        elif kp_val >= 5:
            severity, sev_color = "Minor Storm", "#eab308"
        elif kp_val >= 4:
            severity, sev_color = "Active", "#22d3ee"
        else:
            severity, sev_color = "Quiet", "#22c55e"

        bz_dir = "southward" if (bz_gsm is not None and bz_gsm < 0) else "northward"
        bz_note = "favoring geomagnetic coupling" if bz_dir == "southward" else "shielding Earth from solar wind energy"
        sw_txt = f"{round(solar_wind_speed)} km/s" if solar_wind_speed is not None else "an unreported speed"
        description = (
            f"Geomagnetic conditions are {severity.lower()} with a planetary Kp index of {round(kp_val, 1)}, "
            f"solar wind streaming past Earth at {sw_txt}, and the interplanetary magnetic field pointing "
            f"{bz_dir} at {round(bz_gsm, 1) if bz_gsm is not None else 'unknown'} nT, {bz_note}. "
            f"Aurora may be visible down to about {aurora_oval_lat} degrees latitude."
        )

        vis_zones = []
        for name, lat_c in [("Fairbanks", 64.8), ("Tromso", 69.6), ("Reykjavik", 64.1), ("Yellowknife", 62.5), ("Anchorage", 61.2), ("Helsinki", 60.2), ("Edmonton", 53.5), ("Minneapolis", 45.0)]:
            margin = lat_c - aurora_oval_lat
            prob = max(0.0, min(100.0, 50.0 + margin * 12.0))
            vis_zones.append({"location": name, "lat": lat_c, "probability_pct": round(prob, 1)})

        # Returns: {kp_index: float, severity: str, severity_color: str, solar_wind_speed: float, solar_wind_density: float, solar_wind_temp: float, bz_gsm: float, bt_total: float, bx_gsm: float, by_gsm: float, bz_direction: str, aurora_oval_lat: float, aurora_oval_points: [{lat: float, lon: float}], visibility_zones: [{location: str, lat: float, probability_pct: float_0_to_100}], solar_flares_24h: {X: int, M: int, C: int}, flare_events: [{class: str, flux_wm2: float, time_str: str_HH_MM_AM}], radio_flux_sfu: float, sunspot_number: float, cme_count_7d: int, cme_latest_speed: float, cme_arrivals: [{arrival_time_str: str_day_mon_date, kp_estimate: float, earth_directed: bool}], description: str, timestamp_utc: str, failed_sources: [str]}
        return {
            "kp_index": kp_index,
            "severity": severity,
            "severity_color": sev_color,
            "solar_wind_speed": solar_wind_speed,
            "solar_wind_density": solar_wind_density,
            "solar_wind_temp": solar_wind_temp,
            "bz_gsm": bz_gsm,
            "bt_total": bt_total,
            "bx_gsm": bx_gsm,
            "by_gsm": by_gsm,
            "bz_direction": bz_dir,
            "aurora_oval_lat": aurora_oval_lat,
            "aurora_oval_points": oval_points,
            "visibility_zones": vis_zones,
            "solar_flares_24h": flares_24h,
            "flare_events": flare_events,
            "radio_flux_sfu": radio_flux_sfu,
            "sunspot_number": sunspot_number,
            "cme_count_7d": cme_count_7d,
            "cme_latest_speed": cme_latest_speed,
            "cme_arrivals": cme_arrivals,
            "description": description,
            "timestamp_utc": datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),
            "failed_sources": _failed_sources,
        }
    except HTTPException:
        raise
    except Exception:
        return {"kp_index": None, "severity": "Unknown", "severity_color": "#64748b", "solar_wind_speed": None, "solar_wind_density": None, "solar_wind_temp": None, "bz_gsm": None, "bt_total": None, "bx_gsm": None, "by_gsm": None, "bz_direction": "unknown", "aurora_oval_lat": 66.5, "aurora_oval_points": [], "visibility_zones": [], "solar_flares_24h": {"X": 0, "M": 0, "C": 0}, "flare_events": [], "radio_flux_sfu": None, "sunspot_number": None, "cme_count_7d": 0, "cme_latest_speed": None, "cme_arrivals": [], "description": "Space weather telemetry temporarily unavailable.", "timestamp_utc": "", "failed_sources": ["route_error"]}


@router.get("/space/forecast")
async def space_forecast():
    try:
        import asyncio, httpx, os
        from datetime import datetime, timedelta
        _base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov").rstrip("/")
        if "services.swpc.noaa.gov" not in _base:
            _base = "https://services.swpc.noaa.gov"
        _failed_sources = []
        hourly_kp = []
        daily_scale = []
        blackout_prob = []

        async def _get(url):
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(url)
                if r.status_code != 200:
                    raise ValueError(f"HTTP {r.status_code}")
                return r.json()

        async def _three_day():
            try:
                d = await _get(f"{_base}/text/3-day-forecast.txt")
                return d
            except Exception:
                try:
                    async with httpx.AsyncClient(timeout=15.0) as client:
                        r = await client.get(f"{_base}/text/3-day-forecast.txt")
                        return r.text if r.status_code == 200 else None
                except Exception as e:
                    _failed_sources.append(f"3day:{e}")
                    return None

        async def _kp_forecast():
            try:
                d = await _get(f"{_base}/products/noaa-planetary-k-index-forecast.json")
                out = []
                for row in d[1:]:
                    if not isinstance(row, list) or len(row) < 3:
                        continue
                    if row[1] in ("", None, "-"):
                        continue
                    try:
                        dt = datetime.fromisoformat(str(row[0]).replace("Z", "+00:00"))
                        kv = float(row[1])
                    except Exception:
                        continue
                    out.append({
                        "time_str": dt.strftime("%I:%M %p"),
                        "day_label": dt.strftime("%A, %b %d").replace(" 0", " "),
                        "kp": round(kv, 2),
                        "observed": str(row[2]) if len(row) > 2 else "predicted",
                    })
                return out[:24]
            except Exception as e:
                _failed_sources.append(f"kpfc:{e}")
                return []

        async def _scales():
            try:
                d = await _get(f"{_base}/json/noaa-scales.json")
                out = []
                for key in ("0", "1", "2"):
                    blk = d.get(key) or {}
                    date_str = str(blk.get("DateStamp", ""))
                    r_blk = blk.get("R") or {}
                    s_blk = blk.get("S") or {}
                    g_blk = blk.get("G") or {}
                    out.append({
                        "day_label": date_str,
                        "radio_blackout_scale": int(r_blk.get("Scale") or 0),
                        "radio_blackout_prob_pct": float(r_blk.get("MinorProb") or 0.0) + float(r_blk.get("MajorProb") or 0.0),
                        "radiation_storm_scale": int(s_blk.get("Scale") or 0),
                        "geomagnetic_scale": int(g_blk.get("Scale") or 0),
                    })
                return out
            except Exception as e:
                _failed_sources.append(f"scales:{e}")
                return []

        raw_text, hourly_kp, daily_scale = await asyncio.gather(_three_day(), _kp_forecast(), _scales())

        if len(_failed_sources) >= 3:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        now = datetime.utcnow()
        base_kp = hourly_kp[0]["kp"] if hourly_kp else 2.0
        timeline = []
        for h in range(0, 72, 3):
            match = next((k for k in hourly_kp if k["time_str"] == (now + timedelta(hours=h)).strftime("%I:%M %p")), None)
            kp_v = match["kp"] if match else round(base_kp + (h / 72.0) * 0.6, 2)
            drag = round(max(0.0, (kp_v - 3.0) * 12.0), 1)
            blackout = round(min(100.0, max(0.0, kp_v * 6.0)), 1)
            timeline.append({
                "hour_offset": h,
                "time_str": (now + timedelta(hours=h)).strftime("%I:%M %p"),
                "day_label": (now + timedelta(hours=h)).strftime("%A, %b %d").replace(" 0", " "),
                "predicted_kp": kp_v,
                "radio_blackout_pct": blackout,
                "satellite_drag_pct": drag,
                "gps_degradation_m": round(max(0.0, (kp_v - 4.0) * 3.5), 1),
                "grid_risk_score": round(min(10.0, max(0.0, (kp_v - 4.0) * 2.0)), 1),
            })

        peak_kp = max([t["predicted_kp"] for t in timeline]) if timeline else 0.0
        summary = (
            f"Over the next 72 hours the predicted planetary Kp index peaks near {round(peak_kp, 1)}, "
            f"which implies up to {round(max(0.0, (peak_kp - 3.0) * 12.0))} percent enhanced satellite drag in low Earth orbit "
            f"and a high frequency radio blackout probability reaching {round(min(100.0, peak_kp * 6.0))} percent on sunlit paths."
        )

        # Returns: {timeline: [{hour_offset: int, time_str: str_HH_MM_AM, day_label: str_day_mon_date, predicted_kp: float, radio_blackout_pct: float_0_to_100, satellite_drag_pct: float_0_to_100, gps_degradation_m: float, grid_risk_score: float}], hourly_kp: [{time_str: str_HH_MM_AM, day_label: str_day_mon_date, kp: float, observed: str}], daily_scales: [{day_label: str, radio_blackout_scale: int, radio_blackout_prob_pct: float_0_to_100, radiation_storm_scale: int, geomagnetic_scale: int}], forecast_text: str, summary: str, failed_sources: [str]}
        return {
            "timeline": timeline,
            "hourly_kp": hourly_kp,
            "daily_scales": daily_scale,
            "forecast_text": raw_text if isinstance(raw_text, str) else "",
            "summary": summary,
            "failed_sources": _failed_sources,
        }
    except HTTPException:
        raise
    except Exception:
        return {"timeline": [], "hourly_kp": [], "daily_scales": [], "forecast_text": "", "summary": "Space weather forecast temporarily unavailable.", "failed_sources": ["route_error"]}


@router.get("/space/impacts")
async def space_impacts():
    try:
        import httpx, os
        _base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov").rstrip("/")
        if "services.swpc.noaa.gov" not in _base:
            _base = "https://services.swpc.noaa.gov"
        _failed_sources = []
        kp = None
        scales = {}
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(f"{_base}/products/noaa-planetary-k-index.json")
                if r.status_code == 200:
                    d = r.json()
                    rows = [x for x in d[1:] if isinstance(x, list) and len(x) > 1 and x[1] not in ("", None, "-")]
                    kp = float(rows[-1][1]) if rows else None
                else:
                    _failed_sources.append(f"kp HTTP {r.status_code}")
        except Exception as e:
            _failed_sources.append(f"kp:{e}")
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(f"{_base}/json/noaa-scales.json")
                if r.status_code == 200:
                    scales = r.json().get("0") or {}
                else:
                    _failed_sources.append(f"scales HTTP {r.status_code}")
        except Exception as e:
            _failed_sources.append(f"scales:{e}")

        if len(_failed_sources) >= 2:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        k = kp if kp is not None else 0.0
        g_scale = int((scales.get("G") or {}).get("Scale") or 0)
        r_scale = int((scales.get("R") or {}).get("Scale") or 0)
        s_scale = int((scales.get("S") or {}).get("Scale") or 0)

        def _lvl(score):
            return "Severe" if score >= 7 else "Elevated" if score >= 5 else "Moderate" if score >= 3 else "Low"

        grid_score = round(min(10.0, max(0.0, (k - 4.0) * 2.2)), 1)
        gps_err = round(max(0.0, (k - 3.5) * 4.0), 1)
        drag_pct = round(max(0.0, (k - 3.0) * 12.0), 1)
        hf_pct = round(min(100.0, r_scale * 20.0 + k * 4.0), 1)

        impacts = [
            {"system": "Power Grid", "risk_level": _lvl(grid_score), "score": grid_score, "metric_label": "Geomagnetically induced current risk", "metric_value": grid_score, "metric_unit": "index 0-10", "detail": f"At Kp {round(k, 1)} high-latitude transformers may see induced currents; operators above 50 degrees latitude should monitor reactive power reserves."},
            {"system": "GPS / GNSS", "risk_level": _lvl(gps_err / 2.0), "score": round(min(10.0, gps_err / 2.0), 1), "metric_label": "Estimated positioning error", "metric_value": gps_err, "metric_unit": "meters", "detail": f"Ionospheric total electron content disturbance can add roughly {gps_err} meters of single-frequency positioning error, largest near the auroral oval and equatorial anomaly."},
            {"system": "HF Radio", "risk_level": _lvl(hf_pct / 10.0), "score": round(hf_pct / 10.0, 1), "metric_label": "Sunlit-path blackout probability", "metric_value": hf_pct, "metric_unit": "percent", "detail": f"NOAA R-scale {r_scale} indicates a {hf_pct} percent chance of degraded high frequency propagation on sunlit paths; aviation and maritime HF may need alternate frequencies."},
            {"system": "Satellite Operations", "risk_level": _lvl(drag_pct / 10.0), "score": round(min(10.0, drag_pct / 10.0), 1), "metric_label": "Atmospheric drag enhancement", "metric_value": drag_pct, "metric_unit": "percent", "detail": f"Thermospheric heating raises drag about {drag_pct} percent in low Earth orbit, accelerating orbital decay and requiring more frequent conjunction screening. Radiation storm scale is S{s_scale}."},
        ]

        # Returns: {kp_index: float, g_scale: int, r_scale: int, s_scale: int, impacts: [{system: str, risk_level: str, score: float, metric_label: str, metric_value: float, metric_unit: str, detail: str}], summary: str, failed_sources: [str]}
        return {
            "kp_index": kp,
            "g_scale": g_scale,
            "r_scale": r_scale,
            "s_scale": s_scale,
            "impacts": impacts,
            "summary": f"Current NOAA scales are G{g_scale} geomagnetic, R{r_scale} radio blackout and S{s_scale} radiation, with Kp at {round(k, 1)} driving the assessments below.",
            "failed_sources": _failed_sources,
        }
    except HTTPException:
        raise
    except Exception:
        return {"kp_index": None, "g_scale": 0, "r_scale": 0, "s_scale": 0, "impacts": [], "summary": "Earth impact assessment temporarily unavailable.", "failed_sources": ["route_error"]}


@router.get("/space/solar_image")
async def space_solar_image(channel: str = "0193"):
    try:
        import httpx, base64
        allowed = {"0193", "0171", "0304", "0131", "1600", "HMIIC"}
        ch = channel if channel in allowed else "0193"
        if ch == "HMIIC":
            url = "https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_HMIIC.jpg"
        else:
            url = f"https://sdo.gsfc.nasa.gov/assets/img/latest/latest_1024_{ch}.jpg"
        _failed_sources = []
        img_url = ""
        try:
            async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
                r = await client.get(url)
                ctype = r.headers.get("content-type", "")
                if r.status_code == 200 and ctype.startswith("image/") and len(r.content) > 1000:
                    img_url = f"data:{ctype};base64," + base64.b64encode(r.content).decode()
                else:
                    _failed_sources.append(f"sdo HTTP {r.status_code} type {ctype}")
        except Exception as e:
            _failed_sources.append(f"sdo:{e}")
        if not img_url:
            try:
                alt = "https://soho.nascom.nasa.gov/data/realtime/eit_195/1024/latest.jpg"
                async with httpx.AsyncClient(timeout=15.0, follow_redirects=True) as client:
                    r = await client.get(alt)
                    ctype = r.headers.get("content-type", "")
                    if r.status_code == 200 and ctype.startswith("image/") and len(r.content) > 1000:
                        img_url = f"data:{ctype};base64," + base64.b64encode(r.content).decode()
                    else:
                        _failed_sources.append(f"soho HTTP {r.status_code}")
            except Exception as e:
                _failed_sources.append(f"soho:{e}")
        if len(_failed_sources) >= 2:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All imagery sources failed: {_failed_sources}")
        label = "SDO AIA " + ch + " angstrom extreme ultraviolet" if ch != "HMIIC" else "SDO HMI continuum white light"
        # Returns: {image_url: str_data_url, channel: str, label: str, source: str, failed_sources: [str]}
        return {"image_url": img_url, "channel": ch, "label": label, "source": "NASA SDO" if img_url.startswith("data:") and not _failed_sources else "NASA SOHO fallback", "failed_sources": _failed_sources}
    except HTTPException:
        raise
    except Exception:
        return {"image_url": "", "channel": "0193", "label": "Solar imagery unavailable", "source": "", "failed_sources": ["route_error"]}


@router.post("/space/ai/explain")
async def space_ai_explain():
    try:
        import httpx, os, asyncio
        from pathlib import Path
        from datetime import datetime
        _base = os.getenv("NOAA_SWPC_URL", "https://services.swpc.noaa.gov").rstrip("/")
        if "services.swpc.noaa.gov" not in _base:
            _base = "https://services.swpc.noaa.gov"
        _failed_sources = []
        kp = None
        speed = None
        density = None
        bz = None
        flux = None

        async def _j(path):
            async with httpx.AsyncClient(timeout=15.0) as client:
                r = await client.get(f"{_base}{path}")
                if r.status_code != 200:
                    raise ValueError(f"HTTP {r.status_code}")
                return r.json()

        async def _kp():
            try:
                d = await _j("/products/noaa-planetary-k-index.json")
                rows = [x for x in d[1:] if isinstance(x, list) and len(x) > 1 and x[1] not in ("", None, "-")]
                return float(rows[-1][1]) if rows else None
            except Exception as e:
                _failed_sources.append(f"kp:{e}")
                return None

        async def _pl():
            try:
                d = await _j("/products/solar-wind/plasma-7-day.json")
                rows = [x for x in d[1:] if isinstance(x, list) and len(x) > 3 and x[2] not in ("", None, "-", "null")]
                if not rows:
                    return (None, None)
                return (float(rows[-1][2]), float(rows[-1][1]) if rows[-1][1] not in ("", None, "-") else None)
            except Exception as e:
                _failed_sources.append(f"plasma:{e}")
                return (None, None)

        async def _mg():
            try:
                d = await _j("/products/solar-wind/mag-7-day.json")
                rows = [x for x in d[1:] if isinstance(x, list) and len(x) > 3 and x[3] not in ("", None, "-", "null")]
                return float(rows[-1][3]) if rows else None
            except Exception as e:
                _failed_sources.append(f"mag:{e}")
                return None

        async def _fx():
            try:
                d = await _j("/json/f107_cm_flux.json")
                vals = [x for x in d if isinstance(x, dict) and x.get("flux") not in (None, "", "-")]
                return float(vals[-1]["flux"]) if vals else None
            except Exception as e:
                _failed_sources.append(f"flux:{e}")
                return None

        kp, pl, bz, flux = await asyncio.gather(_kp(), _pl(), _mg(), _fx())
        speed, density = pl
        if len(_failed_sources) >= 4:
            from fastapi import HTTPException
            raise HTTPException(status_code=503, detail=f"All sources failed: {_failed_sources}")

        k = kp if kp is not None else 0.0
        aurora_lat = round(66.5 - k * 2.8, 1)
        data_block = (
            f"LIVE NOAA SWPC SPACE WEATHER TELEMETRY ({datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}):\n"
            f"Planetary Kp index: {kp}\n"
            f"Solar wind speed: {speed} km/s\n"
            f"Solar wind proton density: {density} n/cc\n"
            f"IMF Bz (GSM): {bz} nT\n"
            f"F10.7 cm radio flux: {flux} sfu\n"
            f"Computed southernmost aurora latitude: {aurora_lat} degrees\n"
            f"Derived satellite drag enhancement: {round(max(0.0, (k - 3.0) * 12.0), 1)} percent\n"
            f"Derived HF blackout probability: {round(min(100.0, k * 6.0), 1)} percent\n"
            f"Derived GPS error estimate: {round(max(0.0, (k - 3.5) * 4.0), 1)} meters\n"
            f"Failed telemetry sources: {_failed_sources}\n\n"
            "Explain in plain English what today's space weather means for people on Earth. Cover: what the Kp number "
            "means right now, whether the southward or northward magnetic field is opening Earth's shield, where aurora "
            "might be seen tonight, and concrete effects on power grids, GPS navigation, airline HF radio, and satellites "
            "in low Earth orbit. Give practical guidance and state uncertainty honestly. Use short labeled paragraphs."
        )
        _persona_path = Path(__file__).parent.parent.parent / "personas" / "weather_and_planetary_intelligence" / "julian_rourke.md"
        _persona_system = _persona_path.read_text(encoding="utf-8") if _persona_path.exists() else "You are Julian Rourke, Space Weather Specialist. Explain heliophysics in clear, grounded plain English."
        result = await _safe_call_llm(
            model_name=os.getenv("QWEN_PLUS_MODEL", "qwen4-max"),
            prompt=data_block,
            system_instruction=_persona_system,
            persona_name="Julian Rourke",
        )
        text = (result or {}).get("text", "").strip()
        import re as _re
        text = _re.sub(r"\*\*(.*?)\*\*", r"\1", text)
        text = _re.sub(r"^#{1,6}\s+", "", text, flags=_re.MULTILINE)
        text = _re.sub(r"^[-*]\s+", "", text, flags=_re.MULTILINE)
        # Returns: {analysis: str, persona: str, kp_index: float, aurora_oval_lat: float, generated_at: str, failed_sources: [str]}
        return {"analysis": text, "persona": "Julian Rourke", "kp_index": kp, "aurora_oval_lat": aurora_lat, "generated_at": datetime.utcnow().strftime("%I:%M %p UTC"), "failed_sources": _failed_sources}
    except HTTPException:
        raise
    except Exception:
        return {"analysis": "Space weather briefing could not be generated right now. Please retry in a moment.", "persona": "Julian Rourke", "kp_index": None, "aurora_oval_lat": 66.5, "generated_at": "", "failed_sources": ["route_error"]}