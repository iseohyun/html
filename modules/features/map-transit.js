/**
 * @file modules/features/map-transit.js
 * @module SiteModules.MapTransit
 * @description iseohyun/transit(정적 교통 자료 저장소: 터미널 · 시외/고속버스 시간표 · 시내버스 정류장 ·
 *   도시철도 노선망/역/배차 · 철도역 · 열차 시간표 · 전 세계 공항 · 항공편)과 도로 거리를 바탕으로
 *   일정 타임라인 교통편 선택 말풍선 및 상세 서랍의 추천 경로 · First/Last-Mile 연계 이동(지하철·시내버스·택시·도보) ·
 *   정류장 위치 · 배차 간격 · 출발 시각표 · 지도 경로 위 차편/노선 배지 정보를 생성한다.
 * @exports MODES, ACCESS_MODE_LABELS, withRo, formatMinutes, formatAccessNote,
 *   selectedAccessOption, recalcMoveWithAccess, applyDepartureToMove, applyVehicleLabelToMove, recommendRoutes
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.MapTransit = (function () {
  "use strict";

  const TRANSIT_BASE = "https://iseohyun.github.io/transit/";
  const TRANSIT_LOCAL_BASE = (typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1"))
    ? "/transit/"
    : "";
  const TRANSIT_CACHE = "transit-v1";
  const TRANSIT_COUNTRIES = new Set(["kr", "jp", "tw", "th"]);

  const MODES = [
    { id: "walk", label: "도보", icon: "steps" },
    { id: "car", label: "자차", icon: "car" },
    { id: "bus", label: "대중교통", icon: "bus" },
    { id: "train", label: "KTX · 기차", icon: "train" },
    { id: "plane", label: "비행기", icon: "plane" },
    { id: "ship", label: "선박", icon: "ship" }
  ];

  const ACCESS_MODE_LABELS = {
    subway: "지하철",
    bus: "시내버스",
    taxi: "택시",
    walk: "도보"
  };

  const memJson = new Map();
  const subwayGraphCache = new Map();
  const transitListeners = new Set();
  const busCityStopsCache = new Map();
  const busCityRoutesCache = new Map();
  let busRoutesIndexPromise = null;
  let catalogPromise = null;
  let prefetchRunning = null;
  let prefetchAbort = null;
  let prefetchProgress = { done: 0, total: 0, bytes: 0 };
  let lastPrefetchSpec = null;

  function emitTransit(ev) {
    transitListeners.forEach((fn) => {
      try { fn(ev); } catch (_) { /* ignore */ }
    });
    try {
      window.dispatchEvent(new CustomEvent("cg-transit-change", { detail: ev }));
    } catch (_) { /* ignore */ }
  }

  function onTransitEvent(fn) {
    if (typeof fn !== "function") return () => {};
    transitListeners.add(fn);
    return () => transitListeners.delete(fn);
  }

  function detectPC() {
    if (typeof navigator !== "undefined" && navigator.userAgentData && typeof navigator.userAgentData.mobile === "boolean") {
      return !navigator.userAgentData.mobile;
    }
    return typeof window !== "undefined" && window.matchMedia ? !window.matchMedia("(pointer: coarse)").matches : true;
  }

  function transitPrefetchPolicy(mode) {
    const conn = typeof navigator !== "undefined" ? navigator.connection : null;
    const type = conn && conn.type;
    if (conn && conn.saveData) return { auto: false, reason: "save-data", offer: true };
    if (mode === "never") return { auto: false, reason: "never", offer: true };
    if (type === "none" || (typeof navigator !== "undefined" && navigator.onLine === false)) return { auto: false, reason: "offline", offer: false };
    if (mode === "always") return { auto: true, reason: "always", offer: false };
    if (type === "wifi" || type === "ethernet") return { auto: true, reason: "wifi", offer: false };
    if (type === "cellular" || type === "bluetooth" || type === "wimax") return { auto: false, reason: "metered", offer: true };
    if (detectPC()) return { auto: true, reason: "pc", offer: false };
    if (mode === "wifi") return { auto: false, reason: "unknown-wifi", offer: true };
    return { auto: false, reason: "unknown", offer: true };
  }

  function withRo(name) {
    const s = String(name || "").trim();
    if (!s) return "으로...";
    const code = s.charCodeAt(s.length - 1);
    if (code >= 0xAC00 && code <= 0xD7A3) {
      const jong = (code - 0xAC00) % 28;
      return jong === 0 || jong === 8 ? `${s}로...` : `${s}으로...`;
    }
    return `${s}으로...`;
  }

  /** 표준: 이동 소요 시간은 항상 HH:MM 형식(예: 01:26 · 00:45 · 00:07)으로 표시한다 */
  function formatMinutes(min) {
    const total = Math.max(1, Math.round(Number(min) || 0));
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function formatAccessNote(km) {
    if (typeof km !== "number" || !Number.isFinite(km)) return "";
    if (km < 0.08) return "바로 앞 (도보 1분)";
    if (km <= 1.0) {
      const walkMin = Math.max(2, Math.round(km * 14));
      const distStr = km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
      return `도보 약 ${walkMin}분 (${distStr})`;
    }
    const rideMin = Math.max(5, Math.round(((km * 1.28) / 28) * 60 + 3));
    return `이동 약 ${rideMin}분 (${km.toFixed(1)}km)`;
  }

  function parseTimeMin(hhmm) {
    const m = String(hhmm || "").match(/(\d{1,2}):(\d{2})/);
    if (!m) return null;
    return Number(m[1]) * 60 + Number(m[2]);
  }

  function extractRefTime(stop) {
    const raw = stop && stop.time ? String(stop.time) : "";
    const m = raw.match(/(\d{1,2}:\d{2})/);
    if (m) return m[1].padStart(5, "0");
    const now = new Date();
    return `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }

  function computeHeadway(departures, count, first, last) {
    const times = (departures || [])
      .map((d) => parseTimeMin(d.dep))
      .filter((v) => v != null)
      .sort((a, b) => a - b);
    const uniq = [];
    for (const t of times) {
      if (!uniq.length || uniq[uniq.length - 1] !== t) uniq.push(t);
    }
    const totalCount = count || uniq.length;
    if (uniq.length >= 2) {
      const diffs = [];
      for (let i = 1; i < uniq.length; i++) {
        const diff = uniq[i] - uniq[i - 1];
        if (diff > 0 && diff <= 240) diffs.push(diff);
      }
      if (diffs.length) {
        diffs.sort((a, b) => a - b);
        const avg = Math.round(diffs.reduce((s, x) => s + x, 0) / diffs.length);
        const p20 = diffs[Math.floor(diffs.length * 0.2)];
        const p80 = diffs[Math.min(diffs.length - 1, Math.floor(diffs.length * 0.8))];
        const range = p80 - p20 >= 10 ? `${p20}~${p80}분 간격 (평균 ${avg}분)` : `약 ${avg}분 간격`;
        return `${range} · 일 ${totalCount}회`;
      }
    }
    const fMin = parseTimeMin(first);
    const lMin = parseTimeMin(last);
    if (totalCount >= 2 && fMin != null && lMin != null && lMin > fMin) {
      const avg = Math.max(5, Math.round((lMin - fMin) / (totalCount - 1)));
      return `평균 ${avg}분 간격 · 일 ${totalCount}회`;
    }
    if (totalCount === 1) return `일 1회 운행${first ? ` (${first})` : ""}`;
    return totalCount ? `일 ${totalCount}회 운행` : "";
  }

  function pickNextDepartures(departures, refTime, limit) {
    const maxN = limit || 4;
    if (!Array.isArray(departures) || !departures.length) return { list: [], nextDay: false };
    const sorted = [...departures].sort((a, b) => (parseTimeMin(a.dep) || 0) - (parseTimeMin(b.dep) || 0));
    const refMin = parseTimeMin(refTime);
    if (refMin == null) return { list: sorted.slice(0, maxN), nextDay: false };
    const upcoming = sorted.filter((d) => {
      const m = parseTimeMin(d.dep);
      return m != null && m >= refMin;
    });
    if (upcoming.length) return { list: upcoming.slice(0, maxN), nextDay: false };
    return { list: sorted.slice(0, maxN), nextDay: true };
  }

  function kakaoRouteUrl(from, to) {
    if (!from || !to || typeof from.lat !== "number" || typeof to.lat !== "number") return "";
    return `https://map.kakao.com/link/from/${encodeURIComponent(from.name || "출발지")},${from.lat},${from.lng}/to/${encodeURIComponent(to.name || "도착지")},${to.lat},${to.lng}`;
  }

  function googleTransitUrl(from, to) {
    if (!from || !to || typeof from.lat !== "number" || typeof to.lat !== "number") return "";
    return `https://www.google.com/maps/dir/?api=1&origin=${from.lat},${from.lng}&destination=${to.lat},${to.lng}&travelmode=transit`;
  }

  function haversineKm(aLat, aLng, bLat, bLng) {
    const rad = Math.PI / 180;
    const dLat = (bLat - aLat) * rad;
    const dLng = (bLng - aLng) * rad;
    const h =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 6371.0088 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  }

  function cleanStopName(name) {
    return String(name || "").replace(/\s*\([^)]*\)$/, "").trim();
  }

  function shortFlightLabel(dep) {
    if (!dep || !dep.label) return "";
    const m = String(dep.label).match(/\b([A-Z0-9]{2}\s?\d{2,4})\b/);
    return m ? m[1].replace(/\s+/g, "") : String(dep.label).trim().slice(0, 14);
  }

  function deriveVehicleLabelFromDep(mode, serviceKind, dep) {
    if (!dep) return serviceKind || "";
    const lbl = String(dep.label || "").trim();
    if (mode === "plane") return shortFlightLabel(dep) || lbl || "항공편";
    if (mode === "train") return lbl || (dep.dep ? `열차 ${dep.dep}` : "열차");
    if (mode === "bus") {
      const kind = /고속/.test(serviceKind || "") ? "고속버스" : "시외버스";
      return dep.dep ? `${kind} ${dep.dep}` : kind;
    }
    return lbl || serviceKind || "";
  }

  async function fetchTransitJson(relPath, hash, init) {
    const key = hash ? `${relPath}?v=${hash}` : relPath;
    if (memJson.has(key)) return memJson.get(key);
    const url = TRANSIT_BASE + key;
    const cacheUrl = TRANSIT_BASE + relPath;
    let cache = null;
    try {
      if (typeof caches !== "undefined") cache = await caches.open(TRANSIT_CACHE);
    } catch (_) { /* ignore */ }

    if (cache) {
      try {
        const hit = await cache.match(cacheUrl);
        if (hit && hash && hit.headers.get("x-transit-hash") === hash) {
          const data = await hit.json();
          memJson.set(key, data);
          return data;
        }
      } catch (_) { /* ignore */ }
    }

    try {
      const fetchOpts = Object.assign(hash ? {} : { cache: "no-cache" }, init || {});
      const res = await fetch(url, fetchOpts);
      if (!res.ok) throw new Error(`transit HTTP ${res.status}: ${relPath}`);
      const text = await res.text();
      const data = JSON.parse(text);
      memJson.set(key, data);
      if (cache) {
        const bytes = new Blob([text]).size;
        const headers = {
          "content-type": "application/json",
          "x-transit-bytes": String(bytes),
          "x-transit-saved": new Date().toISOString()
        };
        if (hash) headers["x-transit-hash"] = hash;
        await cache.put(cacheUrl, new Response(text, { headers })).catch(() => {});
        if (hash) emitTransit({ type: "saved", path: relPath, bytes });
      }
      return data;
    } catch (err) {
      if (cache) {
        try {
          const fallback = await cache.match(cacheUrl);
          if (fallback) {
            const data = await fallback.json();
            memJson.set(key, data);
            return data;
          }
        } catch (_) { /* ignore */ }
      }
      throw err;
    }
  }

  function getCatalog(force = false) {
    if (force) {
      catalogPromise = null;
      memJson.delete("catalog.json");
    }
    if (!catalogPromise) {
      catalogPromise = fetchTransitJson("catalog.json", null).catch((err) => {
        catalogPromise = null;
        throw err;
      });
    }
    return catalogPromise;
  }

  async function collectTransitTodo(spec) {
    const cat = await getCatalog();
    let cache = null;
    try {
      if (typeof caches !== "undefined") cache = await caches.open(TRANSIT_CACHE);
    } catch (_) { /* ignore */ }

    const todo = new Map();
    const add = async (relPath, hash, bytes, gz) => {
      if (todo.has(relPath)) return;
      if (cache && hash) {
        try {
          const hit = await cache.match(TRANSIT_BASE + relPath);
          if (hit && hit.headers.get("x-transit-hash") === hash) return;
        } catch (_) { /* ignore */ }
      }
      todo.set(relPath, { path: relPath, hash, bytes: bytes || 0, gz: gz || bytes || 0 });
    };

    const includeGlobal = !spec || spec.global !== false;
    if (includeGlobal && cat.global && Array.isArray(cat.global.items)) {
      for (const item of cat.global.items) {
        await add(item.path, item.hash, item.bytes, item.gz);
      }
    }

    const reqCountries = Array.isArray(spec && spec.countries) && spec.countries.length
      ? spec.countries
      : ["kr"];
    const points = Array.isArray(spec && spec.points) ? spec.points : [];

    for (const rawCc of reqCountries) {
      const cc = String(rawCc || "").toLowerCase();
      const entry = cat.countries && cat.countries[cc];
      if (!entry || entry.status !== "ready") continue;
      const manifest = await fetchTransitJson(entry.manifest, entry.hash);
      const dir = entry.manifest.replace(/manifest\.json$/, "");
      const cityCodes = new Set();
      if (cc === "kr" && points.length) {
        const stopIdx = await loadTransitRelFile("kr", "bus/stops/index.json");
        if (stopIdx && Array.isArray(stopIdx.cities)) {
          for (const pt of points) {
            if (!pt || typeof pt.lat !== "number" || typeof pt.lng !== "number") continue;
            for (const c of stopIdx.cities) {
              if (Array.isArray(c.bbox) && c.bbox.length === 4 &&
                pt.lng >= c.bbox[0] - 0.02 && pt.lng <= c.bbox[2] + 0.02 &&
                pt.lat >= c.bbox[1] - 0.02 && pt.lat <= c.bbox[3] + 0.02) {
                cityCodes.add(String(c.code));
              }
            }
          }
        }
      }
      for (const f of (manifest.files || [])) {
        if (f.lazy) {
          if (spec && spec.includeAllLazy) {
            // keep all lazy
          } else if ((f.category === "bus-stops" || f.category === "bus-routes") && f.cityCode && cityCodes.has(String(f.cityCode))) {
            // keep stops and routes for cities in plan
          } else {
            continue;
          }
        }
        await add(dir + f.file, f.hash, f.bytes, f.gz);
      }
    }
    return [...todo.values()];
  }

  async function getTransitPrefetchState(spec) {
    const s = spec || lastPrefetchSpec || { countries: ["kr"], global: true };
    const mode = s.mode || (window.SiteModules && window.SiteModules.Settings && window.SiteModules.Settings.get ? window.SiteModules.Settings.get("mapPrefetch") : "wifi");
    const policy = transitPrefetchPolicy(mode);
    try {
      const todo = await collectTransitTodo(s);
      return {
        ...policy,
        running: Boolean(prefetchRunning),
        progress: { ...prefetchProgress },
        pending: {
          files: todo.length,
          bytes: todo.reduce((acc, x) => acc + (x.bytes || 0), 0),
          gz: todo.reduce((acc, x) => acc + (x.gz || x.bytes || 0), 0)
        }
      };
    } catch (_) {
      return {
        ...policy,
        running: Boolean(prefetchRunning),
        progress: { ...prefetchProgress },
        pending: { files: 0, bytes: 0, gz: 0 }
      };
    }
  }

  async function runTransitDownload(spec, { force = false } = {}) {
    const s = spec || lastPrefetchSpec || { countries: ["kr"], global: true };
    lastPrefetchSpec = s;
    const mode = s.mode || (window.SiteModules && window.SiteModules.Settings && window.SiteModules.Settings.get ? window.SiteModules.Settings.get("mapPrefetch") : "wifi");
    const policy = transitPrefetchPolicy(mode);
    if (!force && !policy.auto) return { done: 0, total: 0, skipped: policy.reason };
    if (prefetchRunning) return prefetchRunning;

    prefetchAbort = new AbortController();
    prefetchRunning = (async () => {
      try {
        const todo = await collectTransitTodo(s);
        prefetchProgress = { done: 0, total: todo.length, bytes: 0 };
        if (!todo.length) return { done: 0, total: 0 };
        emitTransit({ type: "start", total: todo.length });
        let idx = 0;
        const concurrency = force ? 4 : 2;
        const worker = async () => {
          while (idx < todo.length) {
            if (prefetchAbort && prefetchAbort.signal.aborted) return;
            if (!force && !transitPrefetchPolicy(mode).auto) return;
            const item = todo[idx++];
            try {
              await fetchTransitJson(item.path, item.hash, { signal: prefetchAbort ? prefetchAbort.signal : undefined });
              prefetchProgress.done++;
              prefetchProgress.bytes += item.bytes || 0;
              emitTransit({ type: "progress", ...prefetchProgress });
            } catch (_) {
              if (prefetchAbort && prefetchAbort.signal.aborted) return;
            }
          }
        };
        const workers = [];
        for (let i = 0; i < concurrency; i++) workers.push(worker());
        await Promise.all(workers);
        return { done: prefetchProgress.done, total: todo.length };
      } finally {
        prefetchRunning = null;
        prefetchAbort = null;
        emitTransit({ type: "end", ...prefetchProgress });
      }
    })();
    return prefetchRunning;
  }

  function stopTransitDownload() {
    if (prefetchAbort) prefetchAbort.abort();
  }

  function prefetchTransit(spec) {
    lastPrefetchSpec = spec || lastPrefetchSpec;
    return runTransitDownload(spec, { force: false });
  }

  function downloadTransitNow(spec) {
    return runTransitDownload(spec || lastPrefetchSpec, { force: true });
  }

  async function ensureCountryTransitReady(cc, points) {
    const code = String(cc || "kr").toLowerCase();
    if (!TRANSIT_COUNTRIES.has(code)) return;
    await runTransitDownload({ countries: [code], points: points || [], global: true }, { force: true }).catch(() => {});
  }

  async function removeTransitCountry(cc) {
    if (typeof caches === "undefined") return 0;
    const code = String(cc || "").toLowerCase();
    const cache = await caches.open(TRANSIT_CACHE);
    const keys = await cache.keys();
    let count = 0;
    for (const req of keys) {
      const rel = req.url.startsWith(TRANSIT_BASE) ? req.url.slice(TRANSIT_BASE.length).replace(/\?.*$/, "") : "";
      const hit = code === "global" || code === "world"
        ? rel.startsWith("global/")
        : rel.startsWith(`countries/${code}/`);
      if (hit) {
        if (await cache.delete(req)) count++;
      }
    }
    for (const k of [...memJson.keys()]) {
      const match = code === "global" || code === "world" ? k.startsWith("global/") : k.startsWith(`countries/${code}/`);
      if (match) memJson.delete(k);
    }
    if (code !== "global" && code !== "world") {
      subwayGraphCache.delete(code);
      for (const sk of [...subwayRegionMapCache.keys()]) {
        if (sk.startsWith(`${code}:`)) subwayRegionMapCache.delete(sk);
      }
    }
    emitTransit({ type: "removed", country: code, files: count });
    return count;
  }

  async function refreshTransitCountry(cc) {
    const code = String(cc || "").toLowerCase();
    await getCatalog(true).catch(() => null);
    await removeTransitCountry(code);
    if (code === "global" || code === "world") {
      return downloadTransitNow({ countries: [], global: true });
    }
    return downloadTransitNow({ countries: [code], global: false });
  }

  async function loadTransitRelFile(cc, relFile) {
    try {
      const cat = await getCatalog();
      if (cc === "global") {
        const item = cat.global && cat.global.items && cat.global.items.find((x) => x.kind === relFile || x.path === relFile);
        if (!item) return null;
        return await fetchTransitJson(item.path, item.hash);
      }
      const entry = cat.countries && cat.countries[cc];
      if (!entry || entry.status !== "ready") return null;
      const manifest = await fetchTransitJson(entry.manifest, entry.hash);
      const dir = entry.manifest.replace(/manifest\.json$/, "");
      const found = (manifest.files || []).find((f) => f.file === relFile);
      if (!found) return null;
      return await fetchTransitJson(dir + found.file, found.hash);
    } catch (_) {
      return null;
    }
  }

  function loadTransitFile(cc, category, name) {
    if (cc === "global") return loadTransitRelFile("global", category);
    return loadTransitRelFile(cc, `${category}/${name}.json`);
  }

  // ---------- 도시철도 · 지하철 경로 탐색 (iseohyun/transit subway/*) ----------
  function normSubwayName(name) {
    return String(name || "").replace(/\s+/g, "").replace(/역$/, "");
  }

  function stripCodePrefix(token) {
    const idx = String(token || "").indexOf(":");
    return idx >= 0 ? String(token).slice(idx + 1).trim() : String(token || "").trim();
  }

  async function getSubwayGraph(cc) {
    if (subwayGraphCache.has(cc)) return subwayGraphCache.get(cc);
    const promise = (async () => {
      const [stDoc, netDoc, schedDoc] = await Promise.all([
        loadTransitFile(cc, "subway", "stations"),
        loadTransitFile(cc, "subway", "networks"),
        cc === "kr" ? loadTransitFile("kr", "subway", "schedules") : Promise.resolve(null)
      ]);
      const stations = (stDoc && Array.isArray(stDoc.stations)) ? stDoc.stations : [];
      if (!stations.length) return null;

      const lineById = new Map();
      const rawLines = [];
      if (netDoc && Array.isArray(netDoc.networks)) {
        for (const net of netDoc.networks) {
          for (const ln of (net.lines || [])) {
            rawLines.push({ ...ln, region: net.id });
          }
        }
      } else if (netDoc && Array.isArray(netDoc.lines)) {
        for (const ln of netDoc.lines) rawLines.push(ln);
      }
      for (const ln of rawLines) {
        lineById.set(ln.id, {
          id: ln.id,
          name: ln.name || ln.shortName || ln.id,
          shortName: ln.shortName || ln.name || ln.id,
          color: resolveOfficialSubwayColor(ln.id, ln.shortName || ln.name, ln.color),
          region: ln.region || ""
        });
      }

      const adj = new Map(); // nodeKey -> Array<{ to, w, kind: 'ride'|'xfer' }>
      const addEdge = (u, v, w, kind) => {
        if (u === v) return;
        let list = adj.get(u);
        if (!list) { list = []; adj.set(u, list); }
        const exist = list.find((e) => e.to === v);
        if (!exist) list.push({ to: v, w, kind });
        else if (w < exist.w) { exist.w = w; exist.kind = kind; }
      };

      const hasOrderedGraph = cc === "kr" && rawLines.some((l) => Array.isArray(l.stationOrder) || Array.isArray(l.segments));
      const nodesByRegionNorm = new Map(); // "region|normName" -> Set<nodeKey>
      const registerNode = (region, lineId, rawName) => {
        const norm = normSubwayName(rawName);
        const key = `${region}|${lineId}|${norm}`;
        const rk = `${region}|${norm}`;
        let set = nodesByRegionNorm.get(rk);
        if (!set) { set = new Set(); nodesByRegionNorm.set(rk, set); }
        set.add(key);
        return key;
      };

      const schedLines = (schedDoc && schedDoc.lines) || {};
      const edgeMinOf = (lineId, aRaw, bRaw) => {
        const edges = schedLines[lineId] && schedLines[lineId].edges;
        if (!edges) return 2.1;
        const aN = normSubwayName(aRaw);
        const bN = normSubwayName(bRaw);
        const tries = [
          `${aRaw}>${bRaw}`, `${aN}>${bN}`, `${aN}역>${bN}역`,
          `${aN}역>${bN}`, `${aN}>${bN}역`,
          `${bRaw}>${aRaw}`, `${bN}>${aN}`, `${bN}역>${aN}역`
        ];
        for (const k of tries) {
          if (typeof edges[k] === "number" && edges[k] > 0) return edges[k];
        }
        return 2.1;
      };

      if (hasOrderedGraph) {
        for (const ln of rawLines) {
          const reg = ln.region || "";
          const orders = [];
          if (Array.isArray(ln.stationOrder) && ln.stationOrder.length >= 2) orders.push(ln.stationOrder);
          if (Array.isArray(ln.segments)) {
            for (const seg of ln.segments) {
              if (Array.isArray(seg.stationOrder) && seg.stationOrder.length >= 2) orders.push(seg.stationOrder);
            }
          }
          for (const ord of orders) {
            for (let i = 0; i < ord.length; i++) {
              const nameA = stripCodePrefix(ord[i]);
              const u = registerNode(reg, ln.id, nameA);
              if (i > 0) {
                const namePrev = stripCodePrefix(ord[i - 1]);
                const p = registerNode(reg, ln.id, namePrev);
                const wFwd = edgeMinOf(ln.id, namePrev, nameA);
                const wRev = edgeMinOf(ln.id, nameA, namePrev);
                addEdge(p, u, wFwd, "ride");
                addEdge(u, p, wRev, "ride");
              }
            }
          }
        }
        // 환승 연결: 같은 지역 + 같은 역명(또는 station.lines 2개 이상)
        for (const st of stations) {
          if (!Array.isArray(st.lines) || st.lines.length < 2) continue;
          const reg = st.region || "";
          const keys = st.lines.map((lid) => registerNode(reg, lid, st.name));
          for (let i = 0; i < keys.length; i++) {
            for (let j = i + 1; j < keys.length; j++) {
              addEdge(keys[i], keys[j], 5, "xfer");
              addEdge(keys[j], keys[i], 5, "xfer");
            }
          }
        }
        for (const set of nodesByRegionNorm.values()) {
          if (set.size < 2) continue;
          const arr = [...set];
          for (let i = 0; i < arr.length; i++) {
            for (let j = i + 1; j < arr.length; j++) {
              addEdge(arr[i], arr[j], 5, "xfer");
              addEdge(arr[j], arr[i], 5, "xfer");
            }
          }
        }
      }

      const stationByRegionNorm = new Map();
      for (const st of stations) {
        const rk = `${st.region || ""}|${normSubwayName(st.name)}`;
        if (!stationByRegionNorm.has(rk)) stationByRegionNorm.set(rk, st);
      }

      const headwayMinOf = (lineId, rawName) => {
        const stMap = schedLines[lineId] && schedLines[lineId].stations;
        if (!stMap) return undefined;
        const norm = normSubwayName(rawName);
        const rec = stMap[rawName] || stMap[norm] || stMap[`${norm}역`];
        const wd = rec && Array.isArray(rec.wd) ? rec.wd : [];
        const hws = wd.map((row) => row && row[4]).filter((v) => typeof v === "number" && v > 0);
        if (!hws.length) return undefined;
        return Math.max(1, Math.round(hws.reduce((a, b) => a + b, 0) / hws.length));
      };
      const headwayOf = (lineId, rawName) => {
        const avg = headwayMinOf(lineId, rawName);
        return avg ? `약 ${avg}분 간격` : "";
      };

      return { stations, stationByRegionNorm, lineById, rawLines, adj, hasOrderedGraph, headwayOf, headwayMinOf };
    })();
    subwayGraphCache.set(cc, promise);
    return promise;
  }

  const subwayRegionMapCache = new Map();

  function shortSubwayBadge(ln) {
    const raw = String((ln && (ln.shortName || ln.name)) || "").trim();
    const mNum = raw.match(/(\d+)호선/);
    if (mNum) return mNum[1];
    if (/김해/.test(raw)) return "김해";
    if (/동해/.test(raw)) return "동해";
    if (/수인분당/.test(raw)) return "분당";
    if (/신분당/.test(raw)) return "신분";
    if (/경의중앙/.test(raw)) return "경의";
    if (/공항철도/.test(raw)) return "공항";
    if (/GTX-?([A-Z])/i.test(raw)) return `G${raw.match(/GTX-?([A-Z])/i)[1].toUpperCase()}`;
    return raw.replace(/선$/, "").slice(0, 4) || String(ln && ln.id || "").slice(0, 4);
  }

  /**
   * 특정 권역(예: 'busan', 'seoul', 'daegu' … 또는 일본/대만/태국)의 전체 지하철 노선도를 반환한다.
   * iseohyun/transit의 실제 OSM 곡선 선로(subway/tracks.json)와 역사 좌표(stations.json)를 결합하여
   * 지하철 탑승~하차 구간에서 도로를 숨기고 전체 노선도(타 노선 음영 + 이용 노선 강조)를 표시하는 데 사용한다.
   */
  async function loadSubwayRegionMap(cc, region) {
    const c = cc || "kr";
    const reg = String(region || "").trim();
    const key = `${c}:${reg}`;
    if (subwayRegionMapCache.has(key)) return subwayRegionMapCache.get(key);
    const promise = (async () => {
      const [g, tracksDoc] = await Promise.all([
        getSubwayGraph(c),
        loadTransitFile(c, "subway", "tracks").catch(() => null)
      ]);
      if (!g) return null;
      const displayName = (st) => {
        const n = st.nameKo || st.name;
        return c === "kr" && !n.endsWith("역") ? `${n}역` : n;
      };

      // tracks.json 곡선 선로를 노선 ID별로 묶기 (kr: lines[], jp/tw/th: line)
      const tracksByLine = new Map();
      const rawTracks = (tracksDoc && Array.isArray(tracksDoc.tracks)) ? tracksDoc.tracks : [];
      for (const tr of rawTracks) {
        if (!Array.isArray(tr.coords) || tr.coords.length < 2) continue;
        if (c === "kr" && reg && tr.region && tr.region !== reg) continue;
        const pts = tr.coords
          .filter((xy) => Array.isArray(xy) && typeof xy[0] === "number" && typeof xy[1] === "number")
          .map((xy) => ({ lng: xy[0], lat: xy[1] }));
        if (pts.length < 2) continue;
        const lids = Array.isArray(tr.lines) && tr.lines.length
          ? tr.lines
          : (tr.line ? [tr.line] : []);
        for (const lid of lids) {
          if (!lid) continue;
          if (!tracksByLine.has(lid)) tracksByLine.set(lid, []);
          tracksByLine.get(lid).push(pts);
        }
      }

      // 역사 목록을 노선 ID별로 묶기
      const stationsByLine = new Map();
      for (const st of (g.stations || [])) {
        if (typeof st.lat !== "number" || typeof st.lng !== "number") continue;
        if (c === "kr" && reg && st.region && st.region !== reg) continue;
        const item = { name: displayName(st), lat: st.lat, lng: st.lng, transfer: Boolean(st.transfer) };
        for (const lid of (st.lines || [])) {
          if (!stationsByLine.has(lid)) stationsByLine.set(lid, []);
          stationsByLine.get(lid).push(item);
        }
      }

      const lines = [];
      const seenLineIds = new Set();
      for (const ln of (g.rawLines || [])) {
        if (c === "kr" && reg && ln.region && ln.region !== reg) continue;
        const orders = [];
        if (Array.isArray(ln.stationOrder) && ln.stationOrder.length >= 2) orders.push(ln.stationOrder);
        if (Array.isArray(ln.segments)) {
          for (const seg of ln.segments) {
            if (Array.isArray(seg.stationOrder) && seg.stationOrder.length >= 2) orders.push(seg.stationOrder);
          }
        }
        const stationPolylines = [];
        for (const ord of orders) {
          const pts = [];
          for (const tok of ord) {
            const rawName = stripCodePrefix(tok);
            const norm = normSubwayName(rawName);
            const st = g.stationByRegionNorm.get(`${ln.region || reg}|${norm}`) || g.stationByRegionNorm.get(`|${norm}`);
            if (st && typeof st.lat === "number" && typeof st.lng === "number") {
              pts.push({ name: displayName(st), lat: st.lat, lng: st.lng, transfer: Boolean(st.transfer) });
            }
          }
          if (pts.length >= 2) stationPolylines.push(pts);
        }
        const trackPolylines = tracksByLine.get(ln.id) || [];
        const renderPolylines = trackPolylines.length ? trackPolylines : stationPolylines;
        if (!renderPolylines.length) continue;

        seenLineIds.add(ln.id);
        lines.push({
          id: ln.id,
          name: ln.name || ln.shortName || ln.id,
          shortName: ln.shortName || ln.name || ln.id,
          badgeLabel: shortSubwayBadge(ln),
          color: resolveOfficialSubwayColor(ln.id, ln.shortName || ln.name, ln.color),
          region: ln.region || reg,
          trackPolylines: renderPolylines,
          stationPolylines,
          polylines: stationPolylines.length ? stationPolylines : renderPolylines,
          stations: stationsByLine.get(ln.id) || (stationPolylines[0] || [])
        });
      }

      // tracks.json에만 존재하는 해외/추가 노선 보완
      for (const [lid, tPolys] of tracksByLine.entries()) {
        if (seenLineIds.has(lid) || !tPolys.length) continue;
        const meta = g.lineById.get(lid);
        lines.push({
          id: lid,
          name: (meta && meta.name) || lid,
          shortName: (meta && meta.shortName) || lid,
          badgeLabel: shortSubwayBadge(meta || { id: lid }),
          color: (meta && meta.color) || "#0052A4",
          region: (meta && meta.region) || reg,
          trackPolylines: tPolys,
          stationPolylines: [],
          polylines: tPolys,
          stations: stationsByLine.get(lid) || []
        });
      }

      return { cc: c, region: reg, lines };
    })();
    subwayRegionMapCache.set(key, promise);
    return promise;
  }

  async function findSubwayConnection(fromPt, toPt, cc) {
    if (!TRANSIT_COUNTRIES.has(cc)) return null;
    if (typeof fromPt.lat !== "number" || typeof fromPt.lng !== "number" || typeof toPt.lat !== "number" || typeof toPt.lng !== "number") return null;
    const directKm = haversineKm(fromPt.lat, fromPt.lng, toPt.lat, toPt.lng);
    if (directKm < 0.7) return null;

    const g = await getSubwayGraph(cc);
    if (!g || !g.stations.length) return null;

    const maxWalkKm = Math.min(2.2, Math.max(0.9, directKm * 0.45));
    const nearA = nearestItems(g.stations, fromPt.lat, fromPt.lng, 5).filter((x) => x.km <= maxWalkKm);
    const nearB = nearestItems(g.stations, toPt.lat, toPt.lng, 5).filter((x) => x.km <= maxWalkKm);
    if (!nearA.length || !nearB.length) return null;

    const walkMinOf = (km) => Math.max(1, Math.round(km * 14));
    const displayName = (st) => {
      const n = st.nameKo || st.name;
      return cc === "kr" && !n.endsWith("역") ? `${n}역` : n;
    };

    if (g.hasOrderedGraph) {
      // 가벼운 다익스트라 탐색 (출발 인근 역들 → 도착 인근 역들)
      const dist = new Map();
      const prev = new Map();
      const startMeta = new Map(); // nodeKey -> nearA item
      const targetSet = new Map(); // nodeKey -> nearB item
      const pq = [];
      const push = (cost, node) => {
        pq.push({ cost, node });
        let i = pq.length - 1;
        while (i > 0) {
          const p = (i - 1) >> 1;
          if (pq[p].cost <= pq[i].cost) break;
          [pq[p], pq[i]] = [pq[i], pq[p]];
          i = p;
        }
      };
      const pop = () => {
        const top = pq[0];
        const last = pq.pop();
        if (pq.length) {
          pq[0] = last;
          let i = 0;
          for (;;) {
            const l = i * 2 + 1;
            const r = l + 1;
            let m = i;
            if (l < pq.length && pq[l].cost < pq[m].cost) m = l;
            if (r < pq.length && pq[r].cost < pq[m].cost) m = r;
            if (m === i) break;
            [pq[m], pq[i]] = [pq[i], pq[m]];
            i = m;
          }
        }
        return top;
      };

      for (const a of nearA) {
        const reg = a.item.region || "";
        const norm = normSubwayName(a.item.name);
        const initCost = walkMinOf(a.km) + 3; // 도보 + 평균 대기 3분
        for (const lid of (a.item.lines || [])) {
          const k = `${reg}|${lid}|${norm}`;
          if (!g.adj.has(k)) continue;
          if (!dist.has(k) || initCost < dist.get(k)) {
            dist.set(k, initCost);
            startMeta.set(k, a);
            push(initCost, k);
          }
        }
      }
      for (const b of nearB) {
        const reg = b.item.region || "";
        const norm = normSubwayName(b.item.name);
        for (const lid of (b.item.lines || [])) {
          const k = `${reg}|${lid}|${norm}`;
          if (!g.adj.has(k)) continue;
          const prevB = targetSet.get(k);
          if (!prevB || b.km < prevB.km) targetSet.set(k, b);
        }
      }
      if (!pq.length || !targetSet.size) return null;

      let bestEnd = null;
      let bestTotal = Infinity;
      const visited = new Set();

      while (pq.length) {
        const cur = pop();
        if (cur.cost >= bestTotal) break;
        if (visited.has(cur.node)) continue;
        visited.add(cur.node);

        const bHit = targetSet.get(cur.node);
        if (bHit) {
          const total = cur.cost + walkMinOf(bHit.km);
          if (total < bestTotal) {
            bestTotal = total;
            bestEnd = { node: cur.node, b: bHit };
          }
        }
        const edges = g.adj.get(cur.node) || [];
        for (const e of edges) {
          if (visited.has(e.to)) continue;
          const nc = cur.cost + e.w;
          if (nc < (dist.get(e.to) ?? Infinity) && nc < bestTotal) {
            dist.set(e.to, nc);
            prev.set(e.to, { from: cur.node, kind: e.kind, w: e.w });
            push(nc, e.to);
          }
        }
      }
      if (!bestEnd) return null;

      // 경로 복원
      const chain = [];
      let curNode = bestEnd.node;
      let rideMin = 0;
      let stopsCount = 0;
      const transfers = [];
      while (curNode) {
        chain.push(curNode);
        const p = prev.get(curNode);
        if (!p) break;
        if (p.kind === "ride") { rideMin += p.w; stopsCount++; }
        else if (p.kind === "xfer") {
          rideMin += p.w;
          const xName = curNode.split("|")[2];
          if (xName && !transfers.includes(xName)) transfers.push(xName);
        }
        curNode = p.from;
      }
      chain.reverse();
      if (stopsCount < 1) return null;

      const aHit = startMeta.get(chain[0]);
      const bHit = bestEnd.b;
      if (!aHit || !bHit || aHit.item.id === bHit.item.id) return null;
      if (aHit.km + bHit.km >= directKm * 0.85) return null;

      const lineIds = [];
      for (const node of chain) {
        const lid = node.split("|")[1];
        if (lid && lineIds[lineIds.length - 1] !== lid) lineIds.push(lid);
      }
      const lines = lineIds.map((lid) => g.lineById.get(lid) || { id: lid, shortName: lid, name: lid, color: "#0052A4" });

      // 노선별 세부 구간(subwayLegs) 분할: 환승역명 · 좌표 · 중간 모든 역 목록 · 정거장 수 · 소요 분 · 배차 분
      const subwayLegs = [];
      let segLineId = chain[0].split("|")[1];
      let segNodes = [chain[0]];
      let segStops = 0;
      let segMin = 0;
      const pushSubwaySeg = (lineId, nodes, stops, mins, isFirst, isLast) => {
        if (stops <= 0 || !nodes.length) return;
        const startNode = nodes[0];
        const endNode = nodes[nodes.length - 1];
        const ln = g.lineById.get(lineId) || { id: lineId, shortName: lineId, name: lineId, color: "#0052A4", region: "" };
        const [regS, , normS] = startNode.split("|");
        const [regE, , normE] = endNode.split("|");
        const stS = (isFirst ? aHit.item : null) || g.stationByRegionNorm.get(`${regS}|${normS}`);
        const stE = (isLast ? bHit.item : null) || g.stationByRegionNorm.get(`${regE}|${normE}`);
        const fromName = stS ? displayName(stS) : (cc === "kr" && !normS.endsWith("역") ? `${normS}역` : normS);
        const toName = stE ? displayName(stE) : (cc === "kr" && !normE.endsWith("역") ? `${normE}역` : normE);
        const hwMin = g.headwayMinOf(lineId, stS ? stS.name : normS);
        const legStations = [];
        nodes.forEach((nd, idx) => {
          const [rN, , nm] = nd.split("|");
          const st = (idx === 0 && isFirst ? aHit.item : null)
            || (idx === nodes.length - 1 && isLast ? bHit.item : null)
            || g.stationByRegionNorm.get(`${rN}|${nm}`);
          if (st && typeof st.lat === "number" && typeof st.lng === "number") {
            legStations.push({ name: displayName(st), lat: st.lat, lng: st.lng });
          }
        });
        subwayLegs.push({
          lineId,
          region: ln.region || regS || "",
          lineName: ln.shortName,
          color: ln.color,
          fromName,
          fromLat: stS && typeof stS.lat === "number" ? stS.lat : undefined,
          fromLng: stS && typeof stS.lng === "number" ? stS.lng : undefined,
          toName,
          toLat: stE && typeof stE.lat === "number" ? stE.lat : undefined,
          toLng: stE && typeof stE.lng === "number" ? stE.lng : undefined,
          stations: legStations,
          stopsCount: stops,
          rideMin: Math.max(1, Math.round(mins)),
          headwayMin: hwMin
        });
      };
      for (let i = 1; i < chain.length; i++) {
        const v = chain[i];
        const p = prev.get(v);
        if (p && p.kind === "xfer") {
          pushSubwaySeg(segLineId, segNodes, segStops, segMin, subwayLegs.length === 0, false);
          segLineId = v.split("|")[1];
          segNodes = [v];
          segStops = 0;
          segMin = 0;
        } else {
          segNodes.push(v);
          segStops++;
          segMin += p ? p.w : 2.1;
        }
      }
      pushSubwaySeg(segLineId, segNodes, segStops, segMin, subwayLegs.length === 0, true);

      const firstLine = lines[0];
      const lastLine = lines[lines.length - 1];
      const walkA = walkMinOf(aHit.km);
      const walkB = walkMinOf(bHit.km);
      const totalMin = Math.max(5, Math.round(bestTotal));
      const headwayText = g.headwayOf(firstLine.id, aHit.item.name) || "약 6~10분 간격";
      const linePathStr = lines.map((l) => l.shortName).join(" → ");
      const vehicleLabel = lines.length === 1
        ? firstLine.shortName
        : `${firstLine.shortName}→${lastLine.shortName.replace(/^부산|^대구|^광주|^대전/, "")}`;
      const xferStr = transfers.length ? ` (${transfers.join("·")} 환승)` : "";

      return {
        fromStation: {
          name: displayName(aHit.item),
          lat: aHit.item.lat,
          lng: aHit.item.lng,
          line: firstLine.shortName,
          color: firstLine.color,
          walkKm: Number(aHit.km.toFixed(2)),
          walkMin: walkA
        },
        toStation: {
          name: displayName(bHit.item),
          lat: bHit.item.lat,
          lng: bHit.item.lng,
          line: lastLine.shortName,
          color: lastLine.color,
          walkKm: Number(bHit.km.toFixed(2)),
          walkMin: walkB
        },
        lines,
        subwayLegs,
        transferStations: transfers,
        stopsCount,
        rideMin: Math.max(3, Math.round(rideMin)),
        totalMin,
        fare: 1600,
        headwayText,
        lineColor: firstLine.color,
        linePathStr,
        vehicleLabel,
        note: `${displayName(aHit.item)}(도보 ${walkA}분) → ${linePathStr}${xferStr} · ${stopsCount}정거장 → ${displayName(bHit.item)}(도보 ${walkB}분)`
      };
    }

    // 해외(jp · tw · th): 직결 노선 우선, 없으면 1회 환승 탐색
    let best = null;
    for (const a of nearA) {
      for (const b of nearB) {
        if (a.item.id === b.item.id) continue;
        if (a.km + b.km >= directKm * 0.85) continue;
        const aLines = a.item.lines || [];
        const bLines = b.item.lines || [];
        const shared = aLines.find((l) => bLines.includes(l));
        if (shared) {
          const ln = g.lineById.get(shared) || { id: shared, shortName: shared, color: "#0052A4" };
          const railKm = haversineKm(a.item.lat, a.item.lng, b.item.lat, b.item.lng);
          const rideMin = Math.max(4, Math.round((railKm / 34) * 60 + 2));
          const walkA = walkMinOf(a.km);
          const walkB = walkMinOf(b.km);
          const totalMin = walkA + 3 + rideMin + walkB;
          if (!best || totalMin < best.totalMin) {
            const estStops = Math.max(1, Math.round(railKm / 1.1));
            best = {
              fromStation: { name: displayName(a.item), lat: a.item.lat, lng: a.item.lng, line: ln.shortName, color: ln.color, walkKm: Number(a.km.toFixed(2)), walkMin: walkA },
              toStation: { name: displayName(b.item), lat: b.item.lat, lng: b.item.lng, line: ln.shortName, color: ln.color, walkKm: Number(b.km.toFixed(2)), walkMin: walkB },
              lines: [ln],
              subwayLegs: [{
                lineId: ln.id,
                lineName: ln.shortName,
                color: ln.color,
                fromName: displayName(a.item),
                toName: displayName(b.item),
                toLat: b.item.lat,
                toLng: b.item.lng,
                stopsCount: estStops,
                rideMin,
                headwayMin: 7
              }],
              transferStations: [],
              stopsCount: estStops,
              rideMin,
              totalMin,
              fare: undefined,
              headwayText: "약 5~10분 간격",
              lineColor: ln.color,
              linePathStr: ln.shortName,
              vehicleLabel: ln.shortName.slice(0, 14),
              note: `${displayName(a.item)}(도보 ${walkA}분) → ${ln.shortName} → ${displayName(b.item)}(도보 ${walkB}분)`
            };
          }
        }
      }
    }
    return best;
  }

  async function loadKrBusStopsCovering(points) {
    const idx = await loadTransitRelFile("kr", "bus/stops/index.json");
    if (!idx || !Array.isArray(idx.cities)) return [];
    const cityMap = new Map();
    for (const pt of (points || [])) {
      if (!pt || typeof pt.lat !== "number" || typeof pt.lng !== "number") continue;
      const hits = idx.cities
        .filter((c) => Array.isArray(c.bbox) && c.bbox.length === 4 &&
          pt.lng >= c.bbox[0] - 0.03 && pt.lng <= c.bbox[2] + 0.03 &&
          pt.lat >= c.bbox[1] - 0.03 && pt.lat <= c.bbox[3] + 0.03)
        .sort((a, b) => (b.count || 0) - (a.count || 0))
        .slice(0, 2);
      for (const c of hits) cityMap.set(String(c.code), c);
    }
    const list = [...cityMap.values()];
    if (!list.length) return [];
    const docs = await Promise.all(list.map(async (c) => {
      const code = String(c.code);
      if (!busCityStopsCache.has(code)) {
        const doc = await loadTransitRelFile("kr", c.file);
        const parsed = [];
        if (doc && Array.isArray(doc.stops)) {
          for (const row of doc.stops) {
            const name = String(row[1] || "");
            if (!name || /^\(가상\)|미정차/.test(name)) continue;
            const lat = row[2];
            const lng = row[3];
            if (typeof lat !== "number" || typeof lng !== "number") continue;
            parsed.push({ name, ars: row[4] || "", lat, lng, region: c.name, cityCount: c.count || 0 });
          }
        }
        busCityStopsCache.set(code, parsed);
      }
      return busCityStopsCache.get(code) || [];
    }));
    return docs.flat();
  }

  /**
   * 실제 시내버스 정류장 DB(kr/bus/stops/*.json)에서 승차 정류장 ↔ 하차 정류장 사이의
   * 실제 경유 정류장과 앞·뒤 노선 축 정류장 체인을 추출한다(임의 직선 연장 대신 실제 정류장 기반).
   */
  async function buildKrLocalBusCorridor(fromStop, toStop) {
    if (!fromStop || !toStop || typeof fromStop.lat !== "number" || typeof toStop.lat !== "number") return null;
    try {
      const allStops = await loadKrBusStopsCovering([fromStop, toStop]);
      if (!allStops.length) return null;
      const cosLat = Math.cos(((fromStop.lat + toStop.lat) / 2) * (Math.PI / 180));
      const dx = (toStop.lng - fromStop.lng) * 111.32 * cosLat;
      const dy = (toStop.lat - fromStop.lat) * 110.57;
      const segKm = Math.hypot(dx, dy);
      if (segKm < 0.15) return null;
      const ux = dx / segKm;
      const uy = dy / segKm;

      // 1) 승차~하차 사이 실제 경유 정류장
      const maxPerp = Math.min(0.45, Math.max(0.18, segKm * 0.22));
      const midCandidates = [];
      for (const s of allStops) {
        if (Math.abs(s.lat - fromStop.lat) > 0.18 && Math.abs(s.lat - toStop.lat) > 0.18) continue;
        const sx = (s.lng - fromStop.lng) * 111.32 * cosLat;
        const sy = (s.lat - fromStop.lat) * 110.57;
        const along = sx * ux + sy * uy;
        if (along <= 0.22 || along >= segKm - 0.22) continue;
        const perp = Math.abs(sx * (-uy) + sy * ux);
        if (perp > maxPerp) continue;
        midCandidates.push({ s, along, perp });
      }
      midCandidates.sort((a, b) => a.along - b.along || a.perp - b.perp);
      const midStops = [];
      let prevAlong = 0;
      const seenNames = new Set([cleanStopName(fromStop.name), cleanStopName(toStop.name)]);
      for (const cand of midCandidates) {
        const cn = cleanStopName(cand.s.name);
        if (seenNames.has(cn)) continue;
        if (cand.along - prevAlong < 0.28) continue;
        seenNames.add(cn);
        prevAlong = cand.along;
        midStops.push({
          name: cand.s.ars ? `${cand.s.name}(${cand.s.ars})` : cand.s.name,
          lat: cand.s.lat,
          lng: cand.s.lng,
          ars: cand.s.ars
        });
        if (midStops.length >= 12) break;
      }

      // 2) 기점 방향(승차 정류장 이전) · 종점 방향(하차 정류장 이후) 실제 인접 정류장 체인
      const extendChain = (anchor, dirX, dirY, maxSteps) => {
        const out = [];
        let cur = { lat: anchor.lat, lng: anchor.lng };
        let vx = dirX;
        let vy = dirY;
        for (let step = 0; step < maxSteps; step++) {
          let best = null;
          for (const s of allStops) {
            const cn = cleanStopName(s.name);
            if (seenNames.has(cn)) continue;
            if (Math.abs(s.lat - cur.lat) > 0.025 || Math.abs(s.lng - cur.lng) > 0.028) continue;
            const px = (s.lng - cur.lng) * 111.32 * cosLat;
            const py = (s.lat - cur.lat) * 110.57;
            const d = Math.hypot(px, py);
            if (d < 0.28 || d > 1.55) continue;
            const dot = (px * vx + py * vy) / d;
            if (dot < 0.45) continue; // 전방 ±63° 이내
            const score = d * (1.45 - dot);
            if (!best || score < best.score) best = { s, px, py, d, score };
          }
          if (!best) break;
          seenNames.add(cleanStopName(best.s.name));
          const pt = {
            name: best.s.ars ? `${best.s.name}(${best.s.ars})` : best.s.name,
            lat: best.s.lat,
            lng: best.s.lng,
            ars: best.s.ars
          };
          out.push(pt);
          cur = pt;
          vx = vx * 0.45 + (best.px / best.d) * 0.55;
          vy = vy * 0.45 + (best.py / best.d) * 0.55;
          const vLen = Math.hypot(vx, vy) || 1;
          vx /= vLen;
          vy /= vLen;
        }
        return out;
      };

      const preStops = extendChain(fromStop, -ux, -uy, 14).reverse();
      const postStops = extendChain(toStop, ux, uy, 14);

      const startPt = { name: fromStop.name, lat: fromStop.lat, lng: fromStop.lng, ars: fromStop.ars };
      const endPt = { name: toStop.name, lat: toStop.lat, lng: toStop.lng, ars: toStop.ars };
      const ridePts = [startPt, ...midStops, endPt];
      const fullRoutePts = [...preStops, ...ridePts, ...postStops];
      return {
        ridePts,
        rideStops: ridePts,
        fullRoutePts,
        fullRouteStops: fullRoutePts,
        stopsCount: Math.max(1, midStops.length + 1)
      };
    } catch (_) {
      return null;
    }
  }

  async function fetchBusRoutesJson(relPath) {
    const cacheKey = `local-or-remote:${relPath}`;
    if (memJson.has(cacheKey)) return memJson.get(cacheKey);
    // 1) 로컬 개발 환경(localhost)에서 sibling /transit/에 최신 노선 JSON이 있으면 우선 사용
    if (TRANSIT_LOCAL_BASE) {
      try {
        const res = await fetch(TRANSIT_LOCAL_BASE + relPath, { cache: "no-cache" });
        if (res.ok) {
          const text = await res.text();
          const data = JSON.parse(text);
          if (data && typeof data === "object") {
            memJson.set(cacheKey, data);
            if (typeof caches !== "undefined") {
              caches.open(TRANSIT_CACHE).then((tc) => tc.put(TRANSIT_BASE + relPath, new Response(text, {
                headers: {
                  "content-type": "application/json",
                  "x-transit-bytes": String(new Blob([text]).size),
                  "x-transit-saved": new Date().toISOString()
                }
              }))).catch(() => {});
            }
            return data;
          }
        }
      } catch (_) { /* fall through to remote */ }
    }
    // 2) 원격 manifest(iseohyun/transit) 또는 직접 URL에서 로드
    const subRel = relPath.replace(/^countries\/kr\//, "");
    const viaMan = await loadTransitRelFile("kr", subRel).catch(() => null);
    if (viaMan) {
      memJson.set(cacheKey, viaMan);
      return viaMan;
    }
    try {
      const res = await fetch(TRANSIT_BASE + relPath, { cache: "no-cache" });
      if (res.ok) {
        const data = await res.json();
        memJson.set(cacheKey, data);
        return data;
      }
    } catch (_) { /* ignore */ }
    return null;
  }

  function loadKrBusRoutesIndex() {
    if (!busRoutesIndexPromise) {
      busRoutesIndexPromise = fetchBusRoutesJson("countries/kr/bus/routes/index.json").catch(() => null);
    }
    return busRoutesIndexPromise;
  }

  async function loadKrBusRoutesCovering(points) {
    const idx = await loadKrBusRoutesIndex();
    if (!idx || !Array.isArray(idx.cities)) return [];
    const cityMap = new Map();
    for (const pt of (points || [])) {
      if (!pt || typeof pt.lat !== "number" || typeof pt.lng !== "number") continue;
      for (const c of idx.cities) {
        if (Array.isArray(c.bbox) && c.bbox.length === 4 &&
          pt.lng >= c.bbox[0] - 0.03 && pt.lng <= c.bbox[2] + 0.03 &&
          pt.lat >= c.bbox[1] - 0.03 && pt.lat <= c.bbox[3] + 0.03) {
          cityMap.set(String(c.code), c);
        }
      }
    }
    const list = [...cityMap.values()];
    if (!list.length) return [];
    const docs = await Promise.all(list.map(async (c) => {
      const code = String(c.code);
      if (!busCityRoutesCache.has(code)) {
        const doc = await fetchBusRoutesJson(`countries/kr/${c.file || `bus/routes/${code}.json`}`);
        busCityRoutesCache.set(code, (doc && Array.isArray(doc.routes)) ? doc.routes : []);
      }
      return busCityRoutesCache.get(code) || [];
    }));
    return docs.flat();
  }

  function sliceGeomBetweenStops(geom, rideStops, fracA, fracB) {
    const startStop = rideStops[0];
    const endStop = rideStops[rideStops.length - 1];
    if (!Array.isArray(geom) || geom.length < 2) {
      return rideStops.map((s) => ({ lat: s.lat, lng: s.lng, name: s.name }));
    }
    const n = geom.length;
    const findAnchored = (pt, targetFrac, minIdx) => {
      let bestI = minIdx;
      let bestScore = Infinity;
      for (let i = minIdx; i < n; i++) {
        const d = haversineKm(pt.lat, pt.lng, geom[i].lat, geom[i].lng);
        const fPen = typeof targetFrac === "number" ? Math.abs(i / (n - 1) - targetFrac) * 0.45 : 0;
        const sc = d + fPen;
        if (sc < bestScore) { bestScore = sc; bestI = i; }
      }
      return bestI;
    };
    const iA = findAnchored(startStop, fracA, 0);
    let iB = findAnchored(endStop, fracB, iA);
    if (iB <= iA) {
      iB = findAnchored(endStop, fracB, 0);
    }
    const lo = Math.min(iA, iB);
    const hi = Math.max(iA, iB);
    const seg = iA <= iB ? geom.slice(lo, hi + 1) : geom.slice(lo, hi + 1).reverse();
    const out = [{ lat: startStop.lat, lng: startStop.lng, name: startStop.name }];
    for (const pt of seg) {
      const prev = out[out.length - 1];
      if (haversineKm(prev.lat, prev.lng, pt.lat, pt.lng) > 0.015) out.push({ lat: pt.lat, lng: pt.lng });
    }
    const last = out[out.length - 1];
    if (haversineKm(last.lat, last.lng, endStop.lat, endStop.lng) > 0.015) {
      out.push({ lat: endStop.lat, lng: endStop.lng, name: endStop.name });
    }
    // 순환 노선 등에서 비정상적으로 긴 루프가 잘렸으면 정류장 시퀀스 기반으로 안전 폴백
    let stopSumKm = 0;
    for (let k = 1; k < rideStops.length; k++) {
      stopSumKm += haversineKm(rideStops[k - 1].lat, rideStops[k - 1].lng, rideStops[k].lat, rideStops[k].lng);
    }
    let outKm = 0;
    for (let k = 1; k < out.length; k++) {
      outKm += haversineKm(out[k - 1].lat, out[k - 1].lng, out[k].lat, out[k].lng);
    }
    if (stopSumKm > 0 && outKm > stopSumKm * 2.1 + 1.5) {
      return rideStops.map((s) => ({ lat: s.lat, lng: s.lng, name: s.name }));
    }
    return out;
  }

  /**
   * 실제 시내버스 전체 노선 DB(countries/kr/bus/routes/{cityCode}.json)에서 출발지~도착지를 연결하는
   * 실제 버스 노선(노선 번호 · 기점~종점 전체 정류장 · 실제 도로 기반 곡선 경로 · 승/하차 이용 구간)을 탐색한다.
   */
  async function findKrLocalBusRoute(fromPt, toPt) {
    if (!fromPt || !toPt || typeof fromPt.lat !== "number" || typeof toPt.lat !== "number") return null;
    try {
      const directKm = haversineKm(fromPt.lat, fromPt.lng, toPt.lat, toPt.lng);
      if (directKm < 0.25) return null;
      const routes = await loadKrBusRoutesCovering([fromPt, toPt]);
      if (!routes.length) return null;

      const maxWalkKm = Math.min(0.85, Math.max(0.45, directKm * 0.42));
      let best = null;
      for (const r of routes) {
        const dirs = Array.isArray(r.dirs) ? r.dirs : [];
        for (const dir of dirs) {
          const rawStops = Array.isArray(dir.stops) ? dir.stops : [];
          if (rawStops.length < 4) continue;
          let bestA = null;
          let bestB = null;
          // 출발지 근처 승차 정류장 후보와 그 이후 하차 정류장 후보 탐색
          for (let i = 0; i < rawStops.length - 1; i++) {
            const s = rawStops[i];
            const dA = haversineKm(fromPt.lat, fromPt.lng, s[1], s[2]);
            if (dA > maxWalkKm) continue;
            if (!bestA || dA < bestA.d) bestA = { idx: i, d: dA };
          }
          if (!bestA) continue;
          for (let j = bestA.idx + 1; j < rawStops.length; j++) {
            const s = rawStops[j];
            const dB = haversineKm(toPt.lat, toPt.lng, s[1], s[2]);
            if (dB > maxWalkKm) continue;
            if (!bestB || dB < bestB.d) bestB = { idx: j, d: dB };
          }
          if (!bestB || bestB.idx <= bestA.idx) continue;
          if (bestA.d + bestB.d >= directKm * 0.88) continue;
          // 정류장 간 실제 주행 거리 합산으로 외곽 대우회(예: 43km 우회) 노선 제외
          let stopPathKm = 0;
          for (let k = bestA.idx + 1; k <= bestB.idx; k++) {
            stopPathKm += haversineKm(rawStops[k - 1][1], rawStops[k - 1][2], rawStops[k][1], rawStops[k][2]);
          }
          if (stopPathKm > Math.max(directKm * 2.4 + 1.5, 4.0)) continue;
          const hops = bestB.idx - bestA.idx;
          const score = bestA.d * 2.2 + bestB.d * 2.2 + stopPathKm * 0.45 + hops * 0.04;
          if (!best || score < best.score) {
            best = { r, dir, iA: bestA.idx, iB: bestB.idx, dA: bestA.d, dB: bestB.d, hops, stopPathKm, score };
          }
        }
      }
      if (!best) return null;

      const parseStop = (s) => ({
        name: s[3] ? `${s[0]}(${s[3]})` : s[0],
        lat: s[1],
        lng: s[2],
        ars: s[3] || ""
      });
      const fullStops = best.dir.stops.map(parseStop);
      const rideStops = fullStops.slice(best.iA, best.iB + 1);
      const fromStop = fullStops[best.iA];
      const toStop = fullStops[best.iB];
      const fullGeom = Array.isArray(best.dir.geom) && best.dir.geom.length >= 2
        ? best.dir.geom.map((xy) => ({ lng: xy[0], lat: xy[1] }))
        : fullStops.map((s) => ({ lat: s.lat, lng: s.lng }));
      const denom = Math.max(1, fullStops.length - 1);
      const rideGeom = sliceGeomBetweenStops(fullGeom, rideStops, best.iA / denom, best.iB / denom);

      // 실제 도로 이동 거리 계산
      let rideKm = 0;
      for (let i = 1; i < rideGeom.length; i++) {
        rideKm += haversineKm(rideGeom[i - 1].lat, rideGeom[i - 1].lng, rideGeom[i].lat, rideGeom[i].lng);
      }
      const noLabel = /번$/.test(String(best.r.no)) ? String(best.r.no) : `${best.r.no}번`;

      return {
        routeId: best.r.id,
        routeNo: noLabel,
        routeType: best.r.type || "일반버스",
        startName: best.r.start || fullStops[0].name,
        endName: best.r.end || fullStops[fullStops.length - 1].name,
        fromStop: { ...fromStop, distanceKm: Number(best.dA.toFixed(2)) },
        toStop: { ...toStop, distanceKm: Number(best.dB.toFixed(2)) },
        walkFromKm: Number(best.dA.toFixed(2)),
        walkToKm: Number(best.dB.toFixed(2)),
        rideKm: Number(Math.max(0.2, rideKm).toFixed(2)),
        stopsCount: Math.max(1, best.hops),
        ridePts: rideGeom,
        rideStops,
        fullRoutePts: fullGeom,
        fullRouteStops: fullStops
      };
    } catch (_) {
      return null;
    }
  }

  async function findNearestKrLocalBusStop(lat, lng) {
    if (typeof lat !== "number" || typeof lng !== "number") return null;
    try {
      const idx = await loadTransitRelFile("kr", "bus/stops/index.json");
      if (!idx || !Array.isArray(idx.cities)) return null;
      const candidates = idx.cities
        .filter((c) => Array.isArray(c.bbox) && c.bbox.length === 4 &&
          lng >= c.bbox[0] - 0.02 && lng <= c.bbox[2] + 0.02 &&
          lat >= c.bbox[1] - 0.02 && lat <= c.bbox[3] + 0.02)
        .sort((a, b) => (b.count || 0) - (a.count || 0))
        .slice(0, 3);
      if (!candidates.length) return null;
      const docs = await Promise.all(candidates.map((c) => loadTransitRelFile("kr", c.file).then((doc) => ({ city: c, doc }))));
      let best = null;
      for (const { city, doc } of docs) {
        if (!doc || !Array.isArray(doc.stops)) continue;
        for (const row of doc.stops) {
          const sName = String(row[1] || "");
          if (/^\(가상\)|미정차/.test(sName)) continue;
          const sLat = row[2];
          const sLng = row[3];
          if (typeof sLat !== "number" || typeof sLng !== "number") continue;
          if (Math.abs(sLat - lat) > 0.025 || Math.abs(sLng - lng) > 0.025) continue;
          const km = haversineKm(lat, lng, sLat, sLng);
          if (!best || km < best.km - 0.02 || (Math.abs(km - best.km) <= 0.02 && (city.count || 0) > best.cityCount)) {
            best = {
              name: sName,
              ars: row[4] || "",
              lat: sLat,
              lng: sLng,
              km,
              region: city.name,
              cityCount: city.count || 0
            };
          }
        }
      }
      if (!best || best.km > 2.5) return null;
      return {
        name: best.ars ? `${best.name}(${best.ars})` : best.name,
        region: best.region,
        lat: best.lat,
        lng: best.lng,
        ars: best.ars,
        distanceKm: Number(best.km.toFixed(2)),
        accessNote: formatAccessNote(best.km)
      };
    } catch (_) {
      return null;
    }
  }

  /**
   * 목적지 ↔ 승차/하차 터미널(역 · 공항) 사이의 연계 이동(First/Last-Mile) 후보를 생성한다.
   * - 지하철역 · 시내버스 정류장이 유리하게 존재하면 대중교통(지하철 우선 → 시내버스)을 추천하고,
   * - 택시도 항상 함께 제공해 사용자가 원클릭으로 택시로 전환할 수 있게 한다.
   */
  async function buildAccessLeg(role, fromPt, toPt, cc) {
    if (!fromPt || !toPt || typeof fromPt.lat !== "number" || typeof fromPt.lng !== "number" || typeof toPt.lat !== "number" || typeof toPt.lng !== "number") {
      return null;
    }
    const distKm = haversineKm(fromPt.lat, fromPt.lng, toPt.lat, toPt.lng);
    if (distKm < 0.12) return null;

    const options = [];
    const walkMin = Math.max(2, Math.round(distKm * 14));
    const driveKm = Math.max(0.5, distKm * 1.28);
    const taxiMin = Math.max(4, Math.round((driveKm / (driveKm > 10 ? 36 : 26)) * 60 + 3));
    const taxiFare = cc === "kr" ? Math.round((4800 + Math.max(0, driveKm - 1.6) * 1150) / 100) * 100 : undefined;

    const [subConn, realBus, busA, busB] = await Promise.all([
      distKm >= 0.7 ? findSubwayConnection(fromPt, toPt, cc) : Promise.resolve(null),
      distKm >= 0.5 && cc === "kr" ? findKrLocalBusRoute(fromPt, toPt) : Promise.resolve(null),
      distKm >= 0.6 && cc === "kr" ? findNearestKrLocalBusStop(fromPt.lat, fromPt.lng) : Promise.resolve(null),
      distKm >= 0.6 && cc === "kr" ? findNearestKrLocalBusStop(toPt.lat, toPt.lng) : Promise.resolve(null)
    ]);

    if (subConn && subConn.totalMin < walkMin) {
      options.push({
        mode: "subway",
        label: `지하철 (${subConn.linePathStr})`,
        vehicleLabel: subConn.vehicleLabel,
        min: subConn.totalMin,
        rideMin: subConn.rideMin,
        stopsCount: subConn.stopsCount,
        walkFromMin: subConn.fromStation.walkMin,
        walkFromKm: subConn.fromStation.walkKm,
        walkToMin: subConn.toStation.walkMin,
        walkToKm: subConn.toStation.walkKm,
        fare: subConn.fare,
        distanceKm: Number(distKm.toFixed(2)),
        lineColor: subConn.lineColor,
        fromStop: { name: subConn.fromStation.name, lat: subConn.fromStation.lat, lng: subConn.fromStation.lng, line: subConn.fromStation.line },
        toStop: { name: subConn.toStation.name, lat: subConn.toStation.lat, lng: subConn.toStation.lng, line: subConn.toStation.line },
        subwayLegs: subConn.subwayLegs,
        transferStation: subConn.transferStations.length ? subConn.transferStations.join("·") : undefined,
        headwayText: subConn.headwayText,
        note: subConn.note
      });
    }

    if (realBus) {
      const wA = Math.max(1, Math.round(realBus.walkFromKm * 14));
      const wB = Math.max(1, Math.round(realBus.walkToKm * 14));
      // 시내버스 평균 표정속도(약 21km/h, 정차 포함) 기반 현실 소요시간 산정 (정거장 가중치 이중 가산 방지)
      const rideMin = Math.max(3, Math.round((realBus.rideKm / 21) * 60 + Math.min(6, realBus.stopsCount * 0.25)));
      const busMin = wA + 4 + rideMin + wB;
      if (busMin < walkMin + 10) {
        options.push({
          mode: "bus",
          label: `버스 ${realBus.routeNo} (${cleanStopName(realBus.fromStop.name)} → ${cleanStopName(realBus.toStop.name)})`,
          vehicleLabel: `버스 ${realBus.routeNo}`,
          routeNo: realBus.routeNo,
          routeStart: realBus.startName,
          routeEnd: realBus.endName,
          min: busMin,
          rideMin,
          stopsCount: realBus.stopsCount,
          walkFromMin: wA,
          walkFromKm: realBus.walkFromKm,
          walkToMin: wB,
          walkToKm: realBus.walkToKm,
          fare: 1550,
          distanceKm: Number(distKm.toFixed(2)),
          lineColor: "#0284c7",
          fromStop: { name: realBus.fromStop.name, lat: realBus.fromStop.lat, lng: realBus.fromStop.lng, ars: realBus.fromStop.ars },
          toStop: { name: realBus.toStop.name, lat: realBus.toStop.lat, lng: realBus.toStop.lng, ars: realBus.toStop.ars },
          ridePts: realBus.ridePts,
          rideStops: realBus.rideStops,
          fullRoutePts: realBus.fullRoutePts,
          fullRouteStops: realBus.fullRouteStops,
          headwayText: `${realBus.startName} ↔ ${realBus.endName} (전체 ${realBus.fullRouteStops.length}정거장)`,
          note: `${realBus.fromStop.name}(도보 ${formatMinutes(wA)}) ${realBus.routeNo} 승차 → ${realBus.toStop.name}(도보 ${formatMinutes(wB)}) 하차`
        });
      }
    } else if (
      busA && busB &&
      busA.distanceKm <= 1.2 && busB.distanceKm <= 1.2 &&
      cleanStopName(busA.name) !== cleanStopName(busB.name) &&
      (busA.distanceKm + busB.distanceKm) < distKm * 0.8
    ) {
      const wA = Math.max(1, Math.round(busA.distanceKm * 14));
      const wB = Math.max(1, Math.round(busB.distanceKm * 14));
      const busRideKm = haversineKm(busA.lat, busA.lng, busB.lat, busB.lng);
      const corridor = await buildKrLocalBusCorridor(busA, busB);
      const rideMin = Math.max(3, Math.round(((busRideKm * 1.25) / 21) * 60));
      const stopsCount = (corridor && corridor.stopsCount) || Math.max(1, Math.round(busRideKm / 0.55));
      const busMin = wA + 5 + rideMin + wB;
      if (busMin < walkMin + 4) {
        options.push({
          mode: "bus",
          label: `시내버스 (${cleanStopName(busA.name)} → ${cleanStopName(busB.name)})`,
          vehicleLabel: "시내버스",
          min: busMin,
          rideMin,
          stopsCount,
          walkFromMin: wA,
          walkFromKm: busA.distanceKm,
          walkToMin: wB,
          walkToKm: busB.distanceKm,
          fare: 1550,
          distanceKm: Number(distKm.toFixed(2)),
          lineColor: "#0284c7",
          fromStop: { name: busA.name, lat: busA.lat, lng: busA.lng, ars: busA.ars },
          toStop: { name: busB.name, lat: busB.lat, lng: busB.lng, ars: busB.ars },
          ridePts: corridor ? corridor.ridePts : undefined,
          fullRoutePts: corridor ? corridor.fullRoutePts : undefined,
          fullRouteStops: corridor ? corridor.fullRouteStops : undefined,
          headwayText: "실시간 시내버스 도착 확인",
          note: `${busA.name}(도보 ${wA}분) 승차 → ${busB.name}(도보 ${wB}분) 하차`
        });
      }
    }

    if (distKm >= 0.45) {
      options.push({
        mode: "taxi",
        label: "택시",
        vehicleLabel: "택시",
        min: taxiMin,
        fare: taxiFare,
        distanceKm: Number(driveKm.toFixed(2)),
        lineColor: "#d97706",
        note: `${fromPt.name} → ${toPt.name} · 약 ${formatMinutes(taxiMin)}${taxiFare ? ` · 예상 ${taxiFare.toLocaleString()}원` : ""}`
      });
    }

    if (distKm <= 2.2) {
      const distText = distKm < 1 ? `${Math.round(distKm * 1000)}m` : `${distKm.toFixed(1)}km`;
      options.push({
        mode: "walk",
        label: "도보",
        vehicleLabel: "도보",
        min: walkMin,
        fare: 0,
        distanceKm: Number(distKm.toFixed(2)),
        lineColor: "#64748b",
        note: `도보 약 ${formatMinutes(walkMin)} (${distText})`
      });
    }

    if (!options.length) return null;

    // 최적 추천 선택: 가까운 거리는 도보, 중·장거리는 지하철/시내버스 우선, 택시가 압도적으로 유리하면 택시 추천
    const subOpt = options.find((o) => o.mode === "subway");
    const busOpt = options.find((o) => o.mode === "bus");
    const taxiOpt = options.find((o) => o.mode === "taxi");
    const walkOpt = options.find((o) => o.mode === "walk");

    let recMode = options[0].mode;
    if (distKm <= 0.65 && walkOpt) {
      recMode = "walk";
    } else if (subOpt && (!taxiOpt || subOpt.min <= taxiOpt.min * 2.5)) {
      recMode = "subway";
    } else if (busOpt && distKm <= 16) {
      // 직통 시내버스(정류장 도보 ≤ 500m)가 있으면 대중교통을 기본 추천하고, 택시 대비 압도적으로 느린 경우에만 택시 우선
      const hasDirectBus = Boolean(busOpt.routeNo && (busOpt.walkFromKm || 0) <= 0.5 && (busOpt.walkToKm || 0) <= 0.5);
      const preferTaxi = taxiOpt && distKm >= 4 && (
        hasDirectBus
          ? (busOpt.min >= taxiOpt.min * 3.0 && (busOpt.min - taxiOpt.min) >= 25)
          : (busOpt.min >= taxiOpt.min * 2.4 && (busOpt.min - taxiOpt.min) >= 18)
      );
      recMode = preferTaxi ? "taxi" : "bus";
    } else if (taxiOpt) {
      recMode = "taxi";
    }

    options.forEach((o) => { o.recommended = o.mode === recMode; });
    const rank = { subway: 1, bus: 2, taxi: 3, walk: 4 };
    options.sort((a, b) => Number(!!b.recommended) - Number(!!a.recommended) || (rank[a.mode] || 9) - (rank[b.mode] || 9));

    return {
      role,
      fromName: fromPt.name,
      toName: toPt.name,
      fromLat: fromPt.lat,
      fromLng: fromPt.lng,
      toLat: toPt.lat,
      toLng: toPt.lng,
      distanceKm: Number(distKm.toFixed(2)),
      selectedMode: recMode,
      options
    };
  }

  function selectedAccessOption(leg) {
    if (!leg || !Array.isArray(leg.options) || !leg.options.length) return null;
    return leg.options.find((o) => o.mode === leg.selectedMode) || leg.options[0];
  }

  function recalcMoveWithAccess(target, role, nextMode) {
    if (!target || !target.info) return target;
    const info = {
      ...target.info,
      accessFrom: target.info.accessFrom ? { ...target.info.accessFrom } : undefined,
      accessTo: target.info.accessTo ? { ...target.info.accessTo } : undefined
    };
    if (role === "access" && info.accessFrom && nextMode) {
      if (info.accessFrom.options.some((o) => o.mode === nextMode)) {
        info.accessFrom.selectedMode = nextMode;
      }
    }
    if (role === "egress" && info.accessTo && nextMode) {
      if (info.accessTo.options.some((o) => o.mode === nextMode)) {
        info.accessTo.selectedMode = nextMode;
      }
    }

    const fromOpt = selectedAccessOption(info.accessFrom);
    const toOpt = selectedAccessOption(info.accessTo);
    const accessMin = (fromOpt ? fromOpt.min : 0) + (toOpt ? toOpt.min : 0);
    const mainMin = info.mainMin || target.min || 0;
    const totalMin = Math.max(1, mainMin + accessMin);

    const accessParts = [];
    if (fromOpt) accessParts.push(`승차지 ${ACCESS_MODE_LABELS[fromOpt.mode] || fromOpt.label} ${formatMinutes(fromOpt.min)}`);
    if (toOpt) accessParts.push(`도착지 ${ACCESS_MODE_LABELS[toOpt.mode] || toOpt.label} ${formatMinutes(toOpt.min)}`);
    if (accessParts.length) {
      info.durationText = `총 ${formatMinutes(totalMin)} (본선 ${formatMinutes(mainMin)} + ${accessParts.join(" · ")})`;
    } else if (info.mainMin) {
      info.durationText = formatMinutes(mainMin);
    }

    const next = { ...target, min: totalMin, info };
    return next;
  }

  function applyDepartureToMove(target, dep) {
    if (!target || !target.info || !dep) return target;
    const vLabel = deriveVehicleLabelFromDep(target.mode, target.info.serviceKind, dep);
    const info = {
      ...target.info,
      selectedDeparture: { ...dep },
      vehicleLabel: vLabel || target.info.vehicleLabel
    };
    return { ...target, info };
  }

  function applyVehicleLabelToMove(target, rawText) {
    if (!target || !target.info) return target;
    const cleaned = String(rawText || "").trim();
    const info = {
      ...target.info,
      vehicleLabel: cleaned || target.info.vehicleLabel
    };
    return { ...target, info };
  }

  function attachAccessToRec(rec, accessFrom, accessTo) {
    if (!rec || !rec.info) return rec;
    rec.info.mainMin = rec.min;
    if (accessFrom) rec.info.accessFrom = accessFrom;
    if (accessTo) rec.info.accessTo = accessTo;
    const updated = recalcMoveWithAccess(rec, null, null);
    const extraTags = [];
    const af = selectedAccessOption(accessFrom);
    const at = selectedAccessOption(accessTo);
    if (af) extraTags.push(`승차연계 ${af.vehicleLabel || ACCESS_MODE_LABELS[af.mode]}(${formatMinutes(af.min)})`);
    if (at) extraTags.push(`하차연계 ${at.vehicleLabel || ACCESS_MODE_LABELS[at.mode]}(${formatMinutes(at.min)})`);
    if (extraTags.length) {
      updated.detail = [updated.detail, extraTags.join(" · ")].filter(Boolean).join(" · ");
    }
    return updated;
  }

  function inferCountry(stop, fallbackCC) {
    if (stop && stop.country) return String(stop.country).toLowerCase();
    if (fallbackCC) return String(fallbackCC).toLowerCase();
    if (!stop || typeof stop.lat !== "number" || typeof stop.lng !== "number") return "kr";
    const { lat, lng } = stop;
    if (lat >= 32.8 && lat <= 38.9 && lng >= 124.2 && lng <= 132.1) return "kr";
    if (lat >= 24.0 && lat <= 46.0 && lng >= 122.5 && lng <= 146.5) return "jp";
    if (lat >= 21.8 && lat <= 25.5 && lng >= 119.3 && lng <= 122.1) return "tw";
    if (lat >= 5.5 && lat <= 20.6 && lng >= 97.3 && lng <= 105.7) return "th";
    return "world";
  }

  function nearestItems(list, lat, lng, limit, filterFn) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const item of list) {
      if (typeof item.lat !== "number" || typeof item.lng !== "number") continue;
      if (filterFn && !filterFn(item)) continue;
      out.push({ item, km: haversineKm(lat, lng, item.lat, item.lng) });
    }
    return out.sort((a, b) => a.km - b.km).slice(0, limit);
  }

  function toStopInfo(item, km, extra) {
    if (!item) return undefined;
    return {
      name: item.nameKo || item.name,
      region: item.cityName || item.region || "",
      lat: typeof item.lat === "number" ? item.lat : undefined,
      lng: typeof item.lng === "number" ? item.lng : undefined,
      distanceKm: typeof km === "number" ? Number(km.toFixed(2)) : undefined,
      accessNote: typeof km === "number" ? formatAccessNote(km) : "",
      ...(extra || {})
    };
  }

  function formatFares(faresObj) {
    if (!faresObj || typeof faresObj !== "object") return { minFare: null, text: "", grades: [] };
    const entries = Object.entries(faresObj).filter(([, v]) => typeof v === "number");
    if (!entries.length) return { minFare: null, text: "", grades: [] };
    entries.sort((a, b) => a[1] - b[1]);
    return {
      minFare: entries[0][1],
      grades: entries.map(([k]) => k),
      text: entries.map(([k, v]) => `${k} ${v.toLocaleString()}원`).join(" · ")
    };
  }

  // ---------- OSRM 실제 도로/보행망 라우팅 (driving · foot) + 섬/우회 차단 가드 + Douglas-Peucker 압축 ----------
  const osrmRouteCache = new Map();
  const SHIP_KEYWORD_RE = /유람선|여객선|페리|크루즈|선박|뱃길|ferry|boat|cruise|ship/i;

  function isShipMove(mv) {
    if (!mv) return false;
    if (mv.mode === "ship") return true;
    const text = `${mv.by || ""} ${mv.detail || ""} ${(mv.info && (mv.info.serviceKind || mv.info.lineName || mv.info.vehicleLabel)) || ""}`;
    return SHIP_KEYWORD_RE.test(text);
  }

  function simplifyLatLngs(pts, epsDeg = 0.00018) {
    if (!Array.isArray(pts) || pts.length <= 2) return pts || [];
    const perpDist = (p, a, b) => {
      const dx = b[1] - a[1];
      const dy = b[0] - a[0];
      const lenSq = dx * dx + dy * dy;
      if (lenSq < 1e-12) return Math.hypot(p[0] - a[0], p[1] - a[1]);
      const t = Math.max(0, Math.min(1, ((p[1] - a[1]) * dx + (p[0] - a[0]) * dy) / lenSq));
      return Math.hypot(p[0] - (a[0] + t * dy), p[1] - (a[1] + t * dx));
    };
    const keep = new Uint8Array(pts.length);
    keep[0] = 1;
    keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [s, e] = stack.pop();
      let maxD = 0;
      let idx = -1;
      for (let i = s + 1; i < e; i++) {
        const d = perpDist(pts[i], pts[s], pts[e]);
        if (d > maxD) { maxD = d; idx = i; }
      }
      if (maxD > epsDeg && idx > 0) {
        keep[idx] = 1;
        stack.push([s, idx], [idx, e]);
      }
    }
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      if (keep[i]) out.push([Number(pts[i][0].toFixed(5)), Number(pts[i][1].toFixed(5))]);
    }
    return out;
  }

  /**
   * OSRM 공개 라우팅 (driving / foot).
   * 표준 가드: 출발/도착 스냅 거리 > 1.5km 또는 직선 ≥ 1.5km에서 우회 배율 > 3배이면 차도/보행로 없는 섬·해상 우회로 판단해 null 반환.
   */
  async function fetchOsrmRoute(from, to, profile = "driving") {
    if (!from || !to || typeof from.lat !== "number" || typeof to.lat !== "number") return null;
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
    const prof = profile === "foot" ? "foot" : "driving";
    const key = `${prof}:${from.lat.toFixed(4)},${from.lng.toFixed(4)}->${to.lat.toFixed(4)},${to.lng.toFixed(4)}`;
    if (osrmRouteCache.has(key)) return osrmRouteCache.get(key);

    const directKm = haversineKm(from.lat, from.lng, to.lat, to.lng);
    if (directKm < 0.03) return null;
    const url = `https://router.project-osrm.org/route/v1/${prof}/${from.lng.toFixed(5)},${from.lat.toFixed(5)};${to.lng.toFixed(5)},${to.lat.toFixed(5)}?overview=full&geometries=geojson&alternatives=true`;
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
    try {
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) { osrmRouteCache.set(key, null); return null; }
      const data = await res.json();
      if (!data || data.code !== "Ok" || !Array.isArray(data.routes) || !data.routes.length) {
        osrmRouteCache.set(key, null);
        return null;
      }
      const wps = Array.isArray(data.waypoints) ? data.waypoints : [];
      if (wps.length >= 2) {
        const snapFromM = Number(wps[0].distance) || 0;
        const snapToM = Number(wps[wps.length - 1].distance) || 0;
        if (snapFromM > 1500 || snapToM > 1500) {
          osrmRouteCache.set(key, null);
          return null;
        }
      }
      const valid = [];
      for (const r of data.routes.slice(0, 2)) {
        const distKm = (Number(r.distance) || 0) / 1000;
        const min = Math.max(1, Math.round((Number(r.duration) || 0) / 60));
        if (directKm >= 1.5 && distKm / directKm > 3.0) continue;
        const coords = r.geometry && Array.isArray(r.geometry.coordinates) ? r.geometry.coordinates : [];
        if (coords.length < 2) continue;
        const rawLatLngs = coords.map((c) => [c[1], c[0]]);
        const eps = prof === "foot" ? 0.00008 : 0.00018;
        const roadPts = simplifyLatLngs(rawLatLngs, eps);
        valid.push({ distKm, min, roadPts });
      }
      const result = valid.length ? valid : null;
      osrmRouteCache.set(key, result);
      return result;
    } catch (_) {
      osrmRouteCache.set(key, null);
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function recommendWalk(from, to, directKm, cc) {
    const routeUrl = cc === "kr" ? kakaoRouteUrl(from, to) : googleTransitUrl(from, to);
    const board = { name: from.name, lat: from.lat, lng: from.lng, accessNote: "출발지" };
    const alight = { name: to.name, lat: to.lat, lng: to.lng, accessNote: "도착지" };
    const osrm = directKm <= 25 ? await fetchOsrmRoute(from, to, "foot") : null;
    const primary = osrm && osrm[0];
    const walkKm = primary ? primary.distKm : Math.max(0.1, directKm * 1.24);
    const walkMin = primary ? Math.max(2, Math.round((walkKm / 4.2) * 60)) : Math.max(2, Math.round((walkKm / 4.2) * 60));
    const distLabel = walkKm < 1 ? `${Math.round(walkKm * 1000)}m` : `${walkKm.toFixed(1)}km`;
    const out = [
      {
        id: "walk-osrm",
        mode: "walk",
        title: primary ? `도보 추천 경로 (${distLabel})` : `도보 이동 (${distLabel})`,
        summary: `도보 (${distLabel})`,
        detail: `${from.name} → ${to.name} · 예상 ${formatMinutes(walkMin)}${primary ? " · 실제 보행로" : ""}`,
        min: walkMin,
        info: {
          serviceKind: "도보",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: "도보",
          mainMin: walkMin,
          board,
          alight,
          roadPts: primary ? primary.roadPts : undefined,
          durationText: `예상 ${formatMinutes(walkMin)} (${distLabel})`,
          fareText: "무료",
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 도보 길찾기" : "구글 지도 도보 길찾기"
        }
      }
    ];
    if (osrm && osrm[1]) {
      const altKm = osrm[1].distKm;
      const altMin = Math.max(2, Math.round((altKm / 4.2) * 60));
      const altDist = altKm < 1 ? `${Math.round(altKm * 1000)}m` : `${altKm.toFixed(1)}km`;
      out.push({
        id: "walk-alt",
        mode: "walk",
        title: `도보 대안 경로 (${altDist})`,
        summary: `도보 · 대안 (${altDist})`,
        detail: `${from.name} → ${to.name} · 예상 ${formatMinutes(altMin)} · 실제 보행로`,
        min: altMin,
        info: {
          serviceKind: "도보 (대안)",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: "도보",
          mainMin: altMin,
          board,
          alight,
          roadPts: osrm[1].roadPts,
          durationText: `예상 ${formatMinutes(altMin)} (${altDist})`,
          fareText: "무료",
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 도보 길찾기" : "구글 지도 도보 길찾기"
        }
      });
    }
    return out;
  }

  async function recommendShip(from, to, directKm, cc) {
    const routeUrl = cc === "kr" ? kakaoRouteUrl(from, to) : googleTransitUrl(from, to);
    const board = { name: from.name, lat: from.lat, lng: from.lng, accessNote: "출발 선착장 · 항구" };
    const alight = { name: to.name, lat: to.lat, lng: to.lng, accessNote: "도착 선착장 · 항구" };
    const seaKm = Math.max(0.5, directKm * 1.08);
    const ferryMin = Math.max(10, Math.round((seaKm / 26) * 60 + 8));
    const fastMin = Math.max(8, Math.round((seaKm / 42) * 60 + 6));
    return [
      {
        id: "ship-ferry",
        mode: "ship",
        title: `여객선 · 유람선 (${seaKm.toFixed(1)}km)`,
        summary: `선박 · 여객선 (${seaKm.toFixed(1)}km)`,
        detail: `${from.name} → ${to.name} · 해상 약 ${formatMinutes(ferryMin)}`,
        min: ferryMin,
        info: {
          serviceKind: "선박 · 여객선",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: "여객선",
          mainMin: ferryMin,
          board,
          alight,
          durationText: `예상 ${formatMinutes(ferryMin)} (해상 ${seaKm.toFixed(1)}km)`,
          fareText: "선사별 운임 상이",
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 경로 확인" : "구글 지도 경로 확인"
        }
      },
      {
        id: "ship-fast",
        mode: "ship",
        title: `쾌속선 · 고속 페리 (${seaKm.toFixed(1)}km)`,
        summary: `선박 · 쾌속선 (${seaKm.toFixed(1)}km)`,
        detail: `${from.name} → ${to.name} · 해상 약 ${formatMinutes(fastMin)}`,
        min: fastMin,
        info: {
          serviceKind: "선박 · 쾌속선",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: "쾌속선",
          mainMin: fastMin,
          board,
          alight,
          durationText: `예상 ${formatMinutes(fastMin)} (해상 ${seaKm.toFixed(1)}km)`,
          fareText: "선사별 운임 상이",
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 경로 확인" : "구글 지도 경로 확인"
        }
      }
    ];
  }

  async function recommendCar(from, to, directKm, roadKm, cc) {
    const osrm = await fetchOsrmRoute(from, to, "driving");
    const primary = osrm && osrm[0];
    const alt = osrm && osrm[1];
    const driveKm = primary ? primary.distKm : (roadKm && roadKm > 0 ? roadKm : Math.max(0.8, directKm * 1.28));
    const fastMin = primary ? Math.max(5, primary.min) : Math.max(8, Math.round((driveKm / (driveKm > 35 ? 72 : 42)) * 60 + 6));
    const freeKm = alt ? alt.distKm : driveKm * 1.08;
    const freeMin = alt ? Math.max(6, alt.min) : Math.max(10, Math.round((freeKm / (freeKm > 35 ? 52 : 34)) * 60 + 7));
    const routeUrl = cc === "kr" ? kakaoRouteUrl(from, to) : googleTransitUrl(from, to);
    const board = { name: from.name, lat: from.lat, lng: from.lng, accessNote: "출발지" };
    const alight = { name: to.name, lat: to.lat, lng: to.lng, accessNote: "도착지" };
    const out = [
      {
        id: "car-fast",
        mode: "car",
        title: driveKm >= 15 ? `고속도로 · 최단 추천 (${driveKm.toFixed(1)}km)` : `자차 빠른 길 (${driveKm.toFixed(1)}km)`,
        summary: driveKm >= 15 ? `자차 · 고속도로 (${driveKm.toFixed(1)}km)` : `자차 (${driveKm.toFixed(1)}km)`,
        detail: `${from.name} → ${to.name} · 예상 ${formatMinutes(fastMin)}${primary ? " · 실제 도로" : ""}${driveKm >= 15 ? " · 유료도로 포함" : ""}`,
        min: fastMin,
        info: {
          serviceKind: "자차 (빠른 길)",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: driveKm >= 15 ? "자차 · 고속도로" : "자차",
          mainMin: fastMin,
          board,
          alight,
          roadPts: primary ? primary.roadPts : undefined,
          durationText: `예상 ${formatMinutes(fastMin)} (${driveKm.toFixed(1)}km)`,
          fareText: driveKm >= 15 ? "유료도로 통행료 발생 가능" : "통행료 없음",
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 길찾기 열기" : "구글 지도 길찾기 열기"
        }
      },
      {
        id: "car-free",
        mode: "car",
        title: alt ? `자차 대안 도로 (${freeKm.toFixed(1)}km)` : `국도 · 무료도로 (${freeKm.toFixed(1)}km)`,
        summary: alt ? `자차 · 대안 (${freeKm.toFixed(1)}km)` : `자차 · 국도/무료 (${freeKm.toFixed(1)}km)`,
        detail: `${from.name} → ${to.name} · 예상 ${formatMinutes(freeMin)}${alt ? " · 실제 도로" : " · 통행료 무료"}`,
        min: freeMin,
        info: {
          serviceKind: alt ? "자차 (대안 도로)" : "자차 (무료도로)",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: alt ? "자차 · 대안" : "자차 · 무료도로",
          mainMin: freeMin,
          board,
          alight,
          roadPts: alt ? alt.roadPts : (primary ? primary.roadPts : undefined),
          durationText: `예상 ${formatMinutes(freeMin)} (${freeKm.toFixed(1)}km)`,
          fareText: "통행료 무료",
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 길찾기 열기" : "구글 지도 길찾기 열기"
        }
      }
    ];
    if (driveKm <= 45) {
      const taxiMin = Math.max(5, Math.round(fastMin * 0.95));
      const estTaxiFare = Math.round((4800 + Math.max(0, driveKm - 1.6) * 1150) / 100) * 100;
      out.push({
        id: "car-taxi",
        mode: "car",
        title: `택시 · 호출 이동 (${driveKm.toFixed(1)}km)`,
        summary: `택시 (${driveKm.toFixed(1)}km)`,
        detail: `${from.name} → ${to.name} · 예상 ${formatMinutes(taxiMin)} · 약 ${estTaxiFare.toLocaleString()}원`,
        min: taxiMin,
        info: {
          serviceKind: "택시",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: "택시",
          lineColor: "#d97706",
          mainMin: taxiMin,
          board,
          alight,
          roadPts: primary ? primary.roadPts : undefined,
          durationText: `예상 ${formatMinutes(taxiMin)} (${driveKm.toFixed(1)}km)`,
          fareText: `예상 약 ${estTaxiFare.toLocaleString()}원`,
          hasTimetable: false,
          lookupUrl: routeUrl,
          lookupLabel: cc === "kr" ? "카카오맵 경로 확인" : "구글 지도 경로 확인"
        }
      });
    }
    return out;
  }

  async function recommendBus(from, to, directKm, cc) {
    const out = [];
    const refTime = extractRefTime(from);
    const dirUrl = cc === "kr" ? kakaoRouteUrl(from, to) : googleTransitUrl(from, to);

    // 0) 두 지점 모두 같은 도시철도권이면 도시철도 직통/환승 경로를 추천 후보에 포함
    const directSubway = await findSubwayConnection(from, to, cc);
    if (directSubway) {
      const [subAccessFrom, subAccessTo] = await Promise.all([
        buildAccessLeg("access", from, directSubway.fromStation, cc),
        buildAccessLeg("egress", directSubway.toStation, to, cc)
      ]);
      const subRec = {
        id: "bus-subway",
        mode: "bus",
        title: `도시철도 · ${directSubway.linePathStr} (${directSubway.fromStation.name} → ${directSubway.toStation.name})`,
        summary: `지하철 (${directSubway.vehicleLabel})`,
        detail: `${directSubway.stopsCount}정거장${directSubway.transferStations.length ? ` · ${directSubway.transferStations.join("·")} 환승` : ""} · ${directSubway.headwayText}${directSubway.fare ? ` · ${directSubway.fare.toLocaleString()}원` : ""}`,
        min: directSubway.rideMin + 3,
        fare: directSubway.fare,
        info: {
          serviceKind: "도시철도 · 지하철",
          lineName: `${directSubway.linePathStr} (${directSubway.fromStation.name} → ${directSubway.toStation.name})`,
          vehicleLabel: directSubway.vehicleLabel,
          lineColor: directSubway.lineColor,
          subwayLegs: directSubway.subwayLegs,
          board: {
            name: directSubway.fromStation.name,
            lat: directSubway.fromStation.lat,
            lng: directSubway.fromStation.lng,
            distanceKm: directSubway.fromStation.walkKm,
            accessNote: formatAccessNote(directSubway.fromStation.walkKm)
          },
          alight: {
            name: directSubway.toStation.name,
            lat: directSubway.toStation.lat,
            lng: directSubway.toStation.lng,
            distanceKm: directSubway.toStation.walkKm,
            accessNote: formatAccessNote(directSubway.toStation.walkKm)
          },
          headwayText: directSubway.headwayText,
          fareText: directSubway.fare ? `교통카드 약 ${directSubway.fare.toLocaleString()}원` : "",
          durationText: `열차 약 ${formatMinutes(directSubway.rideMin)} (${directSubway.stopsCount}정거장)`,
          refTime,
          hasTimetable: false,
          lookupUrl: dirUrl,
          lookupLabel: cc === "kr" ? "카카오맵 지하철 실시간 도착" : "구글 지도 대중교통 길찾기",
          guidance: directSubway.note
        }
      };
      out.push(attachAccessToRec(subRec, subAccessFrom, subAccessTo));
    }

    if (TRANSIT_COUNTRIES.has(cc) && typeof from.lat === "number" && typeof to.lat === "number") {
      const [termDoc, intercityDoc] = await Promise.all([
        loadTransitFile(cc, "bus", "terminals"),
        cc === "kr" ? loadTransitFile("kr", "bus", "intercity") : Promise.resolve(null)
      ]);
      const terminals = (termDoc && termDoc.terminals) || [];
      const termFilter = (t) => cc !== "kr" || t.type !== "local" || Boolean(t.expressId || t.intercityId);
      const maxTermRadius = Math.max(9, Math.min(15, directKm * 0.36));
      const nearFromAll = nearestItems(terminals, from.lat, from.lng, 8, termFilter);
      const nearToAll = nearestItems(terminals, to.lat, to.lng, 8, termFilter);
      const nearFrom = nearFromAll.filter((x) => x.km <= maxTermRadius);
      const nearTo = nearToAll.filter((x) => x.km <= maxTermRadius);
      const nearFromMap = new Map(nearFrom.map((x) => [x.item.id, x]));
      const nearToMap = new Map(nearTo.map((x) => [x.item.id, x]));

      const buildIntercityOption = async (r, idx, fEntry, tEntry, isReverse) => {
        const kindLabel = r.kind === "express" ? "고속버스" : "시외버스";
        const fareInfo = formatFares(r.fares);
        const mins = r.minMin || Math.max(25, Math.round(((directKm * 1.25) / 58) * 60));
        const durText = r.maxMin && r.maxMin !== r.minMin
          ? `${formatMinutes(r.minMin)}~${formatMinutes(r.maxMin)}`
          : formatMinutes(mins);
        const deps = Array.isArray(r.departures)
          ? r.departures.map((d) => ({ dep: d[0], arr: d[1], label: d[2] || kindLabel, fare: d[3] }))
          : [];
        const headwayText = computeHeadway(deps, r.count, r.first, r.last);
        const nextPack = pickNextDepartures(deps, refTime, 4);
        const fromLabel = isReverse ? r.to : r.from;
        const toLabel = isReverse ? r.from : r.to;
        const nextPreview = nextPack.list.length
          ? `${nextPack.nextDay ? "익일 " : ""}${nextPack.list.slice(0, 3).map((d) => d.dep).join(" · ")}`
          : "";
        const lookupUrl = r.kind === "express" ? "https://www.kobus.co.kr/" : "https://www.bustago.or.kr/";
        const lookupLabel = r.kind === "express" ? "고속버스 예매·실시간 시간표 (코버스)" : "시외버스 예매·실시간 시간표 (버스타고)";

        const boardStop = toStopInfo(fEntry.item, fEntry.km, { code: fEntry.item.tagoName || "" });
        const alightStop = toStopInfo(tEntry.item, tEntry.km, { code: tEntry.item.tagoName || "" });
        const [accessFrom, accessTo] = await Promise.all([
          buildAccessLeg("access", from, boardStop, cc),
          buildAccessLeg("egress", alightStop, to, cc)
        ]);

        const firstDep = nextPack.list[0];
        const rec = {
          id: `bus-ic-${isReverse ? "rev-" : ""}${idx}`,
          mode: "bus",
          title: `${kindLabel} · ${fromLabel} → ${toLabel}`,
          summary: `${kindLabel} (${fromLabel}→${toLabel})`,
          detail: [
            headwayText,
            r.first && r.last ? `${r.first}~${r.last}` : "",
            fareInfo.minFare ? `${fareInfo.minFare.toLocaleString()}원~` : "",
            nextPreview ? (isReverse ? `왕복참고 ${nextPreview}` : `다음 ${nextPreview}`) : ""
          ].filter(Boolean).join(" · "),
          min: mins,
          fare: fareInfo.minFare || undefined,
          info: {
            serviceKind: kindLabel,
            lineName: `${fromLabel} → ${toLabel}`,
            vehicleLabel: firstDep && firstDep.dep ? `${kindLabel} ${firstDep.dep}` : kindLabel,
            grades: fareInfo.grades,
            board: boardStop,
            alight: alightStop,
            headwayText,
            serviceHours: r.first && r.last ? `첫차 ${r.first} · 막차 ${r.last}` : "",
            fareText: fareInfo.text,
            durationText: durText,
            refTime,
            isReverseRef: isReverse,
            hasTimetable: deps.length > 0,
            departures: deps,
            nextDepartures: nextPack.list,
            nextDay: nextPack.nextDay,
            selectedDeparture: firstDep ? { ...firstDep } : undefined,
            lookupUrl,
            lookupLabel,
            routeUrl: dirUrl,
            guidance: isReverse
              ? "상행(정방향) 시간표가 미수록되어 동일 구간의 역방향 왕복 시간표·배차·요금을 참고 표시합니다. 정확한 출발 시각은 버스타고에서 확인하세요."
              : ""
          }
        };
        return attachAccessToRec(rec, accessFrom, accessTo);
      };

      const icRecs = [];
      if (cc === "kr" && intercityDoc && Array.isArray(intercityDoc.routes)) {
        const pool = [];
        const seenPairs = new Set();
        for (const r of intercityDoc.routes) {
          const fe = nearFromMap.get(r.fromId);
          const te = nearToMap.get(r.toId);
          if (fe && te && fe.item.id !== te.item.id && (fe.km + te.km) < directKm * 0.65) {
            const pairKey = `${fe.item.id}>${te.item.id}`;
            seenPairs.add(pairKey);
            const score = (fe.km + te.km) * 4 + (r.minMin || 60) * 0.2 - Math.min(25, (r.count || 0) * 0.4);
            pool.push({ r, fe, te, isReverse: false, score });
          }
        }
        for (const r of intercityDoc.routes) {
          const fe = nearFromMap.get(r.toId);
          const te = nearToMap.get(r.fromId);
          if (fe && te && fe.item.id !== te.item.id && (fe.km + te.km) < directKm * 0.65) {
            const pairKey = `${fe.item.id}>${te.item.id}`;
            if (seenPairs.has(pairKey)) continue;
            seenPairs.add(pairKey);
            const score = (fe.km + te.km) * 4 + (r.minMin || 60) * 0.2 - Math.min(25, (r.count || 0) * 0.4) + 3;
            pool.push({ r, fe, te, isReverse: true, score });
          }
        }
        const topIc = pool.sort((a, b) => a.score - b.score).slice(0, 2);
        const built = await Promise.all(topIc.map((m, idx) => buildIntercityOption(m.r, idx, m.fe, m.te, m.isReverse)));
        icRecs.push(...built);
      }

      if (icRecs.length) {
        // 장거리 시외 구간은 시외버스를 최상단에 배치
        out.unshift(...icRecs);
      } else {
        const fBest = nearFrom[0];
        const tBest = nearTo[0];
        if (!directSubway && fBest && tBest && fBest.item.id !== tBest.item.id && directKm >= 12 && (fBest.km + tBest.km) < directKm * 0.85) {
          const fName = fBest.item.nameKo || fBest.item.name;
          const tName = tBest.item.nameKo || tBest.item.name;
          const mins = Math.max(25, Math.round(((directKm * 1.28) / 54) * 60 + 10));
          const boardStop = toStopInfo(fBest.item, fBest.km, { code: fBest.item.tagoName || "" });
          const alightStop = toStopInfo(tBest.item, tBest.km, { code: tBest.item.tagoName || "" });
          const [accessFrom, accessTo] = await Promise.all([
            buildAccessLeg("access", from, boardStop, cc),
            buildAccessLeg("egress", alightStop, to, cc)
          ]);
          const rec = {
            id: "bus-term-link",
            mode: "bus",
            title: `시외 · 고속버스 (${fName} → ${tName})`,
            summary: `시외버스 (${fName}→${tName})`,
            detail: `승차 ${fName}(${fBest.km.toFixed(1)}km) · 하차 ${tName}(${tBest.km.toFixed(1)}km) · 예상 ${formatMinutes(mins)}`,
            min: mins,
            info: {
              serviceKind: "시외 · 고속버스",
              lineName: `${fName} → ${tName}`,
              vehicleLabel: "시외버스",
              board: boardStop,
              alight: alightStop,
              headwayText: "시간표 미수록 구간 (예매/길찾기에서 배차 확인)",
              durationText: `예상 ${formatMinutes(mins)}`,
              refTime,
              hasTimetable: false,
              lookupUrl: cc === "kr" ? "https://www.bustago.or.kr/" : dirUrl,
              lookupLabel: cc === "kr" ? "시외버스 시간표·예매 조회 (버스타고)" : "대중교통 길찾기",
              routeUrl: dirUrl,
              guidance: "iseohyun/transit 정적 DB에 해당 구간 상세 시간표가 아직 수록되지 않았습니다. 위 승차·하차 터미널 위치를 지도에서 확인하고, 버스타고 또는 카카오맵에서 실시간 배차·출발 시각을 확인하세요."
            }
          };
          out.push(attachAccessToRec(rec, accessFrom, accessTo));
        }
      }
    }

    // 4) 시내버스 · 도시철도 (한국은 실제 시내버스 노선 DB 우선 → 정류장 위치 DB 폴백)
    let localBoard = null;
    let localAlight = null;
    let localCorridor = null;
    let realDirectBus = null;
    if (cc === "kr" && typeof from.lat === "number" && typeof to.lat === "number") {
      realDirectBus = await findKrLocalBusRoute(from, to);
      if (realDirectBus) {
        localBoard = { ...realDirectBus.fromStop, accessNote: formatAccessNote(realDirectBus.walkFromKm) };
        localAlight = { ...realDirectBus.toStop, accessNote: formatAccessNote(realDirectBus.walkToKm) };
        localCorridor = realDirectBus;
      } else {
        [localBoard, localAlight] = await Promise.all([
          findNearestKrLocalBusStop(from.lat, from.lng),
          findNearestKrLocalBusStop(to.lat, to.lng)
        ]);
        if (localBoard && localAlight && cleanStopName(localBoard.name) !== cleanStopName(localAlight.name)) {
          localCorridor = await buildKrLocalBusCorridor(localBoard, localAlight);
        }
      }
    }
    const transitMin = Math.max(12, Math.round(((directKm * 1.32) / (directKm > 30 ? 38 : 24)) * 60 + 10));
    const stopHint = localBoard && localAlight
      ? `승차 ${localBoard.name} → 하차 ${localAlight.name}`
      : `${from.name} → ${to.name}`;
    const directBusTitle = realDirectBus
      ? `시내버스 ${realDirectBus.routeNo} (${realDirectBus.startName} ↔ ${realDirectBus.endName})`
      : (directKm <= 25 ? `시내버스 · 대중교통 (${from.name} → ${to.name})` : `광역 대중교통 · 환승 (${from.name} → ${to.name})`);
    const directBusSummary = realDirectBus
      ? `버스 ${realDirectBus.routeNo} (${cleanStopName(realDirectBus.fromStop.name)})`
      : (localBoard ? `시내버스 (${cleanStopName(localBoard.name)})` : (directKm <= 25 ? "시내버스 · 대중교통" : "광역버스 · 환승"));
    out.push({
      id: "bus-metro",
      mode: "bus",
      title: directBusTitle,
      summary: directBusSummary,
      detail: `${stopHint} · 예상 ${formatMinutes(transitMin)}`,
      min: transitMin,
      info: {
        serviceKind: realDirectBus ? `${realDirectBus.routeType} ${realDirectBus.routeNo}` : (directKm <= 25 ? "시내버스 · 대중교통" : "광역버스 · 환승"),
        lineName: realDirectBus ? `${realDirectBus.startName} ↔ ${realDirectBus.endName}` : `${from.name} → ${to.name}`,
        vehicleLabel: realDirectBus ? `버스 ${realDirectBus.routeNo}` : (directKm <= 25 ? "시내버스" : "광역버스"),
        routeNo: realDirectBus ? realDirectBus.routeNo : undefined,
        routeStart: realDirectBus ? realDirectBus.startName : undefined,
        routeEnd: realDirectBus ? realDirectBus.endName : undefined,
        mainMin: transitMin,
        board: localBoard || { name: `${from.name} 인근 정류장`, lat: from.lat, lng: from.lng, accessNote: "출발지 인근" },
        alight: localAlight || { name: `${to.name} 인근 정류장`, lat: to.lat, lng: to.lng, accessNote: "도착지 인근" },
        ridePts: localCorridor ? localCorridor.ridePts : undefined,
        rideStops: localCorridor && localCorridor.rideStops ? localCorridor.rideStops : undefined,
        fullRoutePts: localCorridor ? localCorridor.fullRoutePts : undefined,
        fullRouteStops: localCorridor && localCorridor.fullRouteStops ? localCorridor.fullRouteStops : undefined,
        stopsCount: localCorridor ? localCorridor.stopsCount : undefined,
        headwayText: realDirectBus
          ? `${realDirectBus.startName} ↔ ${realDirectBus.endName} (전체 ${realDirectBus.fullRouteStops.length}정거장)`
          : "실시간 버스 번호·배차는 지도 길찾기에서 확인",
        durationText: `예상 ${formatMinutes(transitMin)} (도보·환승 포함)`,
        refTime,
        hasTimetable: false,
        lookupUrl: dirUrl,
        lookupLabel: cc === "kr" ? "카카오맵 대중교통 노선·실시간 도착 보기" : "구글 지도 대중교통 길찾기",
        guidance: localBoard
          ? `출발지 최인근 정류장 「${localBoard.name}」(${localBoard.accessNote}) 기준입니다. 아래 「차편 · 버스 번호」 칸에 이용할 버스 번호(예: 1003번)를 적으면 지도 경로 위에도 함께 표시됩니다.`
          : "아래 「차편 · 버스 번호」 칸에 이용할 버스 번호를 적으면 지도 경로 위에도 함께 표시됩니다."
      }
    });

    return out.slice(0, 4);
  }

  async function recommendTrain(from, to, directKm, cc) {
    const out = [];
    const refTime = extractRefTime(from);
    const dirUrl = cc === "kr" ? kakaoRouteUrl(from, to) : googleTransitUrl(from, to);

    if (TRANSIT_COUNTRIES.has(cc) && typeof from.lat === "number" && typeof to.lat === "number") {
      const [stDoc, ttDoc] = await Promise.all([
        loadTransitFile(cc, "rail", "stations"),
        cc === "kr" ? loadTransitFile("kr", "rail", "timetables") : Promise.resolve(null)
      ]);
      const stations = (stDoc && stDoc.stations) || [];
      const maxStRadius = Math.max(12, Math.min(35, directKm * 0.5));
      const nearFrom = nearestItems(stations, from.lat, from.lng, 6).filter((x) => x.km <= maxStRadius);
      const nearTo = nearestItems(stations, to.lat, to.lng, 6).filter((x) => x.km <= maxStRadius);
      const fMap = new Map(nearFrom.map((x) => [x.item.id, x]));
      const tMap = new Map(nearTo.map((x) => [x.item.id, x]));

      if (cc === "kr" && ttDoc && Array.isArray(ttDoc.corridors)) {
        const matched = ttDoc.corridors
          .filter((c) => {
            const fe = fMap.get(c.fromId);
            const te = tMap.get(c.toId);
            return fe && te && fe.item.id !== te.item.id && (fe.km + te.km) < directKm * 0.9;
          })
          .sort((a, b) => (a.minMin || 999) - (b.minMin || 999))
          .slice(0, 3);

        const built = await Promise.all(matched.map(async (c, idx) => {
          const fe = fMap.get(c.fromId);
          const te = tMap.get(c.toId);
          const gradeStr = (c.grades || ["열차"]).slice(0, 2).join("/");
          const mins = c.minMin || Math.max(20, Math.round((directKm / 140) * 60));
          const durText = c.maxMin && c.maxMin !== c.minMin
            ? `${formatMinutes(c.minMin)}~${formatMinutes(c.maxMin)}`
            : formatMinutes(mins);
          const trains = Array.isArray(ttDoc.trains)
            ? ttDoc.trains
                .filter((row) => row[0] === c.fromId && row[1] === c.toId)
                .map((row) => ({ dep: row[4], arr: row[5], label: `${row[3]} ${row[2]}`.trim(), fare: row[7] || undefined }))
            : [];
          const headwayText = computeHeadway(trains, c.wdCount, c.first, c.last);
          const nextPack = pickNextDepartures(trains, refTime, 4);
          const firstDep = nextPack.list[0];
          const boardStop = toStopInfo(fe.item, fe.km);
          const alightStop = toStopInfo(te.item, te.km);
          const [accessFrom, accessTo] = await Promise.all([
            buildAccessLeg("access", from, boardStop, cc),
            buildAccessLeg("egress", alightStop, to, cc)
          ]);
          const rec = {
            id: `rail-corr-${idx}`,
            mode: "train",
            title: `${gradeStr} · ${c.from}역 → ${c.to}역`,
            summary: `${firstDep && firstDep.label ? firstDep.label : gradeStr} (${c.from}→${c.to})`,
            detail: [
              headwayText,
              c.first && c.last ? `${c.first}~${c.last}` : "",
              c.minFare ? `${c.minFare.toLocaleString()}원~` : ""
            ].filter(Boolean).join(" · "),
            min: mins,
            fare: c.minFare || undefined,
            info: {
              serviceKind: gradeStr,
              lineName: `${c.from}역 → ${c.to}역`,
              vehicleLabel: (firstDep && firstDep.label) || gradeStr,
              grades: c.grades || [],
              board: boardStop,
              alight: alightStop,
              headwayText,
              serviceHours: c.first && c.last ? `첫차 ${c.first} · 막차 ${c.last}` : "",
              fareText: c.minFare ? `${c.minFare.toLocaleString()}원${c.maxFare && c.maxFare !== c.minFare ? ` ~ ${c.maxFare.toLocaleString()}원` : ""}` : "",
              durationText: durText,
              refTime,
              hasTimetable: trains.length > 0,
              departures: trains,
              nextDepartures: nextPack.list,
              nextDay: nextPack.nextDay,
              selectedDeparture: firstDep ? { ...firstDep } : undefined,
              lookupUrl: "https://www.letskorail.com/",
              lookupLabel: "코레일 열차 시간표·예매 (레츠코레일)",
              routeUrl: dirUrl
            }
          };
          return attachAccessToRec(rec, accessFrom, accessTo);
        }));
        out.push(...built);
      }

      const fBest = nearFrom[0];
      const tBest = nearTo[0];
      if (!out.length && fBest && tBest && fBest.item.id !== tBest.item.id && (fBest.km + tBest.km) < directKm * 0.9) {
        const fName = fBest.item.nameKo || fBest.item.name;
        const tName = tBest.item.nameKo || tBest.item.name;
        const railKm = haversineKm(fBest.item.lat, fBest.item.lng, tBest.item.lat, tBest.item.lng);
        const railMin = Math.max(18, Math.round(((railKm * 1.18) / 125) * 60 + 8));
        const label = cc === "jp" ? "신칸센 · 철도" : cc === "kr" ? "KTX · 일반열차" : "고속 · 일반열차";
        const boardStop = toStopInfo(fBest.item, fBest.km);
        const alightStop = toStopInfo(tBest.item, tBest.km);
        const [accessFrom, accessTo] = await Promise.all([
          buildAccessLeg("access", from, boardStop, cc),
          buildAccessLeg("egress", alightStop, to, cc)
        ]);
        const rec = {
          id: "rail-station-link",
          mode: "train",
          title: `${label} (${fName} → ${tName})`,
          summary: `${label} (${fName}→${tName})`,
          detail: `승차 ${fName}(${fBest.km.toFixed(1)}km) · 하차 ${tName}(${tBest.km.toFixed(1)}km) · 열차 약 ${formatMinutes(railMin)}`,
          min: railMin,
          info: {
            serviceKind: label,
            lineName: `${fName} → ${tName}`,
            vehicleLabel: cc === "jp" ? "신칸센" : "KTX",
            board: boardStop,
            alight: alightStop,
            headwayText: "시간표 미수록 구간 (코레일/지도에서 확인)",
            durationText: `열차 약 ${formatMinutes(railMin)}`,
            refTime,
            hasTimetable: false,
            lookupUrl: cc === "kr" ? "https://www.letskorail.com/" : dirUrl,
            lookupLabel: cc === "kr" ? "코레일 시간표·예매 조회" : "철도 경로 보기",
            routeUrl: dirUrl,
            guidance: "출발역·도착역 직통 시간표가 미수록된 구간입니다. 역 위치와 환승 경로를 아래에서 확인하세요."
          }
        };
        out.push(attachAccessToRec(rec, accessFrom, accessTo));
      }
    }

    if (!out.length) {
      const fastMin = Math.max(20, Math.round(((directKm * 1.15) / 160) * 60 + 12));
      const regMin = Math.max(28, Math.round(((directKm * 1.2) / 90) * 60 + 12));
      const baseBoard = { name: `${from.name} 인근 역`, lat: from.lat, lng: from.lng, accessNote: "철도역 미인접(인근 역 이동 필요)" };
      const baseAlight = { name: `${to.name} 인근 역`, lat: to.lat, lng: to.lng, accessNote: "철도역 미인접(인근 역 이동 필요)" };
      out.push(
        {
          id: "rail-highspeed-est",
          mode: "train",
          title: `고속열차 (KTX/고속철) · ${from.name} → ${to.name}`,
          summary: `KTX/고속열차 (${from.name}→${to.name})`,
          detail: `직선 ${directKm.toFixed(1)}km · 예상 ${formatMinutes(fastMin)} (인근 철도역 환승 필요)`,
          min: fastMin,
          info: {
            serviceKind: "KTX · 고속열차",
            lineName: `${from.name} → ${to.name}`,
            vehicleLabel: "KTX",
            mainMin: fastMin,
            board: baseBoard,
            alight: baseAlight,
            headwayText: "직결 철도역 없음 — 버스/자차 연계 권장",
            durationText: `예상 ${formatMinutes(fastMin)}`,
            refTime,
            hasTimetable: false,
            lookupUrl: cc === "kr" ? "https://www.letskorail.com/" : dirUrl,
            lookupLabel: cc === "kr" ? "코레일 열차 조회" : "구글 지도 철도 길찾기",
            routeUrl: dirUrl,
            guidance: "출발지 또는 도착지 인근에 직결 철도역이 없습니다(예: 거제·통영 구간은 시외버스 또는 자차 이동이 일반적입니다)."
          }
        },
        {
          id: "rail-regular-est",
          mode: "train",
          title: `일반열차 · 급행 (${from.name} → ${to.name})`,
          summary: `일반열차 (${from.name}→${to.name})`,
          detail: `직선 ${directKm.toFixed(1)}km · 예상 ${formatMinutes(regMin)}`,
          min: regMin,
          info: {
            serviceKind: "일반열차 · 급행",
            lineName: `${from.name} → ${to.name}`,
            vehicleLabel: "일반열차",
            mainMin: regMin,
            board: baseBoard,
            alight: baseAlight,
            headwayText: "직결 철도역 없음",
            durationText: `예상 ${formatMinutes(regMin)}`,
            refTime,
            hasTimetable: false,
            lookupUrl: cc === "kr" ? "https://www.letskorail.com/" : dirUrl,
            lookupLabel: cc === "kr" ? "코레일 열차 조회" : "구글 지도 길찾기",
            routeUrl: dirUrl
          }
        }
      );
    }
    return out.slice(0, 4);
  }

  async function recommendPlane(from, to, directKm, cc) {
    const out = [];
    const refTime = extractRefTime(from);
    const dirUrl = cc === "kr" ? kakaoRouteUrl(from, to) : googleTransitUrl(from, to);
    const [airDoc, schedDoc] = await Promise.all([
      loadTransitFile("global", "airports", "airports"),
      cc === "kr" ? loadTransitFile("kr", "air", "schedules") : Promise.resolve(null)
    ]);
    const airports = (airDoc && airDoc.airports) || [];
    const majorAirports = airports.filter((a) => a.type === "large" || a.type === "medium");
    const pool = majorAirports.length ? majorAirports : airports;
    const nearFrom = typeof from.lat === "number" ? nearestItems(pool, from.lat, from.lng, 3) : [];
    const nearTo = typeof to.lat === "number" ? nearestItems(pool, to.lat, to.lng, 3) : [];
    const aFrom = nearFrom[0];
    const aTo = nearTo[0];

    if (aFrom && aTo && aFrom.item.iata !== aTo.item.iata) {
      const fLabel = aFrom.item.nameKo ? `${aFrom.item.nameKo}(${aFrom.item.iata})` : `${aFrom.item.name}(${aFrom.item.iata})`;
      const tLabel = aTo.item.nameKo ? `${aTo.item.nameKo}(${aTo.item.iata})` : `${aTo.item.name}(${aTo.item.iata})`;
      const airKm = haversineKm(aFrom.item.lat, aFrom.item.lng, aTo.item.lat, aTo.item.lng);
      const flyMin = Math.max(45, Math.round((airKm / 720) * 60 + 25));
      const boardStop = toStopInfo(aFrom.item, aFrom.km, { code: aFrom.item.iata });
      const alightStop = toStopInfo(aTo.item, aTo.km, { code: aTo.item.iata });
      const [accessFrom, accessTo] = await Promise.all([
        buildAccessLeg("access", from, boardStop, cc),
        buildAccessLeg("egress", alightStop, to, inferCountry(to, cc))
      ]);

      if (schedDoc && Array.isArray(schedDoc.routes)) {
        const hit = schedDoc.routes.find((r) => r.from === aFrom.item.iata && r.to === aTo.item.iata);
        if (hit) {
          const airlines = (hit.airlines || []).slice(0, 4).join(" · ");
          const flights = Array.isArray(schedDoc.flights)
            ? schedDoc.flights
                .filter((fl) => fl[2] === aFrom.item.iata && fl[3] === aTo.item.iata)
                .map((fl) => ({ dep: fl[4], arr: fl[5], label: `${fl[1]} ${fl[0]}`.trim(), note: fl[9] || fl[6] || "" }))
            : [];
          const nextPack = pickNextDepartures(flights, refTime, 4);
          const firstDep = nextPack.list[0];
          const dailyAvg = hit.weeklyCount ? Math.max(1, Math.round(hit.weeklyCount / 7)) : flights.length;
          const vLabel = shortFlightLabel(firstDep) || `${aFrom.item.iata}→${aTo.item.iata}`;
          const rec = {
            id: "air-direct",
            mode: "plane",
            title: `항공 직항 · ${fLabel} → ${tLabel}`,
            summary: `항공 ${vLabel} (${aFrom.item.iata}→${aTo.item.iata})`,
            detail: `${airlines || "정기편"} · 주 ${hit.weeklyCount || "?"}편 · 비행 약 ${formatMinutes(flyMin)}`,
            min: (hit.durationMin || flyMin) + 40,
            fare: hit.minFare || undefined,
            info: {
              serviceKind: "항공 정기 직항편",
              lineName: `${fLabel} → ${tLabel}`,
              vehicleLabel: vLabel,
              grades: hit.airlines || [],
              board: boardStop,
              alight: alightStop,
              headwayText: `주 ${hit.weeklyCount || "?"}편 (일 평균 ${dailyAvg}편)`,
              fareText: hit.minFare ? `최저 ${hit.minFare.toLocaleString()}원~` : "",
              durationText: `비행 약 ${formatMinutes(hit.durationMin || flyMin)} + 수속`,
              refTime,
              hasTimetable: flights.length > 0,
              departures: flights,
              nextDepartures: nextPack.list,
              nextDay: nextPack.nextDay,
              selectedDeparture: firstDep ? { ...firstDep } : undefined,
              lookupUrl: `https://www.google.com/travel/flights?q=Flights%20from%20${aFrom.item.iata}%20to%20${aTo.item.iata}`,
              lookupLabel: "구글 항공편 실시간 검색"
            }
          };
          out.push(attachAccessToRec(rec, accessFrom, accessTo));
        }
      }
      if (!out.length) {
        const rec = {
          id: "air-nearest",
          mode: "plane",
          title: `항공편 · ${fLabel} → ${tLabel}`,
          summary: `항공 (${aFrom.item.iata}→${aTo.item.iata})`,
          detail: `비행 약 ${formatMinutes(flyMin)} + 공항 이동(출발 ${aFrom.km.toFixed(0)}km · 도착 ${aTo.km.toFixed(0)}km)`,
          min: flyMin + 45,
          info: {
            serviceKind: "항공편",
            lineName: `${fLabel} → ${tLabel}`,
            vehicleLabel: `항공 ${aFrom.item.iata}→${aTo.item.iata}`,
            board: boardStop,
            alight: alightStop,
            headwayText: "정기편 시간표 미수록 (항공 검색에서 확인)",
            durationText: `비행 약 ${formatMinutes(flyMin)} + 수속`,
            refTime,
            hasTimetable: false,
            lookupUrl: `https://www.google.com/travel/flights?q=Flights%20from%20${aFrom.item.iata}%20to%20${aTo.item.iata}`,
            lookupLabel: "구글 항공편 검색"
          }
        };
        out.push(attachAccessToRec(rec, accessFrom, accessTo));
      }
    } else if (aFrom) {
      const label = aFrom.item.nameKo ? `${aFrom.item.nameKo}(${aFrom.item.iata})` : `${aFrom.item.name}(${aFrom.item.iata})`;
      out.push({
        id: "air-same-hub",
        mode: "plane",
        title: `동일 공항 권역 · ${label}`,
        summary: `항공 미권장 (${aFrom.item.iata} 권역)`,
        detail: `직선 ${directKm.toFixed(1)}km 구간으로 같은 공항 권역입니다 (자차 · 버스 권장)`,
        min: Math.max(30, Math.round(((directKm * 1.25) / 60) * 60)),
        info: {
          serviceKind: "동일 공항 권역",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: `${aFrom.item.iata} 권역`,
          mainMin: Math.max(30, Math.round(((directKm * 1.25) / 60) * 60)),
          board: toStopInfo(aFrom.item, aFrom.km, { code: aFrom.item.iata }),
          alight: toStopInfo(aFrom.item, aTo ? aTo.km : aFrom.km, { code: aFrom.item.iata }),
          headwayText: "동일 공항 권역 — 육상 이동(자차 · 시외버스) 권장",
          durationText: `직선 ${directKm.toFixed(1)}km`,
          refTime,
          hasTimetable: false,
          lookupUrl: dirUrl,
          lookupLabel: "육상 경로 길찾기"
        }
      });
    } else {
      const flyMin = Math.max(50, Math.round((directKm / 720) * 60 + 35));
      out.push({
        id: "air-est",
        mode: "plane",
        title: `항공편 추천 (${from.name} → ${to.name})`,
        summary: `항공 (${from.name}→${to.name})`,
        detail: `직선 ${directKm.toFixed(1)}km · 비행/수속 예상 ${formatMinutes(flyMin)}`,
        min: flyMin,
        info: {
          serviceKind: "항공편",
          lineName: `${from.name} → ${to.name}`,
          vehicleLabel: "항공편",
          mainMin: flyMin,
          headwayText: "운항 일정은 항공 검색에서 확인",
          durationText: `예상 ${formatMinutes(flyMin)}`,
          refTime,
          hasTimetable: false,
          lookupUrl: "https://www.google.com/travel/flights",
          lookupLabel: "구글 항공편 검색"
        }
      });
    }
    return out.slice(0, 4);
  }

  /**
   * 출발지(from) → 도착지(to) 구간의 교통수단별 추천 경로 목록(연계 이동 · 정류장 위치 · 배차 간격 · 출발 시각표 포함)을 반환한다.
   */
  async function recommendRoutes(opts) {
    const { mode, from, to, roadKm, country } = opts || {};
    if (!from || !to) return [];
    const directKm =
      typeof from.lat === "number" && typeof from.lng === "number" && typeof to.lat === "number" && typeof to.lng === "number"
        ? haversineKm(from.lat, from.lng, to.lat, to.lng)
        : 10;
    const cc = inferCountry(from, country);
    // 길찾기 실행 시 해당 국가의 핵심 교통 자료 및 출발·도착 도시 정류장을 로컬 캐시(transit-v1)에 모두 확보
    if (TRANSIT_COUNTRIES.has(cc)) {
      void ensureCountryTransitReady(cc, [from, to]);
    }

    if (mode === "walk") return recommendWalk(from, to, directKm, cc);
    if (mode === "car") return recommendCar(from, to, directKm, roadKm, cc);
    if (mode === "bus") return recommendBus(from, to, directKm, cc);
    if (mode === "train") return recommendTrain(from, to, directKm, cc);
    if (mode === "plane") return recommendPlane(from, to, directKm, cc);
    if (mode === "ship") return recommendShip(from, to, directKm, cc);
    return recommendCar(from, to, directKm, roadKm, cc);
  }

  function formatDurationHHMM(min) {
    if (typeof min !== "number" || !Number.isFinite(min) || min <= 0) return "";
    const total = Math.max(1, Math.round(min));
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function formatDistCompact(km) {
    if (typeof km !== "number" || !Number.isFinite(km) || km <= 0) return "";
    if (km < 1) return `${Math.max(20, Math.round((km * 1000) / 10) * 10)}m`;
    return `${km.toFixed(1)}km`;
  }

  function parseHeadwayMin(headwayText) {
    if (!headwayText) return undefined;
    const s = String(headwayText);
    const hm = s.match(/(\d+)\s*시간\s*(\d+)\s*분/);
    if (hm) return Number(hm[1]) * 60 + Number(hm[2]);
    const ho = s.match(/(\d+)\s*시간/);
    if (ho) return Number(ho[1]) * 60;
    const mn = s.match(/(\d+)(?:\s*~\s*\d+)?\s*분/);
    if (mn) return Number(mn[1]);
    return undefined;
  }

  const STEP_FALLBACK_COLORS = [
    "#0284c7", "#2563eb", "#0f766e", "#d97706", "#9333ea", "#e11d48", "#475569", "#0891b2", "#16a34a", "#c2410c"
  ];

  function assignDistinctStepColors(steps) {
    const used = new Set();
    // 지하철 공식 노선색을 먼저 예약해 노선 색 정체성을 보존한다
    for (const s of steps) {
      if (s.kind === "subway" && s.color) used.add(s.color.toLowerCase());
    }
    const taken = new Set();
    for (const s of steps) {
      const cur = (s.color || "").toLowerCase();
      if (s.kind === "subway" && cur) {
        taken.add(cur);
        continue;
      }
      if (cur && !taken.has(cur) && !used.has(cur)) {
        taken.add(cur);
        continue;
      }
      const next = STEP_FALLBACK_COLORS.find((c) => !taken.has(c.toLowerCase()) && !used.has(c.toLowerCase()))
        || STEP_FALLBACK_COLORS.find((c) => !taken.has(c.toLowerCase()))
        || s.color || "#2563eb";
      s.color = next;
      taken.add(next.toLowerCase());
    }
    return steps;
  }

  /** 한국 도시철도 대외 공식 노선색 (표준: 지하철 노선도는 대외 공식 색상을 그대로 사용) */
  const OFFICIAL_SUBWAY_LINE_COLORS = {
    "seoul-1": "#0052A4", "seoul-2": "#00A84D", "seoul-3": "#EF7C1C", "seoul-4": "#00A5DE",
    "seoul-5": "#996CAC", "seoul-6": "#CD7C2F", "seoul-7": "#747F00", "seoul-8": "#E6186C", "seoul-9": "#BDB092",
    "incheon-1": "#7CA8D5", "incheon-2": "#ED8B00",
    "seoul-suinbundang": "#F5A200", "seoul-sinbundang": "#D4003B", "seoul-gyeonguijungang": "#77C4A3",
    "seoul-arex": "#0090D2", "seoul-gyeongchun": "#0C8E72", "seoul-gyeonggang": "#003DA5",
    "seoul-seohae": "#81A914", "seoul-ui": "#B0CE18", "seoul-sillim": "#6789CA",
    "seoul-gimpo": "#AD8605", "seoul-uijeongbu": "#FDA600", "seoul-everline": "#509F22", "seoul-gtx-a": "#9A6292",
    "busan-1": "#F06A00", "busan-2": "#81BF48", "busan-3": "#BB8C00", "busan-4": "#217DCB",
    "busan-bgl": "#8652A1", "busan-donghae": "#0054A6",
    "daegu-1": "#D93F5C", "daegu-2": "#00AA80", "daegu-3": "#FFB100", "daegu-daegyeong": "#0054A6",
    "daejeon-1": "#007448",
    "gwangju-1": "#009088"
  };

  function resolveOfficialSubwayColor(lineId, lineName, fallback) {
    const lid = String(lineId || "").trim().toLowerCase();
    if (lid && OFFICIAL_SUBWAY_LINE_COLORS[lid]) return OFFICIAL_SUBWAY_LINE_COLORS[lid];
    const inf = inferSubwayMeta(lineName, lid, "", undefined, undefined);
    if (inf.lineId && OFFICIAL_SUBWAY_LINE_COLORS[inf.lineId]) return OFFICIAL_SUBWAY_LINE_COLORS[inf.lineId];
    return fallback || "#0052A4";
  }

  /**
   * 지하철 정차역 시퀀스를 실제 OSM 선로 곡선(tracks.json)에 정합한다.
   * 각 인접 역 쌍(A→B)마다 가장 가까운 곡선 세그먼트를 찾아 실제 선로 꼭짓점을 추출함으로써 직선 이동을 방지한다.
   */
  function snapSubwayStationsToTrack(stations, trackPolylines) {
    if (!Array.isArray(stations) || stations.length < 2) return stations || [];
    const polys = Array.isArray(trackPolylines) ? trackPolylines.filter((p) => Array.isArray(p) && p.length >= 2) : [];
    if (!polys.length) return stations;

    const prepared = polys.map((poly) => {
      const cum = [0];
      for (let i = 1; i < poly.length; i++) {
        cum.push(cum[i - 1] + haversineKm(poly[i - 1].lat, poly[i - 1].lng, poly[i].lat, poly[i].lng) * 1000);
      }
      return { poly, cum };
    });

    const projectOnPoly = (entry, pt) => {
      const { poly, cum } = entry;
      const cosLat = Math.cos((pt.lat * Math.PI) / 180);
      let bestDist = Infinity;
      let bestSeg = 0;
      let bestT = 0;
      let bestLat = poly[0].lat;
      let bestLng = poly[0].lng;
      let bestAlong = 0;
      for (let i = 0; i < poly.length - 1; i++) {
        const a = poly[i];
        const b = poly[i + 1];
        const dx = (b.lng - a.lng) * cosLat;
        const dy = b.lat - a.lat;
        const len2 = dx * dx + dy * dy;
        const t = len2 > 1e-12
          ? Math.max(0, Math.min(1, (((pt.lng - a.lng) * cosLat) * dx + (pt.lat - a.lat) * dy) / len2))
          : 0;
        const plat = a.lat + (b.lat - a.lat) * t;
        const plng = a.lng + (b.lng - a.lng) * t;
        const dM = haversineKm(pt.lat, pt.lng, plat, plng) * 1000;
        if (dM < bestDist) {
          bestDist = dM;
          bestSeg = i;
          bestT = t;
          bestLat = plat;
          bestLng = plng;
          bestAlong = cum[i] + (cum[i + 1] - cum[i]) * t;
        }
      }
      return { distM: bestDist, seg: bestSeg, t: bestT, lat: bestLat, lng: bestLng, along: bestAlong };
    };

    const sliceTrack = (entry, pA, pB, nameA, nameB) => {
      const { poly } = entry;
      const forward = pA.along <= pB.along;
      const out = [{ name: nameA, lat: pA.lat, lng: pA.lng }];
      if (forward) {
        for (let i = pA.seg + 1; i <= pB.seg; i++) {
          out.push({ lat: poly[i].lat, lng: poly[i].lng });
        }
      } else {
        for (let i = pA.seg; i >= pB.seg + 1; i--) {
          out.push({ lat: poly[i].lat, lng: poly[i].lng });
        }
      }
      out.push({ name: nameB, lat: pB.lat, lng: pB.lng });
      return out;
    };

    const result = [];
    for (let s = 0; s < stations.length - 1; s++) {
      const A = stations[s];
      const B = stations[s + 1];
      if (typeof A.lat !== "number" || typeof A.lng !== "number" || typeof B.lat !== "number" || typeof B.lng !== "number") {
        continue;
      }
      const directM = haversineKm(A.lat, A.lng, B.lat, B.lng) * 1000;
      let bestHop = null;
      let bestScore = Infinity;
      for (const entry of prepared) {
        const pA = projectOnPoly(entry, A);
        if (pA.distM > 950) continue;
        const pB = projectOnPoly(entry, B);
        if (pB.distM > 950) continue;
        const sliceLen = Math.abs(pB.along - pA.along);
        if (sliceLen > Math.max(directM * 2.6 + 450, 1200)) continue;
        const score = pA.distM + pB.distM + sliceLen * 0.08;
        if (score < bestScore) {
          bestScore = score;
          bestHop = sliceTrack(entry, pA, pB, A.name, B.name);
        }
      }
      const hop = bestHop || [A, B];
      if (!result.length) {
        result.push(...hop);
      } else {
        result.push(...hop.slice(1));
      }
    }
    return result.length >= 2 ? result : stations;
  }

  /**
   * 레거시 저장본이나 subwayLegs/stations가 누락된 지하철 이동을 iseohyun/transit 그래프로 자동 복원한다.
   * 복원 후에는 부산2호선 → 환승(서면역) → 부산1호선 등 노선별 분할·정차역 목록·대외 공식 노선색이 모두 채워진다.
   */
  async function hydrateMoveSubway(fromPt, toPt, move, cc) {
    if (!move || !move.info) return false;
    const country = cc || "kr";
    if (!TRANSIT_COUNTRIES.has(country)) return false;
    const info = move.info;
    let changed = false;

    const isSubwayMain = /지하철|도시철도|호선/.test(`${info.serviceKind || ""} ${move.by || ""} ${info.lineName || ""}`);
    const legs = Array.isArray(info.subwayLegs) ? info.subwayLegs : [];
    const needsMainHydrate = isSubwayMain && (
      !legs.length ||
      legs.some((sl) => !Array.isArray(sl.stations) || sl.stations.length < 2 || !sl.lineId)
    );
    if (needsMainHydrate) {
      const srcPt = (info.board && typeof info.board.lat === "number") ? info.board : fromPt;
      const dstPt = (info.alight && typeof info.alight.lat === "number") ? info.alight : toPt;
      if (srcPt && dstPt && typeof srcPt.lat === "number" && typeof dstPt.lat === "number") {
        const conn = await findSubwayConnection(srcPt, dstPt, country).catch(() => null);
        if (conn && Array.isArray(conn.subwayLegs) && conn.subwayLegs.length) {
          info.subwayLegs = conn.subwayLegs.map((sl) => ({
            ...sl,
            color: resolveOfficialSubwayColor(sl.lineId, sl.lineName, sl.color)
          }));
          if (!info.board && conn.fromStation) info.board = { name: conn.fromStation.name, lat: conn.fromStation.lat, lng: conn.fromStation.lng };
          if (!info.alight && conn.toStation) info.alight = { name: conn.toStation.name, lat: conn.toStation.lat, lng: conn.toStation.lng };
          info.lineColor = info.subwayLegs[0].color || info.lineColor;
          info.stopsCount = conn.stopsCount || info.stopsCount;
          changed = true;
        }
      }
    } else if (legs.length) {
      for (const sl of legs) {
        const official = resolveOfficialSubwayColor(sl.lineId, sl.lineName, sl.color);
        if (official && sl.color !== official) {
          sl.color = official;
          changed = true;
        }
      }
    }

    for (const accKey of ["accessFrom", "accessTo"]) {
      const leg = info[accKey];
      const opt = selectedAccessOption(leg);
      if (opt && opt.mode === "subway") {
        const subLegs = Array.isArray(opt.subwayLegs) ? opt.subwayLegs : [];
        const needsAccHydrate = !subLegs.length || subLegs.some((sl) => !Array.isArray(sl.stations) || sl.stations.length < 2);
        if (needsAccHydrate) {
          const srcPt = (opt.fromStop && typeof opt.fromStop.lat === "number")
            ? opt.fromStop
            : (typeof leg.fromLat === "number" ? { lat: leg.fromLat, lng: leg.fromLng } : null);
          const dstPt = (opt.toStop && typeof opt.toStop.lat === "number")
            ? opt.toStop
            : (typeof leg.toLat === "number" ? { lat: leg.toLat, lng: leg.toLng } : null);
          if (srcPt && dstPt) {
            const conn = await findSubwayConnection(srcPt, dstPt, country).catch(() => null);
            if (conn && Array.isArray(conn.subwayLegs) && conn.subwayLegs.length) {
              opt.subwayLegs = conn.subwayLegs.map((sl) => ({
                ...sl,
                color: resolveOfficialSubwayColor(sl.lineId, sl.lineName, sl.color)
              }));
              opt.lineColor = opt.subwayLegs[0].color || opt.lineColor;
              changed = true;
            }
          }
        }
      }
    }
    return changed;
  }

  function inferSubwayMeta(text, lineId, region, lat, lng) {
    let reg = String(region || "").trim();
    let lid = String(lineId || "").trim();
    const s = String(text || "");
    if (!reg && lid && lid.includes("-")) reg = lid.split("-")[0];
    if (!reg) {
      if (/부산|김해|동해선/.test(s)) reg = "busan";
      else if (/대구|대경/.test(s)) reg = "daegu";
      else if (/대전/.test(s)) reg = "daejeon";
      else if (/광주/.test(s)) reg = "gwangju";
      else if (/서울|수도권|인천|분당|신분당|공항철도|경의|경춘|경강|서해|GTX/i.test(s)) reg = "seoul";
      else if (typeof lat === "number" && typeof lng === "number") {
        if (lat >= 34.85 && lat <= 35.55 && lng >= 128.7 && lng <= 129.45) reg = "busan";
        else if (lat >= 36.9 && lat <= 38.0 && lng >= 126.4 && lng <= 127.6) reg = "seoul";
        else if (lat >= 35.7 && lat <= 36.05 && lng >= 128.35 && lng <= 128.85) reg = "daegu";
        else if (lat >= 36.2 && lat <= 36.5 && lng >= 127.25 && lng <= 127.55) reg = "daejeon";
        else if (lat >= 35.05 && lat <= 35.25 && lng >= 126.75 && lng <= 127.0) reg = "gwangju";
      }
    }
    if (!lid && reg) {
      const mNum = s.match(/(\d+)\s*호선/);
      if (mNum) lid = `${reg}-${mNum[1]}`;
      else if (reg === "busan" && /김해/.test(s)) lid = "busan-bgl";
      else if (reg === "busan" && /동해/.test(s)) lid = "busan-donghae";
    }
    return { region: reg, lineId: lid };
  }

  /**
   * 이동 정보(move)를 이동 서랍 · 집중 지도 표시용 표준 행 목록(교통수단 · 출발/도착지 · 좌표 · 시간 · 정거장 수)으로 전개한다.
   * 예: 도보 → 시내버스 → 지하철(환승 노선별 + 환승역 스탑) → 시외버스/KTX/항공 → 도보
   */
  function buildMoveSteps(fromPt, toPt, move) {
    const steps = [];
    if (!move) return steps;
    const info = move.info;
    let cursor = {
      name: (fromPt && fromPt.name) || "출발",
      lat: fromPt && fromPt.lat,
      lng: fromPt && fromPt.lng
    };

    const addStep = (s) => {
      const fromName = s.fromName || cursor.name;
      const fromLat = typeof s.fromLat === "number" ? s.fromLat : cursor.lat;
      const fromLng = typeof s.fromLng === "number" ? s.fromLng : cursor.lng;
      const step = { ...s, fromName, fromLat, fromLng };
      if (!step.pts && typeof fromLat === "number" && typeof fromLng === "number" && typeof step.destLat === "number" && typeof step.destLng === "number") {
        step.pts = [
          { name: fromName, lat: fromLat, lng: fromLng },
          { name: step.destName, lat: step.destLat, lng: step.destLng }
        ];
      }
      steps.push(step);
      if (typeof step.destLat === "number" && typeof step.destLng === "number") {
        cursor = { name: step.destName || cursor.name, lat: step.destLat, lng: step.destLng };
      } else if (step.destName) {
        cursor = { ...cursor, name: step.destName };
      }
    };

    const pushWalk = (destName, distKm, explicitMin, destLat, destLng, force) => {
      const km = typeof distKm === "number" && Number.isFinite(distKm) ? distKm : 0;
      if (!force && km < 0.04 && !explicitMin) return;
      if (!force && km > 0 && km < 0.04) return;
      const wMin = explicitMin || Math.max(1, Math.round(km * 14));
      const dTxt = km > 0 ? `(${formatDistCompact(km)})` : "";
      addStep({
        kind: "walk",
        transport: "도보",
        destName: destName || "이동",
        timeText: `${formatMinutes(wMin)}${dTxt}`,
        min: wMin,
        color: "#64748b",
        destLat,
        destLng
      });
    };

    const pushAccessSteps = (leg, fallbackDestName, fallbackLat, fallbackLng) => {
      const opt = selectedAccessOption(leg);
      if (!opt) return false;
      const destName = leg.toName || fallbackDestName || "도착지";
      const destLat = typeof leg.toLat === "number" ? leg.toLat : fallbackLat;
      const destLng = typeof leg.toLng === "number" ? leg.toLng : fallbackLng;
      const distKm = typeof opt.distanceKm === "number" ? opt.distanceKm : (leg.distanceKm || 0);

      if (opt.mode === "walk") {
        pushWalk(destName, distKm, opt.min, destLat, destLng, true);
        return true;
      }
      if (opt.mode === "taxi") {
        const dTxt = distKm > 0 ? `(${formatDistCompact(distKm)})` : "";
        addStep({
          kind: "taxi",
          transport: "택시",
          destName,
          timeText: `${formatMinutes(opt.min)}${dTxt}`,
          min: opt.min,
          color: "#d97706",
          destLat,
          destLng
        });
        return true;
      }
      if (opt.mode === "bus") {
        const wFromKm = typeof opt.walkFromKm === "number"
          ? opt.walkFromKm
          : (opt.fromStop && typeof leg.fromLat === "number" && typeof opt.fromStop.lat === "number"
            ? haversineKm(leg.fromLat, leg.fromLng, opt.fromStop.lat, opt.fromStop.lng)
            : 0);
        if (opt.fromStop && opt.fromStop.name) {
          pushWalk(opt.fromStop.name, wFromKm, opt.walkFromMin, opt.fromStop.lat, opt.fromStop.lng, false);
        }
        const hw = typeof opt.headwayMin === "number" ? opt.headwayMin : parseHeadwayMin(opt.headwayText);
        const busLabel = opt.vehicleLabel || "시내버스";
        const rideM = opt.rideMin || opt.min;
        const stopTxt = opt.stopsCount ? `(${opt.stopsCount}정거장)` : "";
        addStep({
          kind: "bus",
          transport: hw ? `${busLabel} / ${hw}분` : busLabel,
          routeNo: opt.routeNo,
          routeStart: opt.routeStart,
          routeEnd: opt.routeEnd,
          fromName: (opt.fromStop && opt.fromStop.name) || undefined,
          fromLat: opt.fromStop && opt.fromStop.lat,
          fromLng: opt.fromStop && opt.fromStop.lng,
          destName: (opt.toStop && opt.toStop.name) || destName,
          timeText: `${formatMinutes(rideM)}${stopTxt}`,
          min: rideM,
          stopsCount: opt.stopsCount,
          color: opt.lineColor || "#0284c7",
          destLat: (opt.toStop && opt.toStop.lat) ?? destLat,
          destLng: (opt.toStop && opt.toStop.lng) ?? destLng,
          pts: Array.isArray(opt.ridePts) && opt.ridePts.length >= 2 ? opt.ridePts : undefined,
          rideStops: Array.isArray(opt.rideStops) && opt.rideStops.length >= 2 ? opt.rideStops : undefined,
          fullRoutePts: Array.isArray(opt.fullRoutePts) && opt.fullRoutePts.length >= 2 ? opt.fullRoutePts : undefined,
          fullRouteStops: Array.isArray(opt.fullRouteStops) && opt.fullRouteStops.length >= 2 ? opt.fullRouteStops : undefined
        });
        const wToKm = typeof opt.walkToKm === "number"
          ? opt.walkToKm
          : (opt.toStop && typeof destLat === "number" && typeof opt.toStop.lat === "number"
            ? haversineKm(opt.toStop.lat, opt.toStop.lng, destLat, destLng)
            : 0);
        if (opt.toStop && opt.toStop.name && cleanStopName(opt.toStop.name) !== cleanStopName(destName)) {
          pushWalk(destName, wToKm, opt.walkToMin, destLat, destLng, false);
        }
        return true;
      }
      if (opt.mode === "subway") {
        const wFromKm = typeof opt.walkFromKm === "number"
          ? opt.walkFromKm
          : (opt.fromStop && typeof leg.fromLat === "number" && typeof opt.fromStop.lat === "number"
            ? haversineKm(leg.fromLat, leg.fromLng, opt.fromStop.lat, opt.fromStop.lng)
            : 0);
        if (opt.fromStop && opt.fromStop.name) {
          pushWalk(opt.fromStop.name, wFromKm, opt.walkFromMin, opt.fromStop.lat, opt.fromStop.lng, false);
        }
        if (Array.isArray(opt.subwayLegs) && opt.subwayLegs.length) {
          for (let li = 0; li < opt.subwayLegs.length; li++) {
            const sl = opt.subwayLegs[li];
            const meta = inferSubwayMeta(sl.lineName, sl.lineId, sl.region, sl.fromLat ?? leg.fromLat, sl.fromLng ?? leg.fromLng);
            if (li > 0) {
              const prevSl = opt.subwayLegs[li - 1];
              const prevMeta = inferSubwayMeta(prevSl.lineName, prevSl.lineId, prevSl.region, prevSl.toLat ?? sl.fromLat, prevSl.toLng ?? sl.fromLng);
              const xLat = typeof sl.fromLat === "number" ? sl.fromLat : prevSl.toLat;
              const xLng = typeof sl.fromLng === "number" ? sl.fromLng : prevSl.toLng;
              const xName = sl.fromName || prevSl.toName || "환승역";
              addStep({
                kind: "transfer",
                transport: `환승 (${prevSl.lineName} → ${sl.lineName})`,
                fromLineId: prevMeta.lineId || prevSl.lineId,
                toLineId: meta.lineId || sl.lineId,
                fromLineName: prevSl.lineName,
                toLineName: sl.lineName,
                fromColor: resolveOfficialSubwayColor(prevMeta.lineId || prevSl.lineId, prevSl.lineName, prevSl.color),
                toColor: resolveOfficialSubwayColor(meta.lineId || sl.lineId, sl.lineName, sl.color),
                region: meta.region || prevMeta.region,
                fromName: xName,
                fromLat: xLat,
                fromLng: xLng,
                destName: xName,
                destLat: xLat,
                destLng: xLng,
                timeText: "환승 약 4분",
                min: 4,
                color: resolveOfficialSubwayColor(meta.lineId || sl.lineId, sl.lineName, sl.color),
                pts: typeof xLat === "number" && typeof xLng === "number"
                  ? [{ name: xName, lat: xLat, lng: xLng }, { name: xName, lat: xLat, lng: xLng }]
                  : undefined
              });
            }
            addStep({
              kind: "subway",
              lineId: meta.lineId || sl.lineId,
              region: meta.region,
              transport: sl.headwayMin ? `${sl.lineName} / ${sl.headwayMin}분` : sl.lineName,
              fromName: sl.fromName,
              fromLat: sl.fromLat,
              fromLng: sl.fromLng,
              destName: sl.toName,
              timeText: `${formatMinutes(sl.rideMin)}(${sl.stopsCount}정거장)`,
              min: sl.rideMin,
              stopsCount: sl.stopsCount,
              color: resolveOfficialSubwayColor(meta.lineId || sl.lineId, sl.lineName, sl.color),
              destLat: sl.toLat,
              destLng: sl.toLng,
              pts: Array.isArray(sl.stations) && sl.stations.length >= 2 ? sl.stations : undefined
            });
          }
        } else {
          const hw = parseHeadwayMin(opt.headwayText);
          const base = opt.vehicleLabel || opt.label || "지하철";
          const stopTxt = opt.stopsCount ? `(${opt.stopsCount}정거장)` : "";
          const meta = inferSubwayMeta(base, opt.lineId, opt.region, (opt.fromStop && opt.fromStop.lat) ?? leg.fromLat, (opt.fromStop && opt.fromStop.lng) ?? leg.fromLng);
          addStep({
            kind: "subway",
            lineId: meta.lineId || undefined,
            region: meta.region || undefined,
            transport: hw ? `${base} / ${hw}분` : base,
            fromName: (opt.fromStop && opt.fromStop.name) || undefined,
            fromLat: opt.fromStop && opt.fromStop.lat,
            fromLng: opt.fromStop && opt.fromStop.lng,
            destName: (opt.toStop && opt.toStop.name) || destName,
            timeText: `${formatMinutes(opt.rideMin || opt.min)}${stopTxt}`,
            min: opt.rideMin || opt.min,
            stopsCount: opt.stopsCount,
            color: resolveOfficialSubwayColor(meta.lineId, base, opt.lineColor),
            destLat: (opt.toStop && opt.toStop.lat) ?? destLat,
            destLng: (opt.toStop && opt.toStop.lng) ?? destLng
          });
        }
        const wToKm = typeof opt.walkToKm === "number"
          ? opt.walkToKm
          : (opt.toStop && typeof destLat === "number" && typeof opt.toStop.lat === "number"
            ? haversineKm(opt.toStop.lat, opt.toStop.lng, destLat, destLng)
            : 0);
        if (opt.toStop && opt.toStop.name && cleanStopName(opt.toStop.name) !== cleanStopName(destName)) {
          pushWalk(destName, wToKm, opt.walkToMin, destLat, destLng, false);
        }
        return true;
      }
      return false;
    };

    if (!info) {
      const modeName = move.mode === "car" ? "자차" : move.mode === "train" ? "KTX · 기차" : move.mode === "plane" ? "비행기" : "이동";
      addStep({
        kind: move.mode || "bus",
        transport: move.by || modeName,
        destName: (toPt && toPt.name) || "도착지",
        timeText: move.min ? formatMinutes(move.min) : "",
        min: move.min || 0,
        color: "#2563eb",
        destLat: toPt && toPt.lat,
        destLng: toPt && toPt.lng
      });
      return assignDistinctStepColors(steps);
    }

    if (move.mode === "car") {
      const distKm = typeof fromPt?.lat === "number" && typeof toPt?.lat === "number"
        ? haversineKm(fromPt.lat, fromPt.lng, toPt.lat, toPt.lng) * 1.25
        : 0;
      addStep({
        kind: "car",
        transport: info.vehicleLabel || info.serviceKind || "자차",
        destName: (toPt && toPt.name) || (info.alight && info.alight.name) || "도착지",
        timeText: `${formatMinutes(move.min || info.mainMin || 0)}${distKm > 0 ? `(${formatDistCompact(distKm)})` : ""}`,
        min: move.min || info.mainMin || 0,
        color: "#475569",
        destLat: (toPt && toPt.lat) ?? (info.alight && info.alight.lat),
        destLng: (toPt && toPt.lng) ?? (info.alight && info.alight.lng)
      });
      return assignDistinctStepColors(steps);
    }

    // 1) 출발지 → 승차지 연계 구간
    if (info.accessFrom) {
      pushAccessSteps(info.accessFrom, info.board && info.board.name, info.board && info.board.lat, info.board && info.board.lng);
    } else if (info.board && typeof info.board.distanceKm === "number" && info.board.distanceKm >= 0.04) {
      pushWalk(info.board.name, info.board.distanceKm, undefined, info.board.lat, info.board.lng, false);
    }

    // 2) 본선 구간 (지하철 노선별 분할 + 환승역 스탑 또는 시외버스 · KTX · 항공 · 시내버스)
    if (Array.isArray(info.subwayLegs) && info.subwayLegs.length) {
      for (let li = 0; li < info.subwayLegs.length; li++) {
        const sl = info.subwayLegs[li];
        const meta = inferSubwayMeta(sl.lineName, sl.lineId, sl.region, sl.fromLat ?? (fromPt && fromPt.lat), sl.fromLng ?? (fromPt && fromPt.lng));
        if (li > 0) {
          const prevSl = info.subwayLegs[li - 1];
          const prevMeta = inferSubwayMeta(prevSl.lineName, prevSl.lineId, prevSl.region, prevSl.toLat ?? sl.fromLat, prevSl.toLng ?? sl.fromLng);
          const xLat = typeof sl.fromLat === "number" ? sl.fromLat : prevSl.toLat;
          const xLng = typeof sl.fromLng === "number" ? sl.fromLng : prevSl.toLng;
          const xName = sl.fromName || prevSl.toName || "환승역";
          addStep({
            kind: "transfer",
            transport: `환승 (${prevSl.lineName} → ${sl.lineName})`,
            fromLineId: prevMeta.lineId || prevSl.lineId,
            toLineId: meta.lineId || sl.lineId,
            fromLineName: prevSl.lineName,
            toLineName: sl.lineName,
            fromColor: resolveOfficialSubwayColor(prevMeta.lineId || prevSl.lineId, prevSl.lineName, prevSl.color),
            toColor: resolveOfficialSubwayColor(meta.lineId || sl.lineId, sl.lineName, sl.color),
            region: meta.region || prevMeta.region,
            fromName: xName,
            fromLat: xLat,
            fromLng: xLng,
            destName: xName,
            destLat: xLat,
            destLng: xLng,
            timeText: "환승 약 4분",
            min: 4,
            color: resolveOfficialSubwayColor(meta.lineId || sl.lineId, sl.lineName, sl.color),
            pts: typeof xLat === "number" && typeof xLng === "number"
              ? [{ name: xName, lat: xLat, lng: xLng }, { name: xName, lat: xLat, lng: xLng }]
              : undefined
          });
        }
        addStep({
          kind: "subway",
          lineId: meta.lineId || sl.lineId,
          region: meta.region,
          transport: sl.headwayMin ? `${sl.lineName} / ${sl.headwayMin}분` : sl.lineName,
          fromName: sl.fromName,
          fromLat: sl.fromLat,
          fromLng: sl.fromLng,
          destName: sl.toName,
          timeText: `${formatMinutes(sl.rideMin)}(${sl.stopsCount}정거장)`,
          min: sl.rideMin,
          stopsCount: sl.stopsCount,
          color: resolveOfficialSubwayColor(meta.lineId || sl.lineId, sl.lineName, sl.color || info.lineColor),
          destLat: sl.toLat,
          destLng: sl.toLng,
          pts: Array.isArray(sl.stations) && sl.stations.length >= 2 ? sl.stations : undefined
        });
      }
    } else {
      const hw = parseHeadwayMin(info.headwayText);
      const baseLabel = String(info.vehicleLabel || info.serviceKind || move.by || "대중교통").trim();
      const transport = hw ? `${baseLabel} / ${hw}분` : baseLabel;
      const mainMin = info.mainMin || move.min || 0;
      const isLegacySubway = /지하철|도시철도|호선/.test(`${info.serviceKind || ""} ${move.by || ""} ${info.lineName || ""}`);
      let estStops = typeof info.stopsCount === "number" ? info.stopsCount : undefined;
      let extraSuffix = estStops ? `(${estStops}정거장)` : "";
      if (
        !estStops &&
        !isLegacySubway &&
        move.mode === "bus" &&
        /시내버스|광역버스/.test(info.serviceKind || "") &&
        info.board && info.alight &&
        typeof info.board.lat === "number" && typeof info.alight.lat === "number"
      ) {
        const km = haversineKm(info.board.lat, info.board.lng, info.alight.lat, info.alight.lng);
        if (km >= 0.3) {
          estStops = Math.max(1, Math.round(km / 0.65));
          extraSuffix = `(${estStops}정거장)`;
        }
      }
      const subMeta = isLegacySubway
        ? inferSubwayMeta(`${baseLabel} ${info.lineName || ""} ${move.by || ""}`, info.lineId, info.region, (info.board && info.board.lat) ?? (fromPt && fromPt.lat), (info.board && info.board.lng) ?? (fromPt && fromPt.lng))
        : null;
      addStep({
        kind: isLegacySubway ? "subway" : (move.mode === "train" ? "train" : move.mode === "plane" ? "plane" : "bus"),
        lineId: subMeta ? (subMeta.lineId || undefined) : undefined,
        region: subMeta ? (subMeta.region || undefined) : undefined,
        routeNo: info.routeNo,
        routeStart: info.routeStart,
        routeEnd: info.routeEnd,
        transport,
        fromName: (info.board && info.board.name) || undefined,
        fromLat: info.board && info.board.lat,
        fromLng: info.board && info.board.lng,
        destName: (info.alight && info.alight.name) || (toPt && toPt.name) || "도착지",
        timeText: mainMin ? `${formatMinutes(mainMin)}${extraSuffix}` : (info.durationText || ""),
        min: mainMin,
        stopsCount: estStops,
        color: isLegacySubway
          ? resolveOfficialSubwayColor(subMeta && subMeta.lineId, `${baseLabel} ${info.lineName || ""} ${move.by || ""}`, info.lineColor)
          : (info.lineColor || (move.mode === "train" ? "#0f766e" : move.mode === "plane" ? "#7c3aed" : "#2563eb")),
        destLat: (info.alight && info.alight.lat) ?? (toPt && toPt.lat),
        destLng: (info.alight && info.alight.lng) ?? (toPt && toPt.lng),
        pts: Array.isArray(info.ridePts) && info.ridePts.length >= 2 ? info.ridePts : undefined,
        rideStops: Array.isArray(info.rideStops) && info.rideStops.length >= 2 ? info.rideStops : undefined,
        fullRoutePts: Array.isArray(info.fullRoutePts) && info.fullRoutePts.length >= 2 ? info.fullRoutePts : undefined,
        fullRouteStops: Array.isArray(info.fullRouteStops) && info.fullRouteStops.length >= 2 ? info.fullRouteStops : undefined
      });
    }

    // 3) 하차지 → 도착지 연계 구간
    if (info.accessTo) {
      pushAccessSteps(info.accessTo, toPt && toPt.name, toPt && toPt.lat, toPt && toPt.lng);
    } else if (info.alight && typeof info.alight.distanceKm === "number" && info.alight.distanceKm >= 0.04) {
      pushWalk((toPt && toPt.name) || "도착지", info.alight.distanceKm, undefined, toPt && toPt.lat, toPt && toPt.lng, false);
    }

    return assignDistinctStepColors(steps);
  }

  return {
    TRANSIT_BASE,
    TRANSIT_CACHE,
    MODES,
    ACCESS_MODE_LABELS,
    withRo,
    formatMinutes,
    formatDurationHHMM,
    formatAccessNote,
    selectedAccessOption,
    recalcMoveWithAccess,
    applyDepartureToMove,
    applyVehicleLabelToMove,
    buildMoveSteps,
    OFFICIAL_SUBWAY_LINE_COLORS,
    resolveOfficialSubwayColor,
    snapSubwayStationsToTrack,
    findSubwayConnection,
    hydrateMoveSubway,
    inferSubwayMeta,
    loadSubwayRegionMap,
    findKrLocalBusRoute,
    buildKrLocalBusCorridor,
    fetchOsrmRoute,
    isShipMove,
    recommendRoutes,
    getCatalog,
    onTransitEvent,
    prefetchTransit,
    downloadTransitNow,
    stopTransitDownload,
    getTransitPrefetchState,
    ensureCountryTransitReady,
    removeTransitCountry,
    refreshTransitCountry
  };
})();
