/**
 * @file modules/features/map-demo.js
 * @module SiteModules.MapDemo
 * @description iseohyun.com 지도 예시(map.html). WebApp Common GUI 「지도」 표준(plans 기준)에 따라
 *   iseohyun/geo 실제 행정구역 경계(kr/1 시도 + kr/2 부산·경남 시군구 + 세계지도 이웃 땅)와
 *   1°×1° 큰길 그래프(A* 경로 · 확대 시 큰길 배경)를 공유 경계 한 겹으로 그리고,
 *   양산 → 부산역 → 거제시청 → 통영시장 → 창원실내수영장 이동 노트를
 *   행정구역 보기(SVG)와 지도 API 보기(Leaflet + OpenStreetMap) 두 방식으로 표시한다.
 * @requires SiteModules.Header, SiteModules.Icons, SiteModules.Settings
 * @exports mount, ROUTE_STOPS
 */

window.SiteModules = window.SiteModules || {};

window.SiteModules.MapDemo = (function () {
  const GEO_BASE = "https://iseohyun.github.io/geo/";
  const GEO_CACHE = "geo-v1";

  // 예시 이동 노트 (3일 일정):
  //   1일차: 양산 → 부산역 → 거제시청
  //   2일차: 거제시청 → 통영시장
  //   3일차: 통영시장 → 창원실내수영장
  const ROUTE_DAYS = [
    { day: 1, title: "1일차", color: "#1e88e5", summary: "양산 → 부산역 → 거제시청", legs: [0, 1], stops: [0, 1, 2] },
    { day: 2, title: "2일차", color: "#00897b", summary: "거제시청 → 통영시장", legs: [2], stops: [2, 3] },
    { day: 3, title: "3일차", color: "#fb8c00", summary: "통영시장 → 창원실내수영장", legs: [3], stops: [3, 4] }
  ];

  const ROUTE_STOPS = [
    {
      id: "yangsan",
      order: 1,
      day: 1,
      name: "양산",
      region: "경남 양산시",
      time: "1일차 09:00",
      lat: 35.3350,
      lng: 129.0372,
      note: "1일차 출발. 양산 시내에서 부산 방면으로 이동을 시작합니다."
    },
    {
      id: "busan-station",
      order: 2,
      day: 1,
      name: "부산역",
      region: "부산 동구",
      time: "1일차 10:10",
      lat: 35.1152,
      lng: 129.0422,
      note: "1일차 경유. 부산역에서 거제 방면으로 이동합니다."
    },
    {
      id: "geoje-city-hall",
      order: 3,
      day: 1,
      kind: "stay",
      name: "거제시청",
      region: "경남 거제시",
      time: "1일차 11:40",
      lat: 34.8806,
      lng: 128.6211,
      note: "1일차 숙소 · 2일차 출발지. 거제시청(고현) 일대 가상 숙소에 머뭅니다.",
      stay: {
        id: "stay-geoje",
        name: "거제시청 오션뷰 스테이 (가상 숙소)",
        site: "아고다",
        bookingUrl: "https://www.agoda.com/",
        phone: "055-639-3000",
        guestName: "서현",
        guestNameEn: "SEOHYUN LEE",
        bookingNo: "AGD-2026-1221-8842",
        pin: "4910",
        checkIn: "1일차",
        checkInFrom: "15:00",
        checkInTo: "22:00",
        checkOut: "2일차",
        checkOutBy: "11:00",
        nights: 1,
        address: "경상남도 거제시 계룡로 125 (고현동)",
        addressEn: "125 Gyeryong-ro, Geoje-si, Gyeongsangnam-do",
        price: 128000,
        currency: "KRW",
        vatIncluded: true,
        payment: "prepaid",
        email: "stay-demo@iseohyun.com",
        room: "스탠다드 더블 (오션뷰 · 금연)",
        breakfast: true,
        cancelPolicy: "체크인 24시간 전까지 무료 취소"
      }
    },
    {
      id: "tongyeong-market",
      order: 4,
      day: 2,
      name: "통영시장",
      region: "경남 통영시",
      time: "2일차 11:00",
      lat: 34.8442,
      lng: 128.4254,
      note: "2일차 도착 · 3일차 출발지. 거제에서 통영 중앙전통시장으로 이동합니다."
    },
    {
      id: "changwon-pool",
      order: 5,
      day: 3,
      name: "창원실내수영장",
      region: "경남 창원시",
      time: "3일차 10:30",
      lat: 35.2323,
      lng: 128.6634,
      note: "3일차 도착. 통영에서 창원실내수영장으로 이동해 일정을 마무리합니다."
    }
  ];

  const DEFAULT_ROUTE_DAYS = JSON.parse(JSON.stringify(ROUTE_DAYS));
  const DEFAULT_ROUTE_STOPS = JSON.parse(JSON.stringify(ROUTE_STOPS));
  const DAY_COLORS = ["#1e88e5", "#00897b", "#fb8c00", "#8e24aa", "#e53935", "#3949ab", "#00acc1"];

  const MIN_ZOOM = 0.06;
  const MAX_ZOOM = 24;
  // 표준(rules/map.md): 위도 1°당 화면 260px 미만으로 축소(전국·주변국 조망 수준)되면 도로를 표시·요청하지 않는다
  const ROAD_MIN_PX_PER_DEG = 260;
  const ROAD_RETRY_MS = 30000;

  // ---------- 이름표 충돌 회피 배치 (plans/src/components/callouts.ts 표준) ----------
  const CO_DOT_R = 11;
  const CO_RADII = [30, 44, 62, 84, 110, 140];
  const CO_ANGLES = [0, -25, 25, -50, 50, -72, 72];
  const CO_PAD = 2;

  function coOverlaps(a, b) {
    return a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  }
  function coCrosses(a, b) {
    const side = (s, x, y) => Math.sign((s[2] - s[0]) * (y - s[1]) - (s[3] - s[1]) * (x - s[0]));
    return side(b, a[0], a[1]) * side(b, a[2], a[3]) < 0 && side(a, b[0], b[1]) * side(a, b[2], b[3]) < 0;
  }
  function coSegHitsBox(seg, b) {
    const [x1, y1, x2, y2] = seg;
    let t0 = 0, t1 = 1;
    const dx = x2 - x1, dy = y2 - y1;
    const p = [-dx, dx, -dy, dy];
    const q = [x1 - b.x0, b.x1 - x1, y1 - b.y0, b.y1 - y1];
    for (let i = 0; i < 4; i++) {
      if (p[i] === 0) { if (q[i] < 0) return false; continue; }
      const t = q[i] / p[i];
      if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
    return true;
  }
  function coDistToSeg(px, py, seg) {
    const [x1, y1, x2, y2] = seg;
    const dx = x2 - x1, dy = y2 - y1;
    const len = dx * dx + dy * dy;
    const t = len ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len)) : 0;
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }
  function coSegGap(a, b) {
    if (coCrosses(a, b)) return 0;
    return Math.min(coDistToSeg(a[0], a[1], b), coDistToSeg(a[2], a[3], b), coDistToSeg(b[0], b[1], a), coDistToSeg(b[2], b[3], a));
  }
  function coBoxHitsCircle(b, cx, cy, r) {
    const nx = Math.max(b.x0, Math.min(cx, b.x1));
    const ny = Math.max(b.y0, Math.min(cy, b.y1));
    return (nx - cx) * (nx - cx) + (ny - cy) * (ny - cy) < r * r;
  }
  function coAngleGap(a, b) {
    const d = Math.abs(a - b) % (2 * Math.PI);
    return d > Math.PI ? 2 * Math.PI - d : d;
  }
  function placeCallouts(spots, routeSegs, keep, fontScale) {
    const out = spots.map(() => null);
    const boxes = [];
    const leaders = [];
    const segBox = routeSegs.map(([x1, y1, x2, y2]) => ({
      x0: Math.min(x1, x2), y0: Math.min(y1, y2), x1: Math.max(x1, x2), y1: Math.max(y1, y2)
    }));
    const touch = (a, b) => a.x0 <= b.x1 && b.x0 <= a.x1 && a.y0 <= b.y1 && b.y0 <= a.y1;
    const ownDirs = spots.map(({ x, y }) => {
      const dirs = [];
      for (const [x1, y1, x2, y2] of routeSegs) {
        if (Math.hypot(x1 - x, y1 - y) < 2) dirs.push(Math.atan2(y2 - y1, x2 - x1));
        else if (Math.hypot(x2 - x, y2 - y) < 2) dirs.push(Math.atan2(y1 - y2, x1 - x2));
      }
      return dirs;
    });
    const crowd = spots.map((s) => spots.filter((o) => o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 80).length);
    const away = spots.map((s) => {
      let vx = 0, vy = 0;
      for (const o of spots) {
        const d2 = (s.x - o.x) * (s.x - o.x) + (s.y - o.y) * (s.y - o.y);
        if (o === s || d2 > 6400 || d2 < 0.01) continue;
        vx += (s.x - o.x) / d2;
        vy += (s.y - o.y) / d2;
      }
      return Math.hypot(vx, vy) > 1e-4 ? Math.atan2(vy, vx) : null;
    });
    const order = spots.map((_, i) => i)
      .filter((i) => spots[i].label)
      .sort((a, b) => Number(!!spots[b].first) - Number(!!spots[a].first) || crowd[b] - crowd[a] || a - b);

    const charW = 11 * fontScale;
    const h = 15 * fontScale;
    for (const i of order) {
      const { x, y, label } = spots[i];
      const w = label.length * charW + 6;
      let best = null;
      for (const r of CO_RADII) {
        if (best && best.cost < r) break;
        for (const deg of CO_ANGLES) {
          for (const side of [1, -1]) {
            const t = ((side > 0 ? deg : 180 - deg) * Math.PI) / 180;
            const ax = x + r * Math.cos(t);
            const ay = y + r * Math.sin(t);
            const box = side > 0
              ? { x0: ax - CO_PAD, y0: ay - h - CO_PAD, x1: ax + w + CO_PAD, y1: ay + 2 + CO_PAD }
              : { x0: ax - w - CO_PAD, y0: ay - h - CO_PAD, x1: ax + CO_PAD, y1: ay + 2 + CO_PAD };
            const p0 = [x + (CO_DOT_R + 1) * Math.cos(t), y + (CO_DOT_R + 1) * Math.sin(t)];
            const lead = [p0[0], p0[1], ax, ay];
            const leadBox = { x0: Math.min(p0[0], ax), y0: Math.min(p0[1], ay), x1: Math.max(p0[0], ax), y1: Math.max(p0[1], ay) };
            if (spots.some((o) => coBoxHitsCircle(box, o.x, o.y, CO_DOT_R + 2))) continue;
            if (boxes.some((b) => coOverlaps(b, box))) continue;
            if (routeSegs.some((s, k) => touch(segBox[k], box) && coSegHitsBox(s, box))) continue;
            if (leaders.some((s) => coSegHitsBox(s, box))) continue;
            if (spots.some((o, j) => j !== i && coDistToSeg(o.x, o.y, lead) < CO_DOT_R + 2)) continue;
            if (boxes.some((b) => coSegHitsBox(lead, b))) continue;
            let cost = r + (side < 0 ? 8 : 0) + Math.abs(deg) * 0.15;
            for (const s of leaders) {
              const gap = coSegGap(s, lead);
              if (gap === 0) cost += 400;
              else if (gap < 10) cost += 30;
            }
            routeSegs.forEach((s, k) => {
              if (touch(segBox[k], leadBox) && coCrosses(s, lead)) cost += 45;
            });
            if (ownDirs[i].some((d) => coAngleGap(d, t) < 0.26)) cost += 60;
            if (away[i] != null) cost += 18 * (1 - Math.cos(coAngleGap(away[i], t)));
            if (keep && (box.x0 < keep.x0 || box.x1 > keep.x1 || box.y0 < keep.y0 || box.y1 > keep.y1)) cost += 300;
            if (!best || cost < best.cost) best = { cost, c: { ax, ay, side, w, p0, box } };
          }
        }
      }
      if (!best) continue;
      out[i] = best.c;
      boxes.push(best.c.box);
      leaders.push([best.c.p0[0], best.c.p0[1], best.c.ax, best.c.ay]);
    }
    return out;
  }

  // 오프라인 · 초기 로딩 중 대체용 부울경 간략 윤곽
  const FALLBACK_FEATURES = [
    {
      properties: { code: "48", name: "경상남도", shortName: "경남", center: [128.55, 35.25] },
      geometry: {
        type: "MultiPolygon",
        coordinates: [
          [[
            [128.12, 35.48], [128.48, 35.56], [128.92, 35.52], [129.18, 35.44],
            [129.12, 35.28], [128.95, 35.19], [128.82, 35.12], [128.65, 35.08],
            [128.56, 35.18], [128.46, 35.02], [128.34, 34.83], [128.46, 34.82],
            [128.48, 34.92], [128.32, 34.96], [128.14, 34.95], [128.08, 35.20], [128.12, 35.48]
          ]],
          [[
            [128.54, 34.97], [128.68, 35.01], [128.75, 34.92], [128.71, 34.78],
            [128.60, 34.74], [128.51, 34.81], [128.50, 34.90], [128.54, 34.97]
          ]]
        ]
      }
    },
    {
      properties: { code: "26", name: "부산광역시", shortName: "부산", center: [129.04, 35.18] },
      geometry: {
        type: "Polygon",
        coordinates: [[
          [128.88, 35.25], [129.12, 35.28], [129.24, 35.20], [129.16, 35.12],
          [129.06, 35.07], [128.97, 35.06], [128.88, 35.10], [128.84, 35.18], [128.88, 35.25]
        ]]
      }
    }
  ];

  // 기준 화면 좌표계 (기본은 부울경 이동 경로, 다른 나라/BYOS 일정 전환 시 동적 재계산)
  const SVG_W = 800;
  const SVG_H = 550;
  const PAD = 24;
  const DEFAULT_BOUNDS = { minLng: 128.16, maxLng: 129.28, minLat: 34.70, maxLat: 35.48 };
  const proj = {
    bounds: { ...DEFAULT_BOUNDS },
    midCos: 1,
    spanX: 1,
    spanY: 1,
    baseScale: 1,
    originX: 0,
    originY: 0
  };

  function setProjectionBounds(b) {
    const minLat = Math.max(-82, Math.min(82, b.minLat));
    const maxLat = Math.max(minLat + 0.08, Math.min(83, b.maxLat));
    const minLng = b.minLng;
    const maxLng = Math.max(minLng + 0.08, b.maxLng);
    proj.bounds = { minLng, maxLng, minLat, maxLat };
    proj.midCos = Math.max(0.2, Math.cos(((minLat + maxLat) / 2) * Math.PI / 180));
    proj.spanX = (maxLng - minLng) * proj.midCos;
    proj.spanY = maxLat - minLat;
    proj.baseScale = Math.min((SVG_W - PAD * 2) / proj.spanX, (SVG_H - PAD * 2) / proj.spanY);
    proj.originX = (SVG_W - proj.spanX * proj.baseScale) / 2;
    proj.originY = (SVG_H - proj.spanY * proj.baseScale) / 2;
  }

  function fitProjectionToStops(stops, useDefaultKrBounds) {
    if (useDefaultKrBounds || !stops || !stops.length) {
      setProjectionBounds(DEFAULT_BOUNDS);
      return;
    }
    let minLng = Infinity, maxLng = -Infinity, minLat = Infinity, maxLat = -Infinity;
    for (const s of stops) {
      if (typeof s.lng !== "number" || typeof s.lat !== "number") continue;
      if (s.lng < minLng) minLng = s.lng;
      if (s.lng > maxLng) maxLng = s.lng;
      if (s.lat < minLat) minLat = s.lat;
      if (s.lat > maxLat) maxLat = s.lat;
    }
    if (!Number.isFinite(minLng)) {
      setProjectionBounds(DEFAULT_BOUNDS);
      return;
    }
    const rawLngSpan = Math.max(0.45, maxLng - minLng);
    const rawLatSpan = Math.max(0.35, maxLat - minLat);
    const padLng = Math.max(0.18, rawLngSpan * 0.28);
    const padLat = Math.max(0.14, rawLatSpan * 0.28);
    const cLng = (minLng + maxLng) / 2;
    const cLat = (minLat + maxLat) / 2;
    const halfLng = Math.max(rawLngSpan / 2 + padLng, 0.45);
    const halfLat = Math.max(rawLatSpan / 2 + padLat, 0.35);
    setProjectionBounds({
      minLng: cLng - halfLng,
      maxLng: cLng + halfLng,
      minLat: cLat - halfLat,
      maxLat: cLat + halfLat
    });
  }

  setProjectionBounds(DEFAULT_BOUNDS);

  function project(lng, lat) {
    return [
      proj.originX + (lng - proj.bounds.minLng) * proj.midCos * proj.baseScale,
      proj.originY + (proj.bounds.maxLat - lat) * proj.baseScale
    ];
  }

  function unproject(x, y) {
    return [
      proj.bounds.minLng + (x - proj.originX) / (proj.midCos * proj.baseScale),
      proj.bounds.maxLat - (y - proj.originY) / proj.baseScale
    ];
  }

  function polygonsOf(feature) {
    const g = feature && feature.geometry;
    if (!g) return [];
    return g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  }

  // ---------- 공유 경계 위상 (plans/src/components/regionEdges.ts 기준) ----------
  function buildEdges(features) {
    const ids = new Map();
    const xs = [];
    const ys = [];
    const idOf = (c) => {
      const key = `${c[0]},${c[1]}`;
      let id = ids.get(key);
      if (id === undefined) {
        id = xs.length;
        ids.set(key, id);
        const [x, y] = project(c[0], c[1]);
        xs.push(x);
        ys.push(y);
      }
      return id;
    };

    const ringIds = [];
    const ringOwner = [];
    features.forEach((f, fi) => {
      for (const poly of polygonsOf(f)) {
        for (const r of poly) {
          const out = [];
          for (const c of r) {
            const id = idOf(c);
            if (out[out.length - 1] !== id) out.push(id);
          }
          while (out.length > 1 && out[0] === out[out.length - 1]) out.pop();
          if (out.length < 3) continue;
          ringIds.push(out);
          ringOwner.push(fi);
        }
      }
    });

    const N = xs.length;
    const segOf = new Map();
    const sa = [];
    const sb = [];
    const use = [];
    const sum = [];
    const sq = [];
    const ringSegs = ringIds.map((r, ri) => {
      const k = ri + 1;
      return r.map((a, i) => {
        const b = r[(i + 1) % r.length];
        const key = a < b ? a * N + b : b * N + a;
        let s = segOf.get(key);
        if (s === undefined) {
          s = sa.length;
          segOf.set(key, s);
          sa.push(a);
          sb.push(b);
          use.push(0);
          sum.push(0);
          sq.push(0);
        }
        use[s]++;
        sum[s] += k;
        sq[s] += k * k;
        return s;
      });
    });
    const S = sa.length;

    const deg = new Int32Array(N);
    const adj0 = new Int32Array(N).fill(-1);
    const adj1 = new Int32Array(N).fill(-1);
    for (let s = 0; s < S; s++) {
      for (const p of [sa[s], sb[s]]) {
        if (deg[p] === 0) adj0[p] = s;
        else if (deg[p] === 1) adj1[p] = s;
        deg[p]++;
      }
    }
    const sameRings = (s, t) => use[s] === use[t] && sum[s] === sum[t] && sq[s] === sq[t];
    const junction = new Uint8Array(N);
    for (let p = 0; p < N; p++) if (deg[p] !== 2 || !sameRings(adj0[p], adj1[p])) junction[p] = 1;

    const segArc = new Int32Array(S).fill(-1);
    const arcIds = [];
    const walk = (start, first) => {
      const a = arcIds.length;
      const pts = [start];
      let p = start;
      let s = first;
      for (;;) {
        segArc[s] = a;
        p = sa[s] === p ? sb[s] : sa[s];
        pts.push(p);
        if (junction[p]) break;
        s = adj0[p] === s ? adj1[p] : adj0[p];
        if (segArc[s] >= 0) break;
      }
      arcIds.push(pts);
    };
    for (let s = 0; s < S; s++) {
      if (segArc[s] >= 0) continue;
      if (junction[sa[s]]) walk(sa[s], s);
      else if (junction[sb[s]]) walk(sb[s], s);
    }
    for (let s = 0; s < S; s++) if (segArc[s] < 0) walk(sa[s], s);

    const ringArcs = ringIds.map((r, ri) => {
      const segs = ringSegs[ri];
      const n = r.length;
      const start = r.findIndex((p) => junction[p] === 1);
      if (start < 0) {
        const a = segArc[segs[0]];
        if (arcIds[a].length - 1 === n) return [a];
      } else {
        const out = [];
        let i = 0;
        while (i < n) {
          const j = (start + i) % n;
          const a = segArc[segs[j]];
          const pts = arcIds[a];
          const m = pts.length - 1;
          const fwd = pts[0] === r[j] && pts[1] === r[(j + 1) % n];
          const back = !fwd && pts[m] === r[j] && pts[m - 1] === r[(j + 1) % n];
          if ((!fwd && !back) || r[(j + m) % n] !== (fwd ? pts[m] : pts[0])) break;
          out.push(fwd ? a : ~a);
          i += m;
        }
        if (i === n) return out;
      }
      arcIds.push([...r, r[0]]);
      return [arcIds.length - 1];
    });

    const arcs = arcIds.map((pts) => {
      const a = new Float64Array(pts.length * 2);
      pts.forEach((p, i) => {
        a[i * 2] = xs[p];
        a[i * 2 + 1] = ys[p];
      });
      return a;
    });
    const arcBox = new Float64Array(arcs.length * 4);
    arcs.forEach((a, i) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let j = 0; j < a.length; j += 2) {
        if (a[j] < x0) x0 = a[j];
        if (a[j] > x1) x1 = a[j];
        if (a[j + 1] < y0) y0 = a[j + 1];
        if (a[j + 1] > y1) y1 = a[j + 1];
      }
      arcBox.set([x0, y0, x1, y1], i * 4);
    });
    const rings = features.map(() => []);
    const boxes = features.map(() => [Infinity, Infinity, -Infinity, -Infinity]);
    ringArcs.forEach((refs, ri) => {
      const box = [Infinity, Infinity, -Infinity, -Infinity];
      for (const ref of refs) {
        const b = (ref < 0 ? ~ref : ref) * 4;
        if (arcBox[b] < box[0]) box[0] = arcBox[b];
        if (arcBox[b + 1] < box[1]) box[1] = arcBox[b + 1];
        if (arcBox[b + 2] > box[2]) box[2] = arcBox[b + 2];
        if (arcBox[b + 3] > box[3]) box[3] = arcBox[b + 3];
      }
      const owner = ringOwner[ri];
      rings[owner].push({ arcs: refs, box });
      const fb = boxes[owner];
      if (box[0] < fb[0]) fb[0] = box[0];
      if (box[1] < fb[1]) fb[1] = box[1];
      if (box[2] > fb[2]) fb[2] = box[2];
      if (box[3] > fb[3]) fb[3] = box[3];
    });
    return { arcs, arcBox, rings, boxes };
  }

  // ---------- 행정 지도명 충돌 회피 · 생략 알고리즘 (표준: rules/map.md) ----------
  const ADMIN_DIRS = [
    [0, -1], [0, 1], [1, 0], [-1, 0],
    [0.707, -0.707], [-0.707, -0.707], [0.707, 0.707], [-0.707, 0.707]
  ];

  function pointInRing(x, y, ring) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1];
      const xj = ring[j][0], yj = ring[j][1];
      if (((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)) {
        inside = !inside;
      }
    }
    return inside;
  }

  function pointInFeature(lng, lat, feature) {
    for (const poly of polygonsOf(feature)) {
      if (!poly.length || !pointInRing(lng, lat, poly[0])) continue;
      let inHole = false;
      for (let h = 1; h < poly.length; h++) {
        if (pointInRing(lng, lat, poly[h])) { inHole = true; break; }
      }
      if (!inHole) return true;
    }
    return false;
  }

  function estimateAdminLabelWidth(text, fontPx, wideTracking) {
    let units = 0;
    for (let i = 0; i < text.length; i++) {
      units += text.charCodeAt(i) < 128 ? 0.62 : 1.05;
    }
    const track = wideTracking ? text.length * fontPx * 0.08 : 0;
    return units * fontPx + track + 6;
  }

  /**
   * 행정 지도명(시도 · 주변국 · 시군구) 배치:
   * 1) 플랜(경유지 핀 · 이름표 · 끌줄 · 경로선)과 먼저 배치된 행정명을 장애물로 삼아 겹침 검사
   * 2) 겹치면 해당 행정구역 육지 내부에서 8방향 동심원 오프셋으로 우선 회피
   * 3) 구역이 너무 작게 축소되었거나 회피 자리가 여의치 않으면 출력을 생략
   */
  function placeAdminLabels(candidates, visPx, pxScale, planBoxes, planLeaders, routeSegsPx) {
    const occupied = [...planBoxes];
    const order = [...candidates].sort((a, b) => a.tier - b.tier || b.areaPx - a.areaPx);
    const placed = [];

    const hitsObstacle = (box) => {
      if (box.x0 < visPx.x0 || box.x1 > visPx.x1 || box.y0 < visPx.y0 || box.y1 > visPx.y1) return true;
      for (let i = 0; i < occupied.length; i++) {
        if (coOverlaps(occupied[i], box)) return true;
      }
      for (let i = 0; i < planLeaders.length; i++) {
        if (coSegHitsBox(planLeaders[i], box)) return true;
      }
      for (let i = 0; i < routeSegsPx.length; i++) {
        if (coSegHitsBox(routeSegsPx[i], box)) return true;
      }
      return false;
    };

    const makeBox = (tx, ty, tw, fontPx) => ({
      x0: tx - tw / 2 - 4,
      y0: ty - fontPx * 1.0 - 2,
      x1: tx + tw / 2 + 4,
      y1: ty + fontPx * 0.34 + 2
    });

    for (const c of order) {
      const tw = estimateAdminLabelWidth(c.text, c.fontPx, c.tier === 1);
      const th = c.fontPx * 1.34;
      // 축소되어 구역 자체가 이름표보다 현저히 작아지면(인접 구역·바다로 삐져나옴) 생략
      if (c.sw < tw * 0.55 || c.sh < th * 0.55) continue;

      const maxShift = Math.min(Math.max(c.sw, c.sh) * 0.42, 76);
      const radii = [0];
      for (const mult of [0.95, 1.75, 2.55, 3.4]) {
        const r = th * mult;
        if (r <= maxShift) radii.push(r);
      }

      let chosen = null;
      for (const r of radii) {
        if (r === 0) {
          const b = makeBox(c.ax, c.ay, tw, c.fontPx);
          if (!hitsObstacle(b)) {
            chosen = { x: c.ax, y: c.ay, box: b, shifted: false };
            break;
          }
          continue;
        }
        for (let d = 0; d < ADMIN_DIRS.length; d++) {
          const tx = c.ax + ADMIN_DIRS[d][0] * r;
          const ty = c.ay + ADMIN_DIRS[d][1] * r;
          if (tx < c.regPx[0] || tx > c.regPx[2] || ty < c.regPx[1] || ty > c.regPx[3]) continue;
          const b = makeBox(tx, ty, tw, c.fontPx);
          if (hitsObstacle(b)) continue;
          // 회피 이동 시 자기 행정구역 육지 밖(바다 · 타 구역)으로 이탈하지 않는지 확인
          const [lng, lat] = unproject(tx / pxScale, ty / pxScale);
          if (!pointInFeature(lng, lat, c.feature)) continue;
          chosen = { x: tx, y: ty, box: b, shifted: true };
          break;
        }
        if (chosen) break;
      }

      if (!chosen) continue;
      occupied.push(chosen.box);
      placed.push({ ...c, x: chosen.x / pxScale, y: chosen.y / pxScale, shifted: chosen.shifted });
    }
    return placed;
  }

  function drawEdges(topo, fr) {
    const { arcs, arcBox } = topo;
    const tol2 = fr.tol * fr.tol;
    const meets = (x0, y0, x1, y1) => x0 <= fr.x1 && x1 >= fr.x0 && y0 <= fr.y1 && y1 >= fr.y0;
    const thinned = new Map();
    const thin = (i) => {
      const hit = thinned.get(i);
      if (hit) return hit;
      const a = arcs[i];
      const n = a.length / 2;
      let out = [a[0], a[1]];
      let lx = a[0];
      let ly = a[1];
      for (let j = 1; j < n - 1; j++) {
        const x = a[j * 2];
        const y = a[j * 2 + 1];
        if ((x - lx) * (x - lx) + (y - ly) * (y - ly) < tol2) continue;
        out.push(x, y);
        lx = x;
        ly = y;
      }
      out.push(a[n * 2 - 2], a[n * 2 - 1]);
      if (out.length < 8 && n >= 4 && a[0] === a[n * 2 - 2] && a[1] === a[n * 2 - 1]) {
        const k1 = Math.round((n - 1) / 3);
        const k2 = Math.round(((n - 1) * 2) / 3);
        out = [a[0], a[1], a[k1 * 2], a[k1 * 2 + 1], a[k2 * 2], a[k2 * 2 + 1], a[0], a[1]];
      }
      thinned.set(i, out);
      return out;
    };
    const num = (v) => v.toFixed(fr.digits);

    let edges = "";
    for (let i = 0; i < arcs.length; i++) {
      const b = i * 4;
      if (!meets(arcBox[b], arcBox[b + 1], arcBox[b + 2], arcBox[b + 3])) continue;
      const p = thin(i);
      edges += `M${num(p[0])},${num(p[1])}`;
      for (let j = 2; j < p.length; j += 2) edges += `L${num(p[j])},${num(p[j + 1])}`;
    }

    const fills = topo.rings.map((rings) => {
      let d = "";
      for (const ring of rings) {
        if (!meets(ring.box[0], ring.box[1], ring.box[2], ring.box[3])) continue;
        let k = 0;
        let part = "";
        ring.arcs.forEach((ref, ai) => {
          const p = thin(ref < 0 ? ~ref : ref);
          const m = p.length / 2;
          const end = ai === ring.arcs.length - 1 ? m - 1 : m;
          for (let t = k ? 1 : 0; t < end; t++) {
            const j = ref < 0 ? m - 1 - t : t;
            part += `${k ? "L" : "M"}${num(p[j * 2])},${num(p[j * 2 + 1])}`;
            k++;
          }
        });
        if (k >= 3) d += `${part}Z`;
      }
      return d;
    });
    return { fills, edges };
  }

  // ---------- 지도 자료 저장소 (iseohyun/geo) ----------
  const memJson = new Map();
  let catalogPromise = null;

  async function fetchGeoJson(relPath, hash) {
    const key = hash ? `${relPath}?v=${hash}` : relPath;
    if (memJson.has(key)) return memJson.get(key);
    const url = GEO_BASE + key;
    const cacheUrl = GEO_BASE + relPath;
    let cache = null;
    try {
      if (typeof caches !== "undefined") cache = await caches.open(GEO_CACHE);
    } catch (_) { /* ignore */ }

    if (cache && hash) {
      try {
        const hit = await cache.match(cacheUrl);
        if (hit && hit.headers.get("x-geo-hash") === hash) {
          const data = await hit.json();
          memJson.set(key, data);
          return data;
        }
      } catch (_) { /* ignore */ }
    }

    const res = await fetch(url, hash ? {} : { cache: "no-cache" });
    if (!res.ok) throw new Error(`geo HTTP ${res.status}: ${relPath}`);
    const text = await res.text();
    const data = JSON.parse(text);
    memJson.set(key, data);
    if (cache && hash) {
      cache.put(cacheUrl, new Response(text, {
        headers: { "content-type": "application/json", "x-geo-hash": hash }
      })).catch(() => {});
    }
    return data;
  }

  function getCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetchGeoJson("catalog.json", null).catch((err) => {
        catalogPromise = null;
        throw err;
      });
    }
    return catalogPromise;
  }

  async function loadAdminGeo(cc, level, parent) {
    const cat = await getCatalog();
    const entry = cat.countries && cat.countries[cc] && cat.countries[cc].admin;
    if (!entry || entry.status !== "ready") return null;
    const manifest = await fetchGeoJson(entry.manifest, entry.hash);
    const dir = entry.manifest.replace(/manifest\.json$/, "");
    const same = manifest.files.filter((f) => f.level === level && (level < 2 || parent === undefined || f.parent === parent));
    if (!same.length) return null;
    const detail = same.find((f) => f.lod === "detail");
    const lite = same.find((f) => f.lod === "lite");
    // 캐나다(7.4MB) 등 초대형 detail 파일은 lite가 있으면 우선 선택해 전환 지연을 방지한다
    let picked = detail || same[0];
    if (level === 1 && detail && lite && (detail.gz || 0) > 900000) picked = lite;
    if (level >= 2 && (picked.gz || 0) > 1200000) return null;
    return fetchGeoJson(dir + picked.file, picked.hash);
  }

  async function loadWorldLite() {
    const cat = await getCatalog();
    const files = cat.world && cat.world.files;
    if (!files || !files.length) return null;
    const picked = files.find((f) => f.lod === "lite") || files[0];
    return fetchGeoJson(picked.path, picked.hash);
  }

  // ---------- 1°×1° 큰길 그래프 & A* 길 찾기 (plans/src/services/roads.ts 기준) ----------
  const Q = 1e5;
  const MIN_ROUTE_M = 1500;
  const MAX_SNAP_M = 5000;
  const MAX_DETOUR = 4;
  const FACTOR = [0.55, 0.75, 1, 0.8, 0.9, 1.1, 1.15, 1.2];
  const MIN_FACTOR = 0.55;
  const RAD = Math.PI / 180;
  const EARTH_M = 6371008.8;

  function meters(aLat, aLng, bLat, bLng) {
    const k = Math.cos(((aLat + bLat) / 2) * RAD);
    return Math.hypot((bLng - aLng) * RAD * k, (bLat - aLat) * RAD) * EARTH_M;
  }

  const roadGraph = {
    key: new Map(),
    x: [],
    y: [],
    adj: [],
    eu: [],
    ev: [],
    ec: [],
    elen: [],
    egeo: [],
    addedCells: new Set(),
    inFlightCells: new Set(),
    failedCells: new Map(), // cell -> timestamp
    ver: 0,
    compVer: -1,
    comp: new Int32Array(0)
  };

  function nodeKey(x, y) {
    return (x + 20000000) * 20000000 + (y + 10000000);
  }

  function addRoadTile(t) {
    const ids = new Array(t.n.length / 2);
    for (let i = 0; i < t.n.length; i += 2) {
      const x = t.n[i];
      const y = t.n[i + 1];
      const k = nodeKey(x, y);
      let id = roadGraph.key.get(k);
      if (id === undefined) {
        id = roadGraph.x.length;
        roadGraph.key.set(k, id);
        roadGraph.x.push(x);
        roadGraph.y.push(y);
        roadGraph.adj.push([]);
      }
      ids[i / 2] = id;
    }
    const e = t.e;
    for (let i = 0; i < e.length;) {
      const u = ids[e[i]];
      const v = ids[e[i + 1]];
      const k = e[i + 4];
      const geo = new Int32Array(k * 2);
      let px = roadGraph.x[u];
      let py = roadGraph.y[u];
      for (let j = 0; j < k; j++) {
        px += e[i + 5 + j * 2];
        py += e[i + 6 + j * 2];
        geo[j * 2] = px;
        geo[j * 2 + 1] = py;
      }
      const id = roadGraph.eu.length;
      roadGraph.eu.push(u);
      roadGraph.ev.push(v);
      roadGraph.ec.push(e[i + 2]);
      roadGraph.elen.push(e[i + 3]);
      roadGraph.egeo.push(geo);
      roadGraph.adj[u].push(id);
      if (v !== u) roadGraph.adj[v].push(id);
      i += 5 + k * 2;
    }
    roadGraph.ver++;
  }

  async function loadRoadCells(bbox) {
    const cat = await getCatalog();
    if (!cat.roads) return 0;
    const manifest = await fetchGeoJson(cat.roads.manifest, cat.roads.hash);
    const dir = cat.roads.manifest.replace(/manifest\.json$/, "");
    const t = manifest.tile || 1;
    const [x0, y0, x1, y1] = bbox;
    const now = Date.now();
    const cells = manifest.files.filter((f) => {
      if (!f.cell) return false;
      const [lat, lng] = f.cell.split("_").map(Number);
      return lng + t > x0 && lng < x1 && lat + t > y0 && lat < y1;
    });
    const toFetch = cells.filter((f) => {
      if (roadGraph.addedCells.has(f.cell) || roadGraph.inFlightCells.has(f.cell)) return false;
      const failedAt = roadGraph.failedCells.get(f.cell);
      if (failedAt && now - failedAt < ROAD_RETRY_MS) return false;
      return true;
    });
    if (!toFetch.length) return 0;
    toFetch.forEach((f) => roadGraph.inFlightCells.add(f.cell));
    const results = await Promise.allSettled(toFetch.map((f) => fetchGeoJson(dir + f.file, f.hash)));
    let addedNow = 0;
    results.forEach((r, idx) => {
      const cell = toFetch[idx].cell;
      roadGraph.inFlightCells.delete(cell);
      if (r.status === "fulfilled" && r.value) {
        roadGraph.failedCells.delete(cell);
        if (!roadGraph.addedCells.has(cell)) {
          roadGraph.addedCells.add(cell);
          addRoadTile(r.value);
          addedNow++;
        }
      } else {
        roadGraph.failedCells.set(cell, Date.now());
      }
    });
    return addedNow;
  }

  function getComponents() {
    if (roadGraph.compVer === roadGraph.ver) return roadGraph.comp;
    const N = roadGraph.x.length;
    const comp = new Int32Array(N).fill(-1);
    let c = 0;
    const st = [];
    for (let s = 0; s < N; s++) {
      if (comp[s] >= 0) continue;
      comp[s] = c;
      st.push(s);
      while (st.length) {
        const u = st.pop();
        for (const id of roadGraph.adj[u]) {
          const v = roadGraph.eu[id] === u ? roadGraph.ev[id] : roadGraph.eu[id];
          if (comp[v] < 0) {
            comp[v] = c;
            st.push(v);
          }
        }
      }
      c++;
    }
    roadGraph.comp = comp;
    roadGraph.compVer = roadGraph.ver;
    return comp;
  }

  function nearestNodes(p, maxM, limit = 16) {
    const dLat = maxM / 111000;
    const dLng = dLat / Math.max(0.2, Math.cos(p.lat * RAD));
    const y0 = (p.lat - dLat) * Q, y1 = (p.lat + dLat) * Q;
    const x0 = (p.lng - dLng) * Q, x1 = (p.lng + dLng) * Q;
    const out = [];
    for (let i = 0; i < roadGraph.x.length; i++) {
      const x = roadGraph.x[i];
      const y = roadGraph.y[i];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      const d = meters(p.lat, p.lng, y / Q, x / Q);
      if (d <= maxM) out.push({ id: i, d });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, limit);
  }

  function astar(s, t) {
    const N = roadGraph.x.length;
    const dist = new Float64Array(N).fill(Infinity);
    const via = new Int32Array(N).fill(-1);
    const done = new Uint8Array(N);
    const tLat = roadGraph.y[t] / Q;
    const tLng = roadGraph.x[t] / Q;
    const h = (n) => meters(roadGraph.y[n] / Q, roadGraph.x[n] / Q, tLat, tLng) * MIN_FACTOR;
    const hf = [];
    const hn = [];
    const push = (f, n) => {
      let i = hf.length;
      hf.push(f);
      hn.push(n);
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (hf[p] <= hf[i]) break;
        [hf[p], hf[i]] = [hf[i], hf[p]];
        [hn[p], hn[i]] = [hn[i], hn[p]];
        i = p;
      }
    };
    const pop = () => {
      const n = hn[0];
      const lf = hf.pop();
      const ln = hn.pop();
      if (hf.length) {
        hf[0] = lf;
        hn[0] = ln;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          const r = l + 1;
          let m = i;
          if (l < hf.length && hf[l] < hf[m]) m = l;
          if (r < hf.length && hf[r] < hf[m]) m = r;
          if (m === i) break;
          [hf[m], hf[i]] = [hf[i], hf[m]];
          [hn[m], hn[i]] = [hn[i], hn[m]];
          i = m;
        }
      }
      return n;
    };
    dist[s] = 0;
    push(h(s), s);
    while (hf.length) {
      const u = pop();
      if (done[u]) continue;
      done[u] = 1;
      if (u === t) break;
      for (const id of roadGraph.adj[u]) {
        const v = roadGraph.eu[id] === u ? roadGraph.ev[id] : roadGraph.eu[id];
        if (done[v]) continue;
        const nd = dist[u] + roadGraph.elen[id] * (FACTOR[roadGraph.ec[id]] || 1);
        if (nd < dist[v]) {
          dist[v] = nd;
          via[v] = id;
          push(nd + h(v), v);
        }
      }
    }
    if (!done[t]) return null;
    const out = [];
    for (let n = t; n !== s;) {
      const id = via[n];
      out.push(id);
      n = roadGraph.eu[id] === n ? roadGraph.ev[id] : roadGraph.eu[id];
    }
    return out.reverse();
  }

  function findRoadPathSync(a, b) {
    const direct = meters(a.lat, a.lng, b.lat, b.lng);
    if (direct < MIN_ROUTE_M || !roadGraph.x.length) return null;
    const maxSnap = Math.min(MAX_SNAP_M, direct * 0.4);
    const na = nearestNodes(a, maxSnap);
    const nb = nearestNodes(b, maxSnap);
    if (!na.length || !nb.length) return null;
    const cp = getComponents();
    let best = null;
    for (const x of na) {
      for (const y of nb) {
        if (cp[x.id] === cp[y.id] && (!best || x.d + y.d < best.d)) best = { s: x.id, t: y.id, d: x.d + y.d };
      }
    }
    if (!best || best.d >= direct) return null;
    const ids = best.s === best.t ? [] : astar(best.s, best.t);
    if (!ids) return null;
    const pts = [{ lat: a.lat, lng: a.lng }];
    const pushNode = (n) => pts.push({ lat: roadGraph.y[n] / Q, lng: roadGraph.x[n] / Q });
    let cur = best.s;
    pushNode(cur);
    let len = best.d;
    for (const id of ids) {
      const fwd = roadGraph.eu[id] === cur;
      const geo = roadGraph.egeo[id];
      const k = geo.length / 2;
      for (let j = 0; j < k; j++) {
        const q = fwd ? j : k - 1 - j;
        pts.push({ lat: geo[q * 2 + 1] / Q, lng: geo[q * 2] / Q });
      }
      cur = fwd ? roadGraph.ev[id] : roadGraph.eu[id];
      pushNode(cur);
      len += roadGraph.elen[id];
    }
    pts.push({ lat: b.lat, lng: b.lng });
    if (len > direct * MAX_DETOUR + 2000) return null;
    return pts;
  }

  function roadLinesIn(s, w, n, e, maxClass) {
    const S = s * Q, W = w * Q, N = n * Q, E = e * Q;
    const inBox = (x, y) => x >= W && x <= E && y >= S && y <= N;
    const out = [];
    for (let id = 0; id < roadGraph.eu.length; id++) {
      const c = roadGraph.ec[id];
      if (c > maxClass) continue;
      const u = roadGraph.eu[id];
      const v = roadGraph.ev[id];
      const geo = roadGraph.egeo[id];
      let inside = inBox(roadGraph.x[u], roadGraph.y[u]) || inBox(roadGraph.x[v], roadGraph.y[v]);
      for (let j = 0; !inside && j < geo.length; j += 2) inside = inBox(geo[j], geo[j + 1]);
      if (!inside) continue;
      const pts = [[roadGraph.x[u] / Q, roadGraph.y[u] / Q]];
      for (let j = 0; j < geo.length; j += 2) pts.push([geo[j] / Q, geo[j + 1] / Q]);
      pts.push([roadGraph.x[v] / Q, roadGraph.y[v] / Q]);
      out.push({ c, pts });
    }
    return out;
  }

  function externalMapUrl(stop, countryCode) {
    const Settings = window.SiteModules && window.SiteModules.Settings;
    const app = (Settings && Settings.get && Settings.get("mapApp")) || "naver";
    const cc = (stop && stop.country) || countryCode || "kr";
    const q = encodeURIComponent(stop.name);
    if (app === "apple") return `https://maps.apple.com/?ll=${stop.lat},${stop.lng}&q=${q}`;
    if (app === "google" || cc !== "kr") return `https://www.google.com/maps/search/?api=1&query=${stop.lat},${stop.lng}`;
    if (app === "kakao") return `https://map.kakao.com/link/map/${q},${stop.lat},${stop.lng}`;
    return `https://map.naver.com/p/search/${q}?c=14.00,0,0,0,dh`;
  }

  let leafletPromise = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (!leafletPromise) {
      leafletPromise = new Promise((resolve, reject) => {
        if (!document.getElementById("leaflet-css")) {
          const link = document.createElement("link");
          link.id = "leaflet-css";
          link.rel = "stylesheet";
          link.href = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
          document.head.appendChild(link);
        }
        const script = document.createElement("script");
        script.src = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
        script.onload = () => (window.L ? resolve(window.L) : reject(new Error("Leaflet 로드 실패")));
        script.onerror = () => reject(new Error("Leaflet 스크립트 로드 실패"));
        document.head.appendChild(script);
      }).catch((err) => {
        leafletPromise = null;
        throw err;
      });
    }
    return leafletPromise;
  }

  function icon(name) {
    const Icons = window.SiteModules && window.SiteModules.Icons;
    return Icons && Icons.html ? Icons.html(name) : "";
  }

  function mount(container) {
    if (!container) return;
    if (window.SiteModules && window.SiteModules.Icons) window.SiteModules.Icons.ensureSprite();

    let destroyed = false;
    const Settings = window.SiteModules && window.SiteModules.Settings;
    const isMobileInit = window.innerWidth <= 600;
    const savedLayer = Settings && Settings.get ? Settings.get("mapLayer") : "admin";
    const savedRoad = Settings && Settings.get ? Number(Settings.get("mapRoadLevel")) : 1;
    const savedLegend = Settings && Settings.get ? Settings.get("mapShowLegend") : "auto";
    const savedTitlebar = Settings && Settings.get ? Settings.get("mapShowTitlebar") : "true";
    const savedMapFont = Settings && Settings.get ? parseFloat(Settings.get("mapFontScale")) : 1;
    const savedLayout = Settings && Settings.get ? Settings.get("mapLayout") : "auto";
    const savedVOrder = Settings && Settings.get ? Settings.get("mapVerticalOrder") : "map-first";
    const savedSplitSide = Settings && Settings.get ? Settings.get("mapSplitSide") : "left";
    const savedSplitW = Settings && Settings.get ? parseInt(Settings.get("mapSplitWidth"), 10) : NaN;
    const savedSplitH = Settings && Settings.get ? parseInt(Settings.get("mapSplitHeight"), 10) : NaN;

    const state = {
      layer: savedLayer === "satellite" ? "satellite" : "admin", // 'admin'(행정구역도, 기본) | 'satellite'(위성지도)
      locked: isMobileInit, // 모바일: 잠금 기본 / 기타: 언락 기본
      roadLevel: Number.isNaN(savedRoad) ? 1 : savedRoad, // 0(숨김) | 1(고속·국도) | 2(주요 도로까지)
      mapFontScale: Number.isNaN(savedMapFont) ? 1 : savedMapFont,
      layout: ["auto", "vertical", "split"].includes(savedLayout) ? savedLayout : "auto",
      verticalOrder: savedVOrder === "plan-first" ? "plan-first" : "map-first",
      splitSide: savedSplitSide === "right" ? "right" : "left",
      splitWidth: Number.isNaN(savedSplitW) ? 0 : savedSplitW,
      splitHeight: Number.isNaN(savedSplitH) ? 0 : savedSplitH,
      zoom: 1,
      panX: 0,
      panY: 0,
      selectedDay: 0, // 0(전체) | 1 | 2 | 3
      selectedId: ROUTE_STOPS[0].id,
      collapsedDays: new Set(), // 기본 펼침 (표준)
      editMode: false, // 상단 헤더 편집 버튼(i-edit) 토글
      editingKey: null, // "day:stopId" (plans 인라인 편집)
      confirmDelete: false, // 편집 모드 하단 일정 삭제 확인 창
      isReadOnlyShare: false, // 공유 링크로 연 읽기 전용 상태
      shareRef: null, // 공유 참조 원문(z:... | url:... | gd:... | od:...)
      shareRefType: null, // "gd" | "od" | "url" | "z" | null
      showLegend: savedLegend === "auto" ? !isMobileInit : savedLegend === "true",
      showTitlebar: savedTitlebar !== "false", // 기본 켜기 (표준)
      fullscreen: false,
      playing: false,
      progress: 0, // 0 ~ ROUTE_STOPS.length - 1
      openSettings: false,
      hasRealGeo: false,
      hasRoads: false
    };

    // 이전 방문에서 BYOS JSON을 불러왔더라도 기본 예시 상태로 깨끗하게 복원
    ROUTE_DAYS.splice(0, ROUTE_DAYS.length, ...JSON.parse(JSON.stringify(DEFAULT_ROUTE_DAYS)));
    ROUTE_STOPS.splice(0, ROUTE_STOPS.length, ...JSON.parse(JSON.stringify(DEFAULT_ROUTE_STOPS)));
    setProjectionBounds(DEFAULT_BOUNDS);

    // 지리 데이터 (초기에는 간략 윤곽, 비동기로 iseohyun/geo 실제 경계 · 세계지도 · 도로 로드)
    const geoData = {
      provinces: FALLBACK_FEATURES,
      provTopo: buildEdges(FALLBACK_FEATURES),
      subs: [],
      subTopo: null,
      foreign: [],
      foreignTopo: null
    };
    let worldFeaturesCache = null;
    let lastHydratedCC = "";
    let geoLoadSeq = 0;

    function rebuildGeoTopos() {
      geoData.provTopo = geoData.provinces && geoData.provinces.length ? buildEdges(geoData.provinces) : null;
      geoData.subTopo = geoData.subs && geoData.subs.length ? buildEdges(geoData.subs) : null;
      geoData.foreignTopo = geoData.foreign && geoData.foreign.length ? buildEdges(geoData.foreign) : null;
    }

    // 구간별 경로 좌표 (초기에는 직선, 도로 그래프 로드 후 A* 실제 큰길 경로로 갱신)
    let projectedStops = ROUTE_STOPS.map((s) => {
      const [x, y] = project(s.lng, s.lat);
      return { ...s, x, y };
    });

    function makeLeg(ptsLatLng) {
      const pts = ptsLatLng.map((p) => {
        const [x, y] = project(p.lng, p.lat);
        return { lat: p.lat, lng: p.lng, x, y };
      });
      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
      }
      return { pts, cum, total: cum[cum.length - 1] || 1 };
    }

    let routeLegs = [];
    for (let i = 0; i < ROUTE_STOPS.length - 1; i++) {
      routeLegs.push(makeLeg([ROUTE_STOPS[i], ROUTE_STOPS[i + 1]]));
    }

    let rafId = null;
    let lastTs = 0;
    let lockToastTimer = null;
    let roadFetchTimer = null;
    let leafletMap = null;
    let leafletMarkers = new Map();
    let leafletRouteLayer = null;

    container.innerHTML = `
      <div class="map-demo-layout" id="map-demo-layout" data-layout="vertical" data-vorder="${state.verticalOrder}" data-side="${state.splitSide}">
        <section class="cg-map-card" id="map-demo-card" aria-label="이동 경로 지도">
          <div class="cg-map-titlebar" id="map-titlebar" ${state.showTitlebar ? "" : "hidden"}>
            <button type="button" class="cg-map-tb-btn" id="map-tb-prev" title="이전 일정" aria-label="이전 일정">${icon("chevron-left")}</button>
            <div class="cg-map-tb-main" id="map-tb-main"></div>
            <button type="button" class="cg-map-tb-btn" id="map-tb-next" title="다음 일정" aria-label="다음 일정">${icon("chevron-right")}</button>
          </div>
          <div class="cg-map-body" id="map-demo-body">
            <svg class="cg-map-svg${state.locked ? " is-still" : ""}" id="map-demo-svg" viewBox="0 0 ${SVG_W} ${SVG_H}" role="img" aria-label="양산에서 창원실내수영장 이동 경로 지도"></svg>
            <div class="cg-map-api${state.locked ? " is-locked" : ""}" id="map-demo-api" hidden></div>

            <div class="cg-map-controls" role="toolbar" aria-label="지도 조작">
              <button type="button" class="cg-map-ctl" id="map-btn-lock" title="${state.locked ? "지도 잠금 해제" : "지도 잠금"}" aria-label="${state.locked ? "지도 잠금 해제" : "지도 잠금"}" aria-pressed="${state.locked}">${icon(state.locked ? "lock" : "unlock")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-full" title="크게보기" aria-label="크게보기" aria-pressed="false">${icon("maximize")}</button>
              <hr class="cg-map-ctl-sep">
              <button type="button" class="cg-map-ctl" id="map-btn-reset" title="초기화" aria-label="초기화">${icon("rotate-ccw")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-layer" title="위성지도 보기" aria-label="위성지도 보기" aria-pressed="false">${icon("layers")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-settings" title="지도 설정" aria-label="지도 설정" aria-expanded="false">${icon("gear")}</button>
              <hr class="cg-map-ctl-sep">
              <button type="button" class="cg-map-ctl" id="map-btn-play" title="재생" aria-label="재생" aria-pressed="false">${icon("play")}</button>
            </div>

            <div class="cg-map-pop" id="map-pop-settings" hidden>
              <div class="cg-map-pop-title">도로 표시</div>
              <div class="cg-map-pop-seg">
                <button type="button" class="cg-map-pop-circle" data-road-level="0" title="도로 숨김" aria-label="도로 숨김" aria-pressed="false">0</button>
                <button type="button" class="cg-map-pop-circle" data-road-level="1" title="도로 1단계" aria-label="도로 1단계" aria-pressed="true">1</button>
                <button type="button" class="cg-map-pop-circle" data-road-level="2" title="도로 2단계" aria-label="도로 2단계" aria-pressed="false">2</button>
              </div>
              <label class="cg-map-pop-chk"><input type="checkbox" id="map-chk-legend" ${state.showLegend ? "checked" : ""}> 범례 표시</label>
            </div>

            <div class="cg-map-tip" id="map-demo-tip" hidden></div>
            <div class="cg-map-toast-slot" id="map-lock-toast" hidden>
              <div class="cg-map-toast" role="status">
                <span>지도가 잠겨 있습니다</span>
                <button type="button" class="cg-map-toast-btn" id="map-unlock-quick">켜기</button>
              </div>
            </div>
            <div class="cg-map-corner">
              <div class="cg-map-legend" id="map-demo-legend" ${state.showLegend ? "" : "hidden"}>
                ${ROUTE_DAYS.map((d) => `
                  <button type="button" class="cg-map-legend-row map-legend-day-btn" data-legend-day="${d.day}" aria-pressed="false">
                    <i class="cg-map-swatch" style="background:${d.color}"></i>
                    <span>${d.title}</span>
                  </button>
                `).join("")}
              </div>
            </div>
          </div>
          <button type="button" class="map-corner-resizer" id="map-corner-resizer" title="드래그해 지도 크기 조절 (더블클릭 초기화)" aria-label="지도 크기 조절"></button>
        </section>

        <aside class="map-notes" aria-label="일정 목록">
          <div class="map-byos-banner" id="map-byos-banner" hidden>
            <div class="map-byos-banner-main" id="map-byos-banner-text"></div>
            <div class="map-byos-banner-actions">
              <button type="button" class="pill-btn" id="map-byos-copy-local" hidden>내 저장소로 복사</button>
              <button type="button" class="pill-btn" id="map-byos-check-update" hidden>업데이트 확인</button>
              <button type="button" class="pill-btn" id="map-byos-apply-update" hidden>업데이트 반영</button>
              <button type="button" class="pill-btn" id="map-byos-unlink" hidden>연결 해제</button>
              <button type="button" class="pill-btn" id="map-byos-reset-demo">기본 예시로</button>
            </div>
          </div>
          <input type="file" id="map-byos-import" accept=".json,application/json" hidden>
          <div class="map-notes-list" id="map-notes-list"></div>
          <div class="map-danger-zone" id="map-danger-zone" hidden></div>
        </aside>
      </div>
    `;

    const escHtml = (str) => String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

    const layoutEl = container.querySelector("#map-demo-layout");
    const card = container.querySelector("#map-demo-card");
    const bodyEl = container.querySelector("#map-demo-body");
    const cornerResizer = container.querySelector("#map-corner-resizer");
    const titlebarEl = container.querySelector("#map-titlebar");
    const tbPrevBtn = container.querySelector("#map-tb-prev");
    const tbNextBtn = container.querySelector("#map-tb-next");
    const tbMainEl = container.querySelector("#map-tb-main");
    const svg = container.querySelector("#map-demo-svg");
    const apiEl = container.querySelector("#map-demo-api");
    const tipEl = container.querySelector("#map-demo-tip");
    const legendEl = container.querySelector("#map-demo-legend");
    const lockToastEl = container.querySelector("#map-lock-toast");
    const byosBannerEl = container.querySelector("#map-byos-banner");
    const byosBannerTextEl = container.querySelector("#map-byos-banner-text");
    const byosCopyLocalBtn = container.querySelector("#map-byos-copy-local");
    const byosCheckUpdateBtn = container.querySelector("#map-byos-check-update");
    const byosApplyUpdateBtn = container.querySelector("#map-byos-apply-update");
    const byosUnlinkBtn = container.querySelector("#map-byos-unlink");
    const byosResetBtn = container.querySelector("#map-byos-reset-demo");
    const byosImportInput = container.querySelector("#map-byos-import");
    const notesList = container.querySelector("#map-notes-list");
    const dangerZoneEl = container.querySelector("#map-danger-zone");
    const lockBtn = container.querySelector("#map-btn-lock");
    const fullBtn = container.querySelector("#map-btn-full");
    const layerBtn = container.querySelector("#map-btn-layer");
    const settingsBtn = container.querySelector("#map-btn-settings");
    const playBtn = container.querySelector("#map-btn-play");
    const settingsPop = container.querySelector("#map-pop-settings");
    const legendChk = container.querySelector("#map-chk-legend");

    function currentFrame() {
      const vw = SVG_W / state.zoom;
      const vh = SVG_H / state.zoom;
      const vx = (SVG_W - vw) / 2 - state.panX;
      const vy = (SVG_H - vh) / 2 - state.panY;
      // 표준(rules/map.md 「경계선 그리기」): viewBox 비율과 다른 컨테이너(크게보기 · 모바일)에서
      // 인접 육지가 잘려 바다로 보이지 않도록 SVG 실제 표시 크기(clientWidth × clientHeight)로 가시 영역을 역산한다.
      const bodyEl = container.querySelector("#map-demo-body");
      const cw = svg.clientWidth || (bodyEl && bodyEl.clientWidth) || SVG_W;
      const ch = svg.clientHeight || (bodyEl && bodyEl.clientHeight) || SVG_H;
      const scale = Math.min(cw / vw, ch / vh) || 1;
      const visW = cw / scale;
      const visH = ch / scale;
      const visX0 = vx + (vw - visW) / 2;
      const visY0 = vy + (vh - visH) / 2;
      const margin = 40 / scale;
      const tol = 1.2 / scale;
      const digits = state.zoom >= 8 ? 2 : 1;
      return { vx, vy, vw, vh, scale, x0: visX0 - margin, y0: visY0 - margin, x1: visX0 + visW + margin, y1: visY0 + visH + margin, tol, digits };
    }

    function syncPopUI() {
      settingsPop.hidden = !state.openSettings;
      settingsBtn.setAttribute("aria-expanded", String(state.openSettings));
      settingsBtn.classList.toggle("is-on", state.openSettings);
      const isSat = state.layer === "satellite";
      layerBtn.setAttribute("aria-pressed", String(isSat));
      layerBtn.title = isSat ? "행정구역도 보기" : "위성지도 보기";
      layerBtn.setAttribute("aria-label", layerBtn.title);
      settingsPop.querySelectorAll("[data-road-level]").forEach((b) => {
        b.setAttribute("aria-pressed", String(Number(b.dataset.roadLevel) === state.roadLevel));
      });
      legendChk.checked = state.showLegend;
    }

    function setLocked(next) {
      state.locked = !!next;
      svg.classList.toggle("is-still", state.locked);
      apiEl.classList.toggle("is-locked", state.locked);
      lockBtn.setAttribute("aria-pressed", String(state.locked));
      lockBtn.innerHTML = icon(state.locked ? "lock" : "unlock");
      lockBtn.title = state.locked ? "지도 잠금 해제" : "지도 잠금";
      lockBtn.setAttribute("aria-label", lockBtn.title);
      if (!state.locked) {
        lockToastEl.hidden = true;
        if (lockToastTimer) { clearTimeout(lockToastTimer); lockToastTimer = null; }
      }
      if (leafletMap) {
        const fn = state.locked ? "disable" : "enable";
        leafletMap.dragging[fn]();
        leafletMap.scrollWheelZoom[fn]();
        leafletMap.touchZoom[fn]();
        leafletMap.doubleClickZoom[fn]();
      }
    }

    function flashLockToast() {
      lockToastEl.hidden = false;
      if (lockToastTimer) clearTimeout(lockToastTimer);
      lockToastTimer = setTimeout(() => { lockToastEl.hidden = true; }, 2200);
    }

    function pointOnLeg(leg, frac) {
      if (!leg || !leg.pts || !leg.pts.length) return { x: 0, y: 0, idx: 0 };
      const target = Math.max(0, Math.min(1, frac)) * (leg.total || 1);
      let lo = 0;
      let hi = leg.cum.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (leg.cum[mid] <= target) lo = mid;
        else hi = mid;
      }
      const segLen = leg.cum[hi] - leg.cum[lo] || 1;
      const r = (target - leg.cum[lo]) / segLen;
      const a = leg.pts[lo];
      const b = leg.pts[hi];
      return { x: a.x + (b.x - a.x) * r, y: a.y + (b.y - a.y) * r, idx: lo };
    }

    function legPathD(leg, upToFrac) {
      const pts = leg.pts;
      if (!pts.length) return "";
      if (upToFrac === undefined || upToFrac >= 1) {
        let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
        for (let i = 1; i < pts.length; i++) d += `L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
        return d;
      }
      if (upToFrac <= 0) return "";
      const p = pointOnLeg(leg, upToFrac);
      let d = `M${pts[0].x.toFixed(1)},${pts[0].y.toFixed(1)}`;
      for (let i = 1; i <= p.idx; i++) d += `L${pts[i].x.toFixed(1)},${pts[i].y.toFixed(1)}`;
      d += `L${p.x.toFixed(1)},${p.y.toFixed(1)}`;
      return d;
    }

    function renderSvg() {
      const fr = currentFrame();
      // 표준(rules/map.md): 확대 · 축소 · 창 크기와 무관하게 레이블과 점이 항상 일정한 화면 px 크기를 유지하도록
      // 실제 화면 축척(fr.scale = CSS px / SVG unit)의 역수를 사용한다.
      const inv = 1 / (fr.scale || 1);
      const fScale = state.mapFontScale || 1;

      // 1. 이웃 나라(세계지도: plans처럼 축소 시 주변국 경계 표시)
      let foreignMarkup = "";
      if (geoData.foreignTopo) {
        const fDraw = drawEdges(geoData.foreignTopo, fr);
        foreignMarkup = fDraw.fills.map((d, i) => {
          if (!d) return "";
          const prop = geoData.foreign[i].properties || {};
          return `<path class="cg-map-foreign" d="${d}" data-region="${prop.name || ""}"/>`;
        }).join("");
      }

      // 2. 시도 면 · 공유 경계선 + 시군구 경계선(plans와 동일: 면 따로, 경계선 한 겹)
      let provFills = "";
      let provEdges = "";
      if (geoData.provTopo) {
        const provDraw = drawEdges(geoData.provTopo, fr);
        provFills = provDraw.fills.map((d, i) => {
          if (!d) return "";
          const prop = geoData.provinces[i].properties || {};
          return `<path class="cg-map-area" d="${d}" data-region="${prop.name || ""}"/>`;
        }).join("");
        provEdges = provDraw.edges || "";
      }

      let subEdgesMarkup = "";
      if (geoData.subTopo) {
        const subDraw = drawEdges(geoData.subTopo, fr);
        if (subDraw.edges) {
          subEdgesMarkup = `<path class="cg-map-edge cg-map-edge-sub" d="${subDraw.edges}"/>`;
        }
      }

      // 3. 도로 배경 (일정 축척 미만으로 축소하면 숨김 · 가시 영역 이동 시 동적 1°×1° 칸 로딩)
      const pxPerDeg = (fr.scale || 1) * proj.baseScale;
      const showRoadsAtZoom = state.roadLevel > 0 && pxPerDeg >= ROAD_MIN_PX_PER_DEG;
      let roadsMarkup = "";
      if (showRoadsAtZoom) {
        const [wLng, nLat] = unproject(fr.x0, fr.y0);
        const [eLng, sLat] = unproject(fr.x1, fr.y1);
        scheduleVisibleRoads(wLng, sLat, eLng, nLat);
        if (state.hasRoads || roadGraph.eu.length > 0) {
          const maxClass = state.roadLevel === 1 ? 1 : 2;
          const lines = roadLinesIn(sLat, wLng, nLat, eLng, maxClass);
          let dM = "", dT = "", dP = "";
          for (const item of lines) {
            let seg = "";
            for (let i = 0; i < item.pts.length; i++) {
              const [px, py] = project(item.pts[i][0], item.pts[i][1]);
              seg += `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`;
            }
            if (item.c === 0) dM += seg;
            else if (item.c === 1) dT += seg;
            else dP += seg;
          }
          roadsMarkup =
            (dP ? `<path class="cg-map-road cg-map-road-p" d="${dP}"/>` : "") +
            (dT ? `<path class="cg-map-road cg-map-road-t" d="${dT}"/>` : "") +
            (dM ? `<path class="cg-map-road cg-map-road-m" d="${dM}"/>` : "");
        }
      }

      // 4. 이동 경로 (.cg-map-seg-case 표면색 테두리 + .cg-map-seg 강조/재생선)
      const isPlayback = state.playing || state.progress > 0;
      const clampedProg = Math.max(0, Math.min(routeLegs.length, state.progress || 0));
      const curLegIdx = Math.max(0, Math.min(routeLegs.length - 1, Math.floor(clampedProg)));
      const curLegFrac = Math.max(0, Math.min(1, clampedProg - curLegIdx));
      const activeDayObj = state.selectedDay ? ROUTE_DAYS.find((d) => d.day === state.selectedDay) : null;

      let routeCases = "";
      let routeLines = "";
      let moverMarkup = "";

      routeLegs.forEach((leg, idx) => {
        const fullD = legPathD(leg);
        const legDay = ROUTE_DAYS.find((d) => d.legs.includes(idx));
        const dayColorStyle = !isPlayback && legDay ? ` style="stroke:${legDay.color}"` : "";
        const dimCls = activeDayObj && !activeDayObj.legs.includes(idx) ? " cg-map-dim" : "";
        let cls = "";
        if (isPlayback) {
          if (idx < curLegIdx || state.progress >= routeLegs.length) cls = " is-played";
          else if (idx === curLegIdx) cls = " is-now";
        }
        routeCases += `<path class="cg-map-seg-case${cls === " is-now" ? " is-now" : ""}${dimCls}" d="${fullD}"/>`;
        if (isPlayback && idx === curLegIdx && state.progress < routeLegs.length) {
          routeLines += `<path class="cg-map-seg${dimCls}" d="${fullD}"/>`;
          const partialD = legPathD(leg, curLegFrac);
          if (partialD) routeLines += `<path class="cg-map-seg is-now${dimCls}" d="${partialD}"/>`;
        } else {
          routeLines += `<path class="cg-map-seg${cls}${dimCls}" d="${fullD}"${dayColorStyle}/>`;
        }
      });

      if (isPlayback && routeLegs.length) {
        const activeLeg = clampedProg >= routeLegs.length
          ? routeLegs[routeLegs.length - 1]
          : routeLegs[curLegIdx];
        const frac = clampedProg >= routeLegs.length ? 1 : curLegFrac;
        const pt = pointOnLeg(activeLeg, frac);
        moverMarkup = `<circle class="cg-map-mover" cx="${pt.x.toFixed(1)}" cy="${pt.y.toFixed(1)}" r="${(6.5 * inv).toFixed(2)}"/>`;
      }

      // 5. 경유지 번호 핀 + plans 충돌 회피 알고리즘(callouts.ts) 기반 이름표 · 끌줄 배치
      const pxScale = fr.scale || 1;
      const toPx = (x, y) => [x * pxScale, y * pxScale];
      const toSvg = (px, py) => [px / pxScale, py / pxScale];
      const routeSegsPx = [];
      routeLegs.forEach((leg) => {
        const pts = leg.pts;
        const step = Math.max(1, Math.floor(pts.length / 40));
        for (let i = 0; i < pts.length - 1; i += step) {
          const j = Math.min(pts.length - 1, i + step);
          const a = toPx(pts[i].x, pts[i].y);
          const b = toPx(pts[j].x, pts[j].y);
          routeSegsPx.push([a[0], a[1], b[0], b[1]]);
        }
      });
      const spotsPx = projectedStops.map((s) => {
        const [px, py] = toPx(s.x, s.y);
        return { x: px, y: py, label: s.name, first: s.id === state.selectedId };
      });
      const keepBox = { x0: (fr.x0 + 16 / pxScale) * pxScale, y0: (fr.y0 + 16 / pxScale) * pxScale, x1: (fr.x1 - 16 / pxScale) * pxScale, y1: (fr.y1 - 16 / pxScale) * pxScale };
      const callouts = placeCallouts(spotsPx, routeSegsPx, keepBox, fScale);

      // 6. 행정 지도명(시도 · 주변국 · 시군구) 우선 회피 · 생략 배치 (플랜 핀 · 이름표 · 끌줄 · 경로선 우선)
      const planBoxes = [];
      const planLeaders = [];
      projectedStops.forEach((s, idx) => {
        const [px, py] = toPx(s.x, s.y);
        const pinR = (s.id === state.selectedId ? 12 : 10.5) + 3;
        planBoxes.push({ x0: px - pinR, y0: py - pinR, x1: px + pinR, y1: py + pinR });
        const co = callouts[idx];
        if (co) {
          planBoxes.push({ x0: co.box.x0 - 3, y0: co.box.y0 - 3, x1: co.box.x1 + 3, y1: co.box.y1 + 3 });
          planLeaders.push([co.p0[0], co.p0[1], co.ax, co.ay]);
          planLeaders.push([co.ax, co.ay, co.ax + co.side * co.w, co.ay]);
        }
      });

      const visPx = {
        x0: fr.x0 * pxScale + 6,
        y0: fr.y0 * pxScale + 6,
        x1: fr.x1 * pxScale - 6,
        y1: fr.y1 * pxScale - 6
      };
      const adminCandidates = [];
      const collectAdmin = (features, topo, tier, cls, baseFontPx, strokePx) => {
        if (!features || !topo || !topo.boxes) return;
        const fontPx = baseFontPx * fScale;
        features.forEach((f, i) => {
          const p = f.properties || {};
          const text = p.shortName || p.name || "";
          const fb = topo.boxes[i];
          if (!text || !p.center || !fb || !Number.isFinite(fb[0])) return;
          const regPx = [fb[0] * pxScale, fb[1] * pxScale, fb[2] * pxScale, fb[3] * pxScale];
          if (regPx[2] < visPx.x0 || regPx[0] > visPx.x1 || regPx[3] < visPx.y0 || regPx[1] > visPx.y1) return;
          const [sx, sy] = project(p.center[0], p.center[1]);
          const [ax, ay] = toPx(sx, sy);
          const sw = regPx[2] - regPx[0];
          const sh = regPx[3] - regPx[1];
          adminCandidates.push({
            feature: f,
            tier,
            cls,
            text,
            fontPx,
            strokePx,
            ax,
            ay,
            regPx,
            sw,
            sh,
            areaPx: sw * sh
          });
        });
      };

      collectAdmin(geoData.provinces, geoData.provTopo, 0, "cg-map-label cg-map-label-quiet", 10.5, 3);
      if (geoData.foreignTopo && state.zoom <= 0.75) {
        collectAdmin(geoData.foreign, geoData.foreignTopo, 1, "cg-map-label cg-map-label-foreign", 11.5, 3);
      }
      if (geoData.subTopo && state.zoom >= 1.35) {
        collectAdmin(geoData.subs, geoData.subTopo, 2, "cg-map-label cg-map-label-sub", 9.5, 2.6);
      }

      const placedAdmin = placeAdminLabels(adminCandidates, visPx, pxScale, planBoxes, planLeaders, routeSegsPx);
      const adminLabelsMarkup = placedAdmin.map((lbl) => (
        `<text class="${lbl.cls}" x="${lbl.x.toFixed(1)}" y="${lbl.y.toFixed(1)}" data-shifted="${lbl.shifted ? "1" : "0"}" style="font-size:${(lbl.fontPx * inv).toFixed(2)}px;stroke-width:${(lbl.strokePx * inv).toFixed(2)}px">${lbl.text}</text>`
      )).join("");

      const pinsMarkup = projectedStops.map((s, idx) => {
        const selected = s.id === state.selectedId;
        let cls = "cg-map-stop";
        if (selected) cls += " is-on";
        if (activeDayObj && !activeDayObj.stops.includes(idx)) cls += " cg-map-dim";
        if (isPlayback) {
          const activeStop = Math.floor(state.progress + 0.0001);
          if (idx < activeStop) cls += " is-played";
          else if (idx === activeStop) cls += " is-now";
        }
        const isNow = isPlayback && idx === Math.floor(state.progress + 0.0001);
        const r = ((isNow ? 12 : selected ? 11 : 9.5) * inv).toFixed(2);
        const numSize = (11 * fScale * inv).toFixed(2);
        const lblSize = (11.5 * fScale * inv).toFixed(2);
        const co = callouts[idx];
        let labelMarkup = "";
        if (co) {
          const [p0x, p0y] = toSvg(co.p0[0], co.p0[1]);
          const [ax, ay] = toSvg(co.ax, co.ay);
          const [ux, uy] = toSvg(co.ax + co.side * co.w, co.ay);
          const [tx, ty] = toSvg(co.ax + co.side * 3, co.ay - 4 * fScale);
          const anchor = co.side > 0 ? "start" : "end";
          labelMarkup = `
            <path class="cg-map-leader" d="M${p0x.toFixed(1)},${p0y.toFixed(1)}L${ax.toFixed(1)},${ay.toFixed(1)}L${ux.toFixed(1)},${uy.toFixed(1)}"/>
            <text class="cg-map-stop-label" x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="${anchor}" style="font-size:${lblSize}px;stroke-width:${(3 * inv).toFixed(2)}px">${s.name}</text>
          `;
        }
        return `
          <g class="${cls}" data-stop-id="${s.id}" tabindex="0" role="button" aria-label="${s.order}. ${s.name}">
            <circle class="cg-map-stop-dot" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r}"/>
            <text class="cg-map-stop-num" x="${s.x.toFixed(1)}" y="${s.y.toFixed(1)}" style="font-size:${numSize}px" dy="0.36em">${s.order}</text>
            ${labelMarkup}
          </g>
        `;
      }).join("");

      svg.setAttribute("viewBox", `${fr.vx.toFixed(1)} ${fr.vy.toFixed(1)} ${fr.vw.toFixed(1)} ${fr.vh.toFixed(1)}`);
      svg.innerHTML = `
        <g class="cg-map-layer-foreign">${foreignMarkup}</g>
        <g class="cg-map-layer-areas">${provFills}</g>
        <g class="cg-map-layer-edges">
          ${subEdgesMarkup}
          ${provEdges ? `<path class="cg-map-edge" d="${provEdges}"/>` : ""}
        </g>
        <g class="cg-map-layer-roads">${roadsMarkup}</g>
        <g class="cg-map-layer-labels">${adminLabelsMarkup}</g>
        <g class="cg-map-layer-route">${routeCases}${routeLines}${moverMarkup}</g>
        <g class="cg-map-layer-stops">${pinsMarkup}</g>
      `;
    }

    function renderTitlebar() {
      if (!ROUTE_STOPS.length) {
        titlebarEl.hidden = true;
        return;
      }
      titlebarEl.hidden = !state.showTitlebar;
      const idx = Math.max(0, ROUTE_STOPS.findIndex((s) => s.id === state.selectedId));
      const stop = ROUTE_STOPS[idx];
      if (!stop) {
        titlebarEl.hidden = true;
        return;
      }
      tbPrevBtn.disabled = idx <= 0;
      tbNextBtn.disabled = idx >= ROUTE_STOPS.length - 1;
      tbMainEl.innerHTML = `<strong>${stop.order}. ${stop.name}</strong><span class="cg-map-tb-meta">${stop.time} · ${stop.region} (${idx + 1}/${ROUTE_STOPS.length})</span>`;
    }

    // ---------- plans 표준 2줄 타임라인(PlanTimeline.tsx · branches.ts · planFocus.ts) ----------
    const TL_HEAD_H = 6;
    const TL_DATE_H = 34;
    const TL_ENTRY_H = 40;
    const TL_MOVE_H = 22;
    const TL_EDIT_H = 96;
    const TL_PAD_L = 12;
    const TL_LANE_GAP = 34;
    const TL_PAD_R = 22;
    const TL_AREA_DX = 13;
    const TL_DOT_R = 6;

    function tlLaneSwitch(ax, ay, bx, by) {
      const r = Math.abs(bx - ax) / 2;
      const dir = bx > ax ? 1 : -1;
      const y0 = Math.max(ay, Math.min((ay + by) / 2 - r, by - 2 * r));
      const s1 = dir > 0 ? 0 : 1;
      const s2 = dir > 0 ? 1 : 0;
      return `M${ax},${ay}V${y0}A${r},${r} 0 0 ${s1} ${ax + dir * r},${y0 + r}A${r},${r} 0 0 ${s2} ${bx},${y0 + 2 * r}V${by}`;
    }

    function shortAreaName(stop) {
      if (stop.area && String(stop.area).trim()) return String(stop.area).trim();
      const r = (stop.region || "").trim();
      const m = r.match(/(?:경남|경북|전남|전북|충남|충북|강원|경기)\s+([가-힣]+?)(?:시|군)/);
      if (m) return m[1];
      const parts = r.split(/\s+/).filter(Boolean);
      if (parts.length > 1) return parts[parts.length - 1].slice(0, 5);
      const m2 = r.match(/^([가-힣]{2})/);
      return m2 ? m2[1] : (stop.name || "").slice(0, 3);
    }

    function renderNotes() {
      renderTitlebar();
      syncHeaderFilterUI();
      legendEl.querySelectorAll("[data-legend-day]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(Number(btn.dataset.legendDay) === state.selectedDay));
      });

      if (!ROUTE_STOPS.length) {
        notesList.innerHTML = `
          <div class="map-empty-plan">
            <p>표시할 일정이 없습니다.</p>
            <button type="button" class="pill-btn" id="map-restore-demo-btn">기본 예시 다시 불러오기</button>
          </div>
        `;
        renderDangerZone();
        renderSidebarPlans();
        return;
      }

      const visibleDays = state.selectedDay ? ROUTE_DAYS.filter((d) => d.day === state.selectedDay) : ROUTE_DAYS;
      // 플랫 엔트리 목록 생성 (일차별 경유지)
      const entries = [];
      visibleDays.forEach((dayInfo) => {
        dayInfo.stops.forEach((stopIdx, pos) => {
          const s = ROUTE_STOPS[stopIdx];
          entries.push({
            key: `${dayInfo.day}:${s.id}`,
            day: dayInfo.day,
            dayInfo,
            stop: s,
            stopIdx,
            pos,
            isLastInDay: pos === dayInfo.stops.length - 1,
            nextStop: pos < dayInfo.stops.length - 1 ? ROUTE_STOPS[dayInfo.stops[pos + 1]] : null
          });
        });
      });

      // 큰 이동 기준(planFocus.ts): 전체 최대 거리의 1/4 (1.5 ~ 20km)
      let extentKm = 0;
      for (let i = 0; i < entries.length; i++) {
        for (let j = i + 1; j < entries.length; j++) {
          const d = meters(entries[i].stop.lat, entries[i].stop.lng, entries[j].stop.lat, entries[j].stop.lng) / 1000;
          if (d > extentKm) extentKm = d;
        }
      }
      const moveLimitKm = Math.min(20, Math.max(1.5, extentKm / 4));

      // 구간(group) · 2줄(lane) · 분리/합체(role) 계산
      let splitOpen = false;
      let curLane = 0;
      let groupId = 0;
      let gLat = 0, gLng = 0, gN = 0;
      entries.forEach((item, idx) => {
        const name = item.stop.name || "";
        let role = "trunk";
        if (!splitOpen && name.includes("[일정 분리]")) { splitOpen = true; role = "split"; }
        else if (splitOpen && name.includes("[일정 합체]")) { splitOpen = false; role = "merge"; }
        else if (splitOpen) { role = item.stop.branch || "both"; }
        item.role = role;

        if (idx === 0) {
          gLat = item.stop.lat; gLng = item.stop.lng; gN = 1;
        } else {
          const distKm = meters(gLat, gLng, item.stop.lat, item.stop.lng) / 1000;
          if (distKm > moveLimitKm) {
            groupId++;
            gLat = item.stop.lat; gLng = item.stop.lng; gN = 1;
            if (role === "trunk" || role === "split" || role === "merge") curLane = 1 - curLane;
          } else {
            gLat = (gLat * gN + item.stop.lat) / (gN + 1);
            gLng = (gLng * gN + item.stop.lng) / (gN + 1);
            gN++;
          }
        }
        item.group = groupId;
        item.area = shortAreaName(item.stop);
        item.lane = (role === "L" || role === "both") ? 0 : role === "R" ? 1 : curLane;
      });

      const laneCount = entries.some((e) => e.lane === 1 || e.role === "both") ? 2 : 1;
      const laneX = (l) => TL_PAD_L + l * TL_LANE_GAP;
      const gutter = TL_PAD_L + TL_PAD_R + (laneCount - 1) * TL_LANE_GAP;

      // 줄 배치 (top 좌표 계산)
      const rows = [];
      let top = TL_HEAD_H;
      visibleDays.forEach((dayInfo) => {
        const dayEntries = entries.filter((e) => e.day === dayInfo.day);
        const shut = state.collapsedDays.has(dayInfo.day);
        rows.push({ type: "date", dayInfo, count: dayEntries.length, shut, top });
        top += TL_DATE_H;
        if (shut) return;
        dayEntries.forEach((item) => {
          rows.push({ type: "entry", item, top });
          top += TL_ENTRY_H;
          if (state.editingKey === item.key) {
            rows.push({ type: "editor", item, top });
            top += TL_EDIT_H;
          }
          if (item.nextStop) {
            rows.push({ type: "move", item, top });
            top += TL_MOVE_H;
          }
        });
      });
      const totalH = Math.max(60, top + 6);

      // SVG 그래프(세로 지역명 · 2줄 갈래 선 · 점)
      const points = [];
      rows.forEach((r) => {
        if (r.type !== "entry") return;
        const y = r.top + TL_ENTRY_H / 2;
        if (r.item.role === "both") {
          points.push({ item: r.item, x: laneX(0), y, lane: 0 });
          points.push({ item: r.item, x: laneX(1), y, lane: 1 });
        } else {
          points.push({ item: r.item, x: laneX(r.item.lane), y, lane: r.item.lane });
        }
      });

      const edges = [];
      let heads = [null, null];
      points.forEach((p) => {
        const role = p.item.role;
        if (role === "L" || role === "R" || role === "both") {
          if (heads[p.lane]) edges.push([heads[p.lane], p]);
          heads[p.lane] = p;
          return;
        }
        const from = [...new Set([heads[0], heads[1]].filter(Boolean))];
        from.forEach((h) => edges.push([h, p]));
        heads = [p, p];
      });

      const spans = [];
      let prevTrunk = null;
      points.forEach((p) => {
        const r = p.item.role;
        if (r !== "trunk" && r !== "split" && r !== "merge") { prevTrunk = null; return; }
        const last = spans[spans.length - 1];
        if (last && prevTrunk && prevTrunk.item.group === p.item.group) last.y2 = p.y;
        else spans.push({ area: p.item.area, x: p.x, y1: p.y, y2: p.y });
        prevTrunk = r === "split" ? null : p;
      });

      const areaLabelsSvg = spans.map((sp) => {
        const x = sp.x <= laneX(0) ? sp.x + TL_AREA_DX : sp.x - TL_AREA_DX;
        const y = (sp.y1 + sp.y2) / 2;
        return `<text class="tl-area-label" x="${x}" y="${y}" transform="rotate(90 ${x} ${y})">${sp.area}</text>`;
      }).join("");

      const edgesSvg = edges.map(([a, b]) => {
        const d = a.x === b.x ? `M${a.x},${a.y}V${b.y}` : tlLaneSwitch(a.x, a.y, b.x, b.y);
        const on = a.item.stop.id === state.selectedId || b.item.stop.id === state.selectedId;
        return `<path class="tl-seg${on ? " is-on" : ""}" d="${d}" style="--tl-color:${b.item.dayInfo.color}"/>`;
      }).join("");

      const dotsSvg = points.map((p) => {
        const on = p.item.stop.id === state.selectedId;
        const r = on ? TL_DOT_R + 1.5 : TL_DOT_R;
        const x2 = p.item.role === "both" && p.lane === 0 ? laneX(1) - TL_DOT_R - 2 : gutter;
        return `
          <line class="tl-conn${on ? " is-on" : ""}" x1="${p.x + TL_DOT_R + 2}" x2="${x2}" y1="${p.y}" y2="${p.y}"/>
          <circle class="tl-dot-svg${on ? " is-on" : ""}" cx="${p.x}" cy="${p.y}" r="${r}" style="--tl-color:${p.item.dayInfo.color}"/>
        `;
      }).join("");

      const rowsMarkup = rows.map((r) => {
        if (r.type === "date") {
          return `
            <div class="tl-row tl-date-row" data-day-group="${r.dayInfo.day}" style="top:${r.top}px;height:${TL_DATE_H}px;padding-left:8px;--tl-color:${r.dayInfo.color}">
              <button type="button" class="tl-date-btn" data-toggle-day="${r.dayInfo.day}" aria-expanded="${!r.shut}">
                <span class="tl-fold" aria-hidden="true">${r.shut ? "▸" : "▾"}</span>
                <strong>${r.dayInfo.title}</strong>
                <span class="tl-day-summary">${r.dayInfo.summary}</span>
                <span class="tl-count">· ${r.count}곳${r.shut ? " · 접음" : ""}</span>
              </button>
            </div>
          `;
        }
        if (r.type === "move") {
          const s = r.item.stop;
          const n = r.item.nextStop;
          const dist = (meters(s.lat, s.lng, n.lat, n.lng) / 1000).toFixed(1);
          return `
            <div class="tl-row tl-move-row" style="top:${r.top}px;height:${TL_MOVE_H}px;padding-left:${gutter}px">
              <span class="tl-time tl-move-dist">${dist}km</span>
              <span class="tl-move-dash" aria-hidden="true"></span>
              <span class="tl-move-by">${s.name} → ${n.name}</span>
            </div>
          `;
        }
        if (r.type === "editor") {
          const s = r.item.stop;
          const shortTime = (s.time || "").replace(/^\d+일차\s*/, "");
          return `
            <form class="tl-row tl-editor-row" data-editor-stop="${s.id}" style="top:${r.top}px;height:${TL_EDIT_H}px;padding-left:${gutter}px">
              <div class="tl-ed-line">
                <input type="text" class="tl-ed-time" name="time" value="${shortTime}" aria-label="시각" placeholder="09:00">
                <input type="text" class="tl-ed-name" name="name" value="${s.name}" aria-label="장소 이름" placeholder="장소 이름">
              </div>
              <div class="tl-ed-line">
                <input type="text" class="tl-ed-note" name="note" value="${s.note || ""}" aria-label="메모" placeholder="메모">
                <button type="submit" class="pill-btn">저장</button>
                <button type="button" class="pill-btn" data-cancel-edit>취소</button>
              </div>
            </form>
          `;
        }
        const s = r.item.stop;
        const active = s.id === state.selectedId;
        const editing = state.editingKey === r.item.key;
        const shortTime = (s.time || "").replace(/^\d+일차\s*/, "");
        const stayBadge = s.stay ? `<span class="tl-stay-tag">숙소</span>` : "";
        return `
          <div class="tl-row tl-entry-row${active ? " is-on" : ""}${editing ? " is-edit" : ""}${s.stay ? " is-stay" : ""}" data-stop-id="${s.id}" data-day="${r.item.day}" style="top:${r.top}px;height:${TL_ENTRY_H}px;padding-left:${gutter}px">
            <button type="button" class="tl-entry-btn" data-select-stop="${s.id}"${s.stay ? ` data-open-stay="${s.id}"` : ""} aria-pressed="${active}" title="${s.stay ? `${s.stay.name} · 눌러서 숙소 하단 서랍 열기` : `${s.name} · ${s.note}`}">
              <span class="tl-time">${shortTime}</span>
              <span class="tl-dash" aria-hidden="true"></span>
              <span class="tl-title-wrap">
                <span class="tl-title">${s.name}${stayBadge}</span>
                <span class="tl-memo-line">${s.stay ? s.stay.name : s.region}</span>
              </span>
            </button>
            <div class="tl-actions">
              <a class="tl-ico-btn" href="${externalMapUrl(s, byosMeta.country)}" target="_blank" rel="noopener noreferrer" title="${s.name} 지도 앱으로 열기" aria-label="${s.name} 지도 앱으로 열기">${icon("map-pin")}</a>
              ${state.editMode ? `<button type="button" class="tl-ico-btn${editing ? " is-on" : ""}" data-edit-key="${r.item.key}" title="${s.name} 편집" aria-label="${s.name} 편집" aria-pressed="${editing}">${icon("edit")}</button>` : ""}
            </div>
          </div>
        `;
      }).join("");

      notesList.innerHTML = `
        <div class="tl-wrap" style="height:${totalH}px">
          <svg class="tl-graph" width="${gutter}" height="${totalH}" aria-hidden="true">
            ${areaLabelsSvg}
            ${edgesSvg}
            ${dotsSvg}
          </svg>
          ${rowsMarkup}
        </div>
      `;
      renderDangerZone();
      renderSidebarPlans();
    }

    function drawLeafletRoute() {
      if (!leafletMap || !window.L) return;
      const L = window.L;
      if (leafletRouteLayer) {
        leafletRouteLayer.clearLayers();
      } else {
        leafletRouteLayer = L.layerGroup().addTo(leafletMap);
      }
      routeLegs.forEach((leg) => {
        const latlngs = leg.pts.map((p) => [p.lat, p.lng]);
        L.polyline(latlngs, { color: "#ffffff", weight: 6, opacity: 0.9 }).addTo(leafletRouteLayer);
        L.polyline(latlngs, { color: "#d32f2f", weight: 3.5, opacity: 0.95 }).addTo(leafletRouteLayer);
      });
    }

    function syncLeafletMarkers(recenter = false) {
      if (!leafletMap || !window.L) return;
      const L = window.L;
      leafletMarkers.forEach((mk) => mk.remove());
      leafletMarkers.clear();
      ROUTE_STOPS.forEach((s) => {
        const divIcon = L.divIcon({
          className: "cg-map-pin-icon",
          html: `<span>${s.order}</span>`,
          iconSize: [24, 24],
          iconAnchor: [12, 12]
        });
        const mk = L.marker([s.lat, s.lng], { icon: divIcon }).addTo(leafletMap)
          .bindPopup(`<strong>${s.order}. ${s.name}</strong><br>${s.note}`);
        mk.on("click", () => selectStop(s.id));
        leafletMarkers.set(s.id, mk);
      });
      drawLeafletRoute();
      if (recenter) {
        const view = currentGeoView();
        leafletMap.setView([view.lat, view.lng], view.leafletZoom, { animate: false });
      }
    }

    function selectStop(id) {
      state.selectedId = id;
      const stop = ROUTE_STOPS.find((s) => s.id === id);
      renderNotes();
      if (state.layer === "admin") {
        renderSvg();
      } else if (leafletMap && stop) {
        leafletMap.panTo([stop.lat, stop.lng], { animate: true });
        const mk = leafletMarkers.get(id);
        if (mk) mk.openPopup();
      }
    }

    function currentGeoView() {
      const fr = currentFrame();
      const [lng, lat] = unproject(fr.vx + fr.vw / 2, fr.vy + fr.vh / 2);
      // 1° 경도당 CSS 픽셀 수 = proj.midCos * proj.baseScale * fr.scale = (256 * 2^z) / 360
      const pxPerLng = proj.midCos * proj.baseScale * (fr.scale || 1);
      const leafletZoom = Math.max(1, Math.min(18, Math.log2((pxPerLng * 360) / 256)));
      return { lat, lng, leafletZoom };
    }

    function applyGeoViewToSvg(lat, lng, leafletZoom) {
      const bodyEl = container.querySelector("#map-demo-body");
      const cw = svg.clientWidth || (bodyEl && bodyEl.clientWidth) || SVG_W;
      const ch = svg.clientHeight || (bodyEl && bodyEl.clientHeight) || SVG_H;
      const baseFit = Math.min(cw / SVG_W, ch / SVG_H) || 1;
      const pxPerLng = (256 * Math.pow(2, leafletZoom)) / 360;
      const targetScale = pxPerLng / (proj.midCos * proj.baseScale);
      state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, targetScale / baseFit));
      const [tx, ty] = project(lng, lat);
      state.panX = SVG_W / 2 - tx;
      state.panY = SVG_H / 2 - ty;
    }

    async function setLayer(nextLayer) {
      if (nextLayer === state.layer) {
        syncPopUI();
        return;
      }
      if (nextLayer === "satellite") {
        // 전환 직전 행정구역도의 중심 좌표와 화면 축척을 먼저 계산한다
        const view = currentGeoView();
        try {
          const L = await loadLeaflet();
          state.layer = "satellite";
          svg.hidden = true;
          apiEl.hidden = false;
          if (!leafletMap) {
            leafletMap = L.map(apiEl, {
              zoomControl: false,
              attributionControl: false,
              zoomSnap: 0,
              zoomDelta: 0.5
            }).setView([view.lat, view.lng], view.leafletZoom, { animate: false });
            L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
              maxZoom: 18
            }).addTo(leafletMap);
            syncLeafletMarkers(false);
            setLocked(state.locked);
          } else {
            syncLeafletMarkers(false);
            leafletMap.invalidateSize({ animate: false });
            leafletMap.setView([view.lat, view.lng], view.leafletZoom, { animate: false });
          }
        } catch (err) {
          console.warn("[MapDemo] 위성지도 불러오기 실패:", err);
          const Header = window.SiteModules && window.SiteModules.Header;
          if (Header && Header.toast) Header.toast("위성지도를 불러오지 못했습니다 — 통신 상태를 확인하세요");
          state.layer = "admin";
        }
      } else {
        // 위성지도의 현재 중심 좌표와 배율을 행정구역도 SVG에 동일하게 복원한다
        if (leafletMap) {
          const c = leafletMap.getCenter();
          const z = leafletMap.getZoom();
          svg.hidden = false;
          apiEl.hidden = true;
          state.layer = "admin";
          applyGeoViewToSvg(c.lat, c.lng, z);
        } else {
          state.layer = "admin";
          svg.hidden = false;
          apiEl.hidden = true;
        }
        renderSvg();
      }
      if (Settings && Settings.set) Settings.set("mapLayer", state.layer);
      syncPopUI();
      syncHeaderSettingsUI();
    }

    function playRange() {
      if (ROUTE_STOPS.length < 2) return { start: 0, end: 0 };
      const dayObj = state.selectedDay ? ROUTE_DAYS.find((d) => d.day === state.selectedDay) : null;
      if (dayObj && dayObj.legs.length) {
        return { start: dayObj.legs[0], end: dayObj.legs[dayObj.legs.length - 1] + 1 };
      }
      return { start: 0, end: ROUTE_STOPS.length - 1 };
    }

    function setPlaying(nextPlay, restart = false) {
      if (rafId) { cancelAnimationFrame(rafId); rafId = null; }
      const rangeCheck = playRange();
      state.playing = !!nextPlay && rangeCheck.end > rangeCheck.start;
      playBtn.setAttribute("aria-pressed", String(state.playing));
      playBtn.innerHTML = icon(state.playing ? "pause" : "play");
      playBtn.title = state.playing ? "재생 중지" : "경로 재생";
      playBtn.setAttribute("aria-label", playBtn.title);
      if (!state.playing) {
        if (!destroyed && state.layer === "admin") renderSvg();
        return;
      }

      const range = playRange();
      if (restart || state.progress < range.start || state.progress >= range.end) {
        state.progress = range.start;
      }
      lastTs = null;
      const step = (now) => {
        if (!state.playing || destroyed) return;
        const dt = lastTs === null ? 0 : Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
        lastTs = now;
        const curRange = playRange();
        state.progress = Math.max(curRange.start, state.progress + dt * 0.55);
        if (state.progress >= curRange.end) {
          // 재생이 끝나면 처음부터 다시 재생
          state.progress = curRange.start;
          const firstStop = ROUTE_STOPS[Math.min(ROUTE_STOPS.length - 1, Math.floor(curRange.start))];
          if (firstStop) state.selectedId = firstStop.id;
          renderNotes();
          renderSvg();
          rafId = requestAnimationFrame(step);
          return;
        }
        const stopIdx = Math.min(ROUTE_STOPS.length - 1, Math.floor(state.progress + 0.0001));
        const stop = ROUTE_STOPS[stopIdx];
        if (stop && stop.id !== state.selectedId) {
          state.selectedId = stop.id;
          renderNotes();
        }
        renderSvg();
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
    }

    // SVG 클릭 · 호버 · 휠 확대 · 드래그 이동 · 두 손가락 터치 핀치 줌
    const activePtrs = new Map();
    let pinchStart = null;
    let dragStart = null;
    let lockedTouchStart = null;
    let dragged = false;

    svg.addEventListener("click", (e) => {
      if (state.openSettings) { state.openSettings = false; syncPopUI(); }
      if (dragged) { dragged = false; return; }
      const pin = e.target.closest(".cg-map-stop");
      if (pin) selectStop(pin.dataset.stopId);
    });
    svg.addEventListener("pointermove", (e) => {
      if (state.locked && lockedTouchStart) {
        const dx = Math.abs(e.clientX - lockedTouchStart.x);
        const dy = Math.abs(e.clientY - lockedTouchStart.y);
        if (dx > 12 && dx > dy) {
          flashLockToast();
          lockedTouchStart = null;
        }
        return;
      }
      if (activePtrs.has(e.pointerId)) activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (!state.locked && activePtrs.size === 2 && pinchStart) {
        const pts = [...activePtrs.values()];
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        if (pinchStart.dist > 10) {
          state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinchStart.zoom * (dist / pinchStart.dist)));
          renderSvg();
        }
        return;
      }
      if (dragStart && !state.locked) {
        const dx = (e.clientX - dragStart.x) / state.zoom;
        const dy = (e.clientY - dragStart.y) / state.zoom;
        if (Math.hypot(e.clientX - dragStart.x, e.clientY - dragStart.y) > 4) {
          dragged = true;
          svg.classList.add("is-dragging");
          state.panX = dragStart.panX + dx;
          state.panY = dragStart.panY + dy;
          renderSvg();
        }
        return;
      }
      const pin = e.target.closest(".cg-map-stop");
      const area = e.target.closest(".cg-map-area");
      if (pin) {
        const s = ROUTE_STOPS.find((item) => item.id === pin.dataset.stopId);
        tipEl.textContent = s ? `${s.order}. ${s.name} (${s.region})` : "";
        tipEl.hidden = !s;
      } else if (area) {
        tipEl.textContent = area.dataset.region || "";
        tipEl.hidden = !tipEl.textContent;
      } else {
        tipEl.hidden = true;
      }
    });
    svg.addEventListener("pointerleave", () => { tipEl.hidden = true; });
    svg.addEventListener("wheel", (e) => {
      if (state.locked) {
        flashLockToast();
        return;
      }
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.25 : 0.8;
      state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.zoom * factor));
      renderSvg();
    }, { passive: false });

    svg.addEventListener("pointerdown", (e) => {
      if (e.target.closest(".cg-map-stop")) return;
      if (state.locked) {
        if (e.pointerType === "touch") lockedTouchStart = { x: e.clientX, y: e.clientY };
        else flashLockToast();
        return;
      }
      activePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (activePtrs.size === 2) {
        const pts = [...activePtrs.values()];
        pinchStart = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), zoom: state.zoom };
        dragStart = null;
      } else {
        dragged = false;
        dragStart = { x: e.clientX, y: e.clientY, panX: state.panX, panY: state.panY };
      }
      svg.setPointerCapture(e.pointerId);
    });
    const endDrag = (e) => {
      activePtrs.delete(e.pointerId);
      if (activePtrs.size < 2) pinchStart = null;
      dragStart = null;
      lockedTouchStart = null;
      svg.classList.remove("is-dragging");
    };
    svg.addEventListener("pointerup", endDrag);
    svg.addEventListener("pointercancel", endDrag);
    apiEl.addEventListener("pointerdown", () => { if (state.locked) flashLockToast(); });
    apiEl.addEventListener("wheel", () => { if (state.locked) flashLockToast(); }, { passive: true });

    // 리모컨 버튼 (표준 순서: 잠금 · 크게보기 · hr · 초기화 · 레이어 · 설정 · hr · 재생)
    lockBtn.addEventListener("click", () => setLocked(!state.locked));
    container.querySelector("#map-unlock-quick").addEventListener("click", () => setLocked(false));

    fullBtn.addEventListener("click", () => {
      state.fullscreen = !state.fullscreen;
      card.classList.toggle("is-fullscreen", state.fullscreen);
      fullBtn.setAttribute("aria-pressed", String(state.fullscreen));
      fullBtn.innerHTML = icon(state.fullscreen ? "minimize" : "maximize");
      fullBtn.title = state.fullscreen ? "원래 크기로" : "크게보기";
      fullBtn.setAttribute("aria-label", fullBtn.title);
      applyLayout();
    });

    container.querySelector("#map-btn-reset").addEventListener("click", () => {
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      state.progress = 0;
      state.openSettings = false;
      syncPopUI();
      setPlaying(false);
      if (state.layer === "satellite" && leafletMap) {
        const view = currentGeoView();
        leafletMap.setView([view.lat, view.lng], view.leafletZoom, { animate: false });
      } else {
        renderSvg();
      }
    });

    // 레이어 표시: 누름과 동시에 행정구역도 ↔ 위성지도 즉시 전환 (표준)
    layerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.openSettings = false;
      setLayer(state.layer === "admin" ? "satellite" : "admin");
    });
    settingsBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      state.openSettings = !state.openSettings;
      syncPopUI();
    });

    settingsPop.querySelectorAll("[data-road-level]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.roadLevel = Number(btn.dataset.roadLevel);
        if (Settings && Settings.set) Settings.set("mapRoadLevel", String(state.roadLevel));
        syncPopUI();
        syncHeaderSettingsUI();
        renderSvg();
      });
    });
    legendChk.addEventListener("change", (e) => {
      state.showLegend = e.target.checked;
      legendEl.hidden = !state.showLegend;
      if (Settings && Settings.set) Settings.set("mapShowLegend", state.showLegend ? "true" : "false");
      syncHeaderSettingsUI();
    });

    playBtn.addEventListener("click", () => {
      if (state.playing) {
        setPlaying(false);
        return;
      }
      if (state.layer !== "admin") setLayer("admin");
      setPlaying(true, false);
    });

    tbPrevBtn.addEventListener("click", () => {
      const idx = ROUTE_STOPS.findIndex((s) => s.id === state.selectedId);
      if (idx > 0) selectStop(ROUTE_STOPS[idx - 1].id);
    });
    tbNextBtn.addEventListener("click", () => {
      const idx = ROUTE_STOPS.findIndex((s) => s.id === state.selectedId);
      if (idx >= 0 && idx < ROUTE_STOPS.length - 1) selectStop(ROUTE_STOPS[idx + 1].id);
    });

    legendEl.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-legend-day]");
      if (!btn) return;
      const day = Number(btn.dataset.legendDay);
      state.selectedDay = state.selectedDay === day ? 0 : day;
      renderNotes();
      if (state.playing) setPlaying(true, true);
      else if (state.layer === "admin") renderSvg();
    });

    // ---------- 숙소 하단 서랍 (plans/src/components/BottomSheet.tsx · StayView.tsx 표준) ----------
    let staySheetEl = null;
    let staySheetBackdrop = null;
    let staySheetRo = null;

    function closeStaySheet() {
      if (staySheetRo) { staySheetRo.disconnect(); staySheetRo = null; }
      if (staySheetEl) { staySheetEl.remove(); staySheetEl = null; }
      if (staySheetBackdrop) { staySheetBackdrop.remove(); staySheetBackdrop = null; }
    }

    function openStaySheet(stop) {
      if (!stop || !stop.stay) return;
      closeStaySheet();
      const s = stop.stay;
      let full = false;
      let peekOff = 0;
      let drag = null;
      let dragStart = null;
      let justDragged = false;
      let showPin = false;

      const telHref = (s.phone || "").replace(/[^\d+]/g, "");
      const priceText = s.price != null
        ? `${Number(s.price).toLocaleString()} ${s.currency || ""}${s.vatIncluded ? " (VAT 포함)" : ""}`.trim()
        : "";
      const paymentText = s.payment === "prepaid" ? "선결제" : s.payment === "onsite" ? "현장결제" : "";
      const checkInText = `${s.checkIn || ""}${s.checkInFrom || s.checkInTo ? ` ${s.checkInFrom || ""} ~ ${s.checkInTo || ""}` : ""}`.trim();
      const checkOutText = `${s.checkOut || ""}${s.checkOutBy ? ` ${s.checkOutBy}까지` : ""}`.trim();
      const guestText = [s.guestName, s.guestNameEn].filter(Boolean).join(" · ");

      const backdrop = document.createElement("div");
      backdrop.className = "cg-bs-backdrop";
      backdrop.addEventListener("click", closeStaySheet);

      const sheet = document.createElement("section");
      sheet.className = "cg-bs-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-labelledby", `cg-stay-${s.id}`);
      sheet.tabIndex = -1;

      const detailRows = [
        s.pin ? `<div class="cg-bs-kv-row"><dt>PIN</dt><dd><span class="cg-bs-pin"><span data-stay-pin-val>••••</span><button type="button" class="cg-bs-link" data-stay-pin-toggle>보기</button></span></dd></div>` : "",
        checkInText ? `<div class="cg-bs-kv-row"><dt>체크인</dt><dd>${checkInText}</dd></div>` : "",
        checkOutText ? `<div class="cg-bs-kv-row"><dt>체크아웃</dt><dd>${checkOutText}</dd></div>` : "",
        s.nights ? `<div class="cg-bs-kv-row"><dt>박 수</dt><dd>${s.nights}박</dd></div>` : "",
        s.address ? `<div class="cg-bs-kv-row"><dt>주소</dt><dd><a class="cg-bs-link" href="${externalMapUrl(stop, byosMeta.country)}" target="_blank" rel="noopener noreferrer" title="지도 앱으로 열기">${s.address}</a></dd></div>` : "",
        s.addressEn ? `<div class="cg-bs-kv-row"><dt>영문 주소</dt><dd>${s.addressEn}</dd></div>` : "",
        priceText ? `<div class="cg-bs-kv-row"><dt>가격</dt><dd>${priceText}</dd></div>` : "",
        paymentText ? `<div class="cg-bs-kv-row"><dt>결제</dt><dd>${paymentText}</dd></div>` : "",
        s.email ? `<div class="cg-bs-kv-row"><dt>이메일</dt><dd>${s.email}</dd></div>` : "",
        s.room ? `<div class="cg-bs-kv-row"><dt>객실</dt><dd>${s.room}</dd></div>` : "",
        s.breakfast ? `<div class="cg-bs-kv-row"><dt>조식</dt><dd>포함</dd></div>` : "",
        s.cancelPolicy ? `<div class="cg-bs-kv-row"><dt>취소 · 환불</dt><dd>${s.cancelPolicy}</dd></div>` : ""
      ].filter(Boolean).join("");

      sheet.innerHTML = `
        <button type="button" class="cg-bs-grip-btn" data-grip aria-expanded="false" aria-label="끌어 올려 자세한 내용 보기" title="끌어 올려 자세히 보기">
          <span class="cg-bs-grip" aria-hidden="true"></span>
        </button>
        <div class="cg-bs-peek" data-bs-peek>
          <div class="cg-bs-head">
            <h3 id="cg-stay-${s.id}" class="cg-bs-name">${s.name}</h3>
            <a class="cg-bs-icon-btn" href="${externalMapUrl(stop, byosMeta.country)}" target="_blank" rel="noopener noreferrer" title="지도 앱으로 열기" aria-label="숙소를 지도 앱으로 열기">${icon("map-pin")}</a>
            <button type="button" class="cg-bs-icon-btn" data-stay-edit title="고치기" aria-label="고치기">${icon("edit")}</button>
            <button type="button" class="cg-bs-icon-btn" data-stay-close title="닫기" aria-label="숙박 서랍 닫기">${icon("x")}</button>
          </div>
          <dl class="cg-bs-kv">
            <div class="cg-bs-kv-row">
              <dt>플랫폼</dt>
              <dd>${s.site ? (s.bookingUrl ? `<a class="cg-bs-platform" href="${s.bookingUrl}" target="_blank" rel="noopener noreferrer">${s.site}</a>` : s.site) : ""}</dd>
            </div>
            <div class="cg-bs-kv-row">
              <dt>전화번호</dt>
              <dd>${s.phone ? (telHref ? `<a class="cg-bs-tel" href="tel:${telHref}">${s.phone}</a>` : s.phone) : ""}</dd>
            </div>
            <div class="cg-bs-kv-row">
              <dt>예약자</dt>
              <dd>${guestText}</dd>
            </div>
            <div class="cg-bs-kv-row">
              <dt>예약번호</dt>
              <dd>${s.bookingNo || ""}</dd>
            </div>
          </dl>
        </div>
        <div class="cg-bs-detail">
          <dl class="cg-bs-kv">${detailRows}</dl>
        </div>
      `;

      const gripBtn = sheet.querySelector("[data-grip]");
      const peekEl = sheet.querySelector("[data-bs-peek]");

      function applyTransform() {
        const canGrow = peekOff > 4;
        const isOpen = full || !canGrow;
        const base = isOpen ? 0 : peekOff;
        const offset = Math.max(0, base + (drag === null ? 0 : drag));
        sheet.style.transform = `translateY(${offset}px)`;
        sheet.classList.toggle("is-full", isOpen);
        sheet.classList.toggle("is-dragging", drag !== null);
        gripBtn.setAttribute("aria-expanded", String(isOpen));
        gripBtn.setAttribute("aria-label", isOpen ? "자세한 내용 접기" : "끌어 올려 자세한 내용 보기");
        gripBtn.title = isOpen ? "접기" : "끌어 올려 자세히 보기";
      }

      function measure() {
        const bottom = peekEl.offsetTop + peekEl.offsetHeight + 20;
        peekOff = Math.max(0, sheet.offsetHeight - bottom);
        applyTransform();
      }

      gripBtn.addEventListener("click", () => {
        if (justDragged) return;
        if (peekOff > 4) {
          full = !full;
          applyTransform();
        }
      });

      sheet.querySelector("[data-stay-close]").addEventListener("click", closeStaySheet);
      sheet.querySelector("[data-stay-edit]").addEventListener("click", () => {
        closeStaySheet();
        if (!state.editMode) setEditMode(true);
        const editBtn = notesList.querySelector(`.tl-entry-row[data-stop-id="${stop.id}"] [data-edit-key]`);
        if (editBtn) editBtn.click();
      });

      const pinToggle = sheet.querySelector("[data-stay-pin-toggle]");
      const pinVal = sheet.querySelector("[data-stay-pin-val]");
      if (pinToggle && pinVal) {
        pinToggle.addEventListener("click", () => {
          showPin = !showPin;
          pinVal.textContent = showPin ? s.pin : "••••";
          pinToggle.textContent = showPin ? "가리기" : "보기";
        });
      }

      sheet.addEventListener("pointerdown", (e) => {
        const canGrow = peekOff > 4;
        const isOpen = full || !canGrow;
        if (isOpen && sheet.scrollTop > 0) return;
        const t = e.target;
        if (t && !t.closest("[data-grip]") && t.closest("button, a, input, img, label, textarea, select")) return;
        dragStart = { y: e.clientY, moved: false, pointerId: e.pointerId };
      });
      sheet.addEventListener("pointermove", (e) => {
        if (!dragStart) return;
        const dy = e.clientY - dragStart.y;
        if (!dragStart.moved && Math.abs(dy) > 6) {
          dragStart.moved = true;
          if (sheet.setPointerCapture) {
            try { sheet.setPointerCapture(dragStart.pointerId); } catch (_) { /* ignore */ }
          }
        }
        if (dragStart.moved) {
          drag = dy;
          applyTransform();
        }
      });
      const finishDrag = () => {
        const st = dragStart;
        dragStart = null;
        if (!st) return;
        if (!st.moved) {
          drag = null;
          applyTransform();
          return;
        }
        const canGrow = peekOff > 4;
        const isOpen = full || !canGrow;
        const base = isOpen ? 0 : peekOff;
        const end = base + (drag === null ? 0 : drag);
        drag = null;
        justDragged = true;
        setTimeout(() => { justDragged = false; }, 0);
        if (end > peekOff + 90) {
          closeStaySheet();
        } else {
          full = canGrow && end < peekOff / 2;
          applyTransform();
        }
      };
      sheet.addEventListener("pointerup", finishDrag);
      sheet.addEventListener("pointercancel", finishDrag);

      document.body.appendChild(backdrop);
      document.body.appendChild(sheet);
      staySheetBackdrop = backdrop;
      staySheetEl = sheet;

      measure();
      if (typeof ResizeObserver !== "undefined") {
        staySheetRo = new ResizeObserver(measure);
        staySheetRo.observe(sheet);
        staySheetRo.observe(peekEl);
      }
      sheet.focus();
    }

    notesList.addEventListener("click", (e) => {
      if (e.target.closest("#map-restore-demo-btn")) {
        restoreDemoPlan();
        return;
      }
      const toggleDay = e.target.closest("[data-toggle-day]");
      if (toggleDay) {
        const day = Number(toggleDay.dataset.toggleDay);
        if (state.collapsedDays.has(day)) state.collapsedDays.delete(day);
        else state.collapsedDays.add(day);
        renderNotes();
        return;
      }
      const editBtn = e.target.closest("[data-edit-key]");
      if (editBtn) {
        const key = editBtn.dataset.editKey;
        state.editingKey = state.editingKey === key ? null : key;
        renderNotes();
        return;
      }
      if (e.target.closest("[data-cancel-edit]")) {
        state.editingKey = null;
        renderNotes();
        return;
      }
      const btn = e.target.closest("[data-select-stop]");
      if (btn) {
        selectStop(btn.dataset.selectStop);
        if (btn.dataset.openStay) {
          const stop = ROUTE_STOPS.find((st) => st.id === btn.dataset.openStay);
          if (stop && stop.stay) openStaySheet(stop);
        }
      }
    });

    notesList.addEventListener("submit", (e) => {
      const form = e.target.closest("[data-editor-stop]");
      if (!form) return;
      e.preventDefault();
      const stop = ROUTE_STOPS.find((s) => s.id === form.dataset.editorStop);
      if (stop) {
        const fd = new FormData(form);
        const t = String(fd.get("time") || "").trim();
        const n = String(fd.get("name") || "").trim();
        const m = String(fd.get("note") || "").trim();
        if (n) {
          stop.name = n;
          const pStop = projectedStops.find((ps) => ps.id === stop.id);
          if (pStop) pStop.name = n;
        }
        if (t) stop.time = `${stop.day}일차 ${t}`;
        stop.note = m;
        byosMeta.rev = (byosMeta.rev || 1) + 1;
      }
      state.editingKey = null;
      renderNotes();
      if (state.layer === "admin") renderSvg();
    });

    // ---------- SH BYOS (sh-byos/1.0 · plan.v1) JSON 내보내기 · 불러오기 · 공유 링크 ----------
    const byosMeta = {
      id: "geoje-3day-demo",
      title: "부울경 3일 여행 (BYOS 견본)",
      country: "kr",
      rev: 1,
      baseDates: ["2026-12-21", "2026-12-22", "2026-12-23"],
      owner: null,
      importedFrom: null
    };
    let pendingRemoteDoc = null;
    let filterWrap = null;

    function resolveOwner() {
      if (byosMeta.owner && (byosMeta.owner.name || byosMeta.owner.email)) {
        return { name: byosMeta.owner.name || "", email: byosMeta.owner.email || "" };
      }
      const Auth = window.SiteModules && window.SiteModules.Auth;
      if (Auth && typeof Auth.currentProfile === "function") {
        const prof = Auth.currentProfile();
        if (prof && (prof.name || prof.email)) {
          return { name: prof.name || "", email: prof.email || "" };
        }
      }
      return null;
    }

    function formatOwnerDisplay(owner) {
      if (!owner || (!owner.name && !owner.email)) {
        return { empty: true, text: "사용자: 이름없음", full: "클릭하여 로그인하세요" };
      }
      const name = String(owner.name || "").trim();
      const email = String(owner.email || "").trim();
      const shortEmail = email.length > 14 ? `${email.slice(0, 13)}...` : email;
      if (name && email) {
        return { empty: false, text: `사용자:${name}(${shortEmail})`, full: `사용자: ${name}(${email})` };
      }
      if (name) return { empty: false, text: `사용자:${name}`, full: `사용자: ${name}` };
      return { empty: false, text: `사용자:${shortEmail}`, full: `사용자: ${email}` };
    }

    function flashByosMsg(text) {
      const Header = window.SiteModules && window.SiteModules.Header;
      if (Header && typeof Header.toast === "function") Header.toast(text);
    }

    function syncHeaderFilterUI() {
      const Header = window.SiteModules && window.SiteModules.Header;
      if (Header && typeof Header.setFilterActive === "function") {
        Header.setFilterActive(state.selectedDay !== 0);
      }
      if (!filterWrap) return;
      filterWrap.querySelectorAll("[data-hdr-day]").forEach((btn) => {
        btn.setAttribute("aria-pressed", String(Number(btn.dataset.hdrDay) === state.selectedDay));
      });
    }

    function dayToIsoDate(dayNum) {
      const idx = Math.max(0, Number(dayNum || 1) - 1);
      if (byosMeta.baseDates[idx]) return byosMeta.baseDates[idx];
      const base = Date.parse(byosMeta.baseDates[0] || "2026-12-21");
      const d = new Date(base + idx * 86400000);
      return d.toISOString().slice(0, 10);
    }

    function toByosPlanDoc() {
      const stays = [];
      const entries = ROUTE_STOPS.map((s) => {
        const isoDate = s.date || dayToIsoDate(s.day);
        const hm = (s.time || "").match(/(\d{2}:\d{2})/);
        const entry = {
          id: s.id,
          date: isoDate,
          ...(hm ? { time: hm[1] } : {}),
          name: s.name,
          ...(s.region ? { place: s.region } : {}),
          area: shortAreaName(s),
          ...(s.country || byosMeta.country ? { country: s.country || byosMeta.country } : {}),
          lat: s.lat,
          lng: s.lng,
          ...(s.note ? { memo: s.note } : {})
        };
        if (s.stay) {
          const st = s.stay;
          entry.stayId = st.id;
          stays.push({
            id: st.id,
            name: st.name,
            checkIn: st.checkInDate || isoDate,
            ...(st.checkInFrom ? { checkInFrom: st.checkInFrom } : {}),
            ...(st.checkInTo ? { checkInTo: st.checkInTo } : {}),
            checkOut: st.checkOutDate || dayToIsoDate((s.day || 1) + (st.nights || 1)),
            ...(st.checkOutBy ? { checkOutBy: st.checkOutBy } : {}),
            ...(st.address ? { address: st.address } : {}),
            ...(st.addressEn ? { addressEn: st.addressEn } : {}),
            lat: s.lat,
            lng: s.lng,
            public: {
              ...(st.room ? { room: st.room } : {}),
              ...(typeof st.breakfast === "boolean" ? { breakfast: st.breakfast } : {})
            },
            private: {
              ...(st.site ? { site: st.site } : {}),
              ...(st.bookingUrl ? { bookingUrl: st.bookingUrl } : {}),
              ...(st.bookingNo ? { bookingNo: st.bookingNo } : {}),
              ...(st.pin ? { pin: st.pin } : {}),
              ...(st.guestName ? { guestName: st.guestName } : {}),
              ...(st.guestNameEn ? { guestNameEn: st.guestNameEn } : {}),
              ...(st.phone ? { phone: st.phone } : {}),
              ...(st.email ? { email: st.email } : {}),
              ...(st.price != null ? { price: st.price } : {}),
              ...(st.currency ? { currency: st.currency } : {}),
              ...(typeof st.vatIncluded === "boolean" ? { vatIncluded: st.vatIncluded } : {}),
              ...(st.payment ? { payment: st.payment } : {}),
              ...(st.cancelPolicy ? { cancelPolicy: st.cancelPolicy } : {})
            }
          });
        }
        return entry;
      });
      const curOwner = resolveOwner();
      const doc = window.ShByos
        ? window.ShByos.createEnvelope({
            kind: "plan",
            id: byosMeta.id,
            title: byosMeta.title,
            rev: byosMeta.rev,
            updatedBy: "iseohyun-map-demo",
            visibility: "private",
            owner: curOwner,
            tags: ["BYOS", "지도예시"],
            data: { entries, stays }
          })
        : {
            spec: "sh-byos/1.0",
            kind: "plan",
            id: byosMeta.id,
            meta: {
              title: byosMeta.title,
              rev: byosMeta.rev,
              updatedAt: new Date().toISOString(),
              visibility: "private",
              ...(curOwner ? { owner: curOwner } : {})
            },
            data: { entries, stays }
          };
      if (byosMeta.country) {
        doc.meta.country = byosMeta.country;
      }
      if (byosMeta.importedFrom && byosMeta.importedFrom.ref) {
        doc.meta.importedFrom = { ...byosMeta.importedFrom };
      }
      return doc;
    }

    function rebuildDayControlsAndLegend() {
      if (filterWrap) {
        const dayListEl = filterWrap.querySelector("[data-hdr-day-list]");
        if (dayListEl) {
          dayListEl.innerHTML = `
            <button type="button" class="pill-btn" data-hdr-day="0" aria-pressed="${state.selectedDay === 0}">전체</button>
            ${ROUTE_DAYS.map((d) => `<button type="button" class="pill-btn" data-hdr-day="${d.day}" aria-pressed="${state.selectedDay === d.day}">${d.title}</button>`).join("")}
          `;
        }
      }
      legendEl.innerHTML = ROUTE_DAYS.map((d) => `
        <button type="button" class="cg-map-legend-row map-legend-day-btn" data-legend-day="${d.day}" aria-pressed="${state.selectedDay === d.day}">
          <i class="cg-map-swatch" style="background:${d.color}"></i>
          <span>${d.title}</span>
        </button>
      `).join("");
      syncHeaderFilterUI();
    }

    function renderByosBanner(customLabel) {
      if (!byosBannerEl || !byosBannerTextEl) return;
      const isLiveShare = state.shareRefType === "url" || state.shareRefType === "gd" || state.shareRefType === "od";
      if (state.isReadOnlyShare) {
        byosBannerTextEl.innerHTML = isLiveShare
          ? `<span class="byos-link-ico">${icon("link", "ico-sm")}</span><span><strong>실시간 연동 공유</strong> · ${escHtml(byosMeta.title)} (읽기 전용 · 원본 수정 시 반영)</span>`
          : `<span><strong>공유받은 BYOS 일정</strong> · ${escHtml(byosMeta.title)} (스냅샷 사본 · 추후 변경 미반영)</span>`;
        if (byosCopyLocalBtn) byosCopyLocalBtn.hidden = false;
        if (byosCheckUpdateBtn) byosCheckUpdateBtn.hidden = true;
        if (byosApplyUpdateBtn) byosApplyUpdateBtn.hidden = true;
        if (byosUnlinkBtn) byosUnlinkBtn.hidden = true;
        byosBannerEl.hidden = false;
        return;
      }
      if (byosMeta.importedFrom && byosMeta.importedFrom.ref) {
        const imp = byosMeta.importedFrom;
        if (imp.status === "broken") {
          byosBannerTextEl.innerHTML = `<span class="byos-link-ico is-broken">${icon("unlink", "ico-sm")}</span><span>원본 링크 끊김 · ${escHtml(byosMeta.title)} (만료 또는 삭제됨 · 내 사본 유지)</span>`;
        } else if (imp.status === "update-available") {
          byosBannerTextEl.innerHTML = `<span class="byos-link-ico is-update">${icon("link", "ico-sm")}</span><span>새 버전(v${imp.remoteRev || imp.rev + 1}) 있음 · ${escHtml(byosMeta.title)}</span>`;
        } else {
          byosBannerTextEl.innerHTML = `<span class="byos-link-ico">${icon("link", "ico-sm")}</span><span>원본 링크 연동 중 · ${escHtml(byosMeta.title)} (v${imp.rev || 1})</span>`;
        }
        if (byosCopyLocalBtn) byosCopyLocalBtn.hidden = true;
        if (byosCheckUpdateBtn) byosCheckUpdateBtn.hidden = imp.status === "update-available";
        if (byosApplyUpdateBtn) {
          byosApplyUpdateBtn.hidden = imp.status !== "update-available";
          byosApplyUpdateBtn.textContent = `업데이트 반영 (v${imp.remoteRev || ""})`;
        }
        if (byosUnlinkBtn) byosUnlinkBtn.hidden = false;
        byosBannerEl.hidden = false;
        return;
      }
      if (customLabel) {
        byosBannerTextEl.textContent = customLabel;
        if (byosCopyLocalBtn) byosCopyLocalBtn.hidden = true;
        if (byosCheckUpdateBtn) byosCheckUpdateBtn.hidden = true;
        if (byosApplyUpdateBtn) byosApplyUpdateBtn.hidden = true;
        if (byosUnlinkBtn) byosUnlinkBtn.hidden = true;
        byosBannerEl.hidden = false;
        return;
      }
      byosBannerEl.hidden = true;
    }

    function applyByosPlanDoc(doc, bannerLabel) {
      if (window.ShByos) {
        const chk = window.ShByos.validateEnvelope(doc, "plan");
        if (!chk.ok) throw new Error(chk.errors.join(" "));
      }
      const rawEntries = (doc.data && doc.data.entries || []).filter((e) => typeof e.lat === "number" && typeof e.lng === "number");
      if (!rawEntries.length) throw new Error("좌표(lat, lng)가 포함된 일정이 1개 이상 필요합니다.");

      const stayById = new Map();
      (doc.data && doc.data.stays || []).forEach((st) => {
        if (st && st.id) stayById.set(st.id, st);
      });

      const uniqDates = [...new Set(rawEntries.map((e) => e.date || "2026-12-21"))].sort();
      const docCountry = ((doc.meta && doc.meta.country) || (rawEntries[0] && rawEntries[0].country) || "kr").toLowerCase();
      byosMeta.id = doc.id || "imported-plan";
      byosMeta.title = (doc.meta && doc.meta.title) || "불러온 일정";
      byosMeta.country = docCountry;
      byosMeta.rev = (doc.meta && doc.meta.rev) || 1;
      byosMeta.baseDates = uniqDates;
      byosMeta.owner = (doc.meta && doc.meta.owner && (doc.meta.owner.name || doc.meta.owner.email))
        ? { name: doc.meta.owner.name || "", email: doc.meta.owner.email || "" }
        : null;
      byosMeta.importedFrom = (doc.meta && doc.meta.importedFrom && doc.meta.importedFrom.ref)
        ? { ...doc.meta.importedFrom }
        : null;

      const nextStops = rawEntries.map((e, idx) => {
        const day = Math.max(1, uniqDates.indexOf(e.date || uniqDates[0]) + 1);
        const stRaw = e.stayId ? stayById.get(e.stayId) : null;
        let stay = undefined;
        if (stRaw) {
          const pub = stRaw.public || {};
          const priv = stRaw.private || {};
          const ciDay = Math.max(1, uniqDates.indexOf(stRaw.checkIn) + 1);
          const coDay = stRaw.checkOut ? Math.max(ciDay + 1, uniqDates.indexOf(stRaw.checkOut) + 1) : ciDay + 1;
          const nights = (stRaw.checkIn && stRaw.checkOut)
            ? Math.max(1, Math.round((Date.parse(stRaw.checkOut) - Date.parse(stRaw.checkIn)) / 86400000))
            : 1;
          stay = {
            id: stRaw.id,
            name: stRaw.name,
            site: priv.site || "",
            bookingUrl: priv.bookingUrl || "",
            phone: priv.phone || "",
            guestName: priv.guestName || "",
            guestNameEn: priv.guestNameEn || "",
            bookingNo: priv.bookingNo || "",
            pin: priv.pin || "",
            checkIn: `${ciDay}일차`,
            checkInDate: stRaw.checkIn,
            checkInFrom: stRaw.checkInFrom || "",
            checkInTo: stRaw.checkInTo || "",
            checkOut: `${coDay}일차`,
            checkOutDate: stRaw.checkOut,
            checkOutBy: stRaw.checkOutBy || "",
            nights,
            address: stRaw.address || "",
            addressEn: stRaw.addressEn || "",
            price: priv.price,
            currency: priv.currency || "",
            vatIncluded: !!priv.vatIncluded,
            payment: priv.payment || "",
            email: priv.email || "",
            room: pub.room || "",
            breakfast: !!pub.breakfast,
            cancelPolicy: priv.cancelPolicy || ""
          };
        }
        return {
          id: e.id || `stop-${idx + 1}`,
          order: idx + 1,
          day,
          date: e.date,
          ...(stay ? { kind: "stay", stay } : {}),
          name: e.name,
          region: e.place || e.area || "",
          area: e.area || "",
          country: (e.country || docCountry || "kr").toLowerCase(),
          time: `${day}일차${e.time ? " " + e.time : ""}`,
          lat: e.lat,
          lng: e.lng,
          note: e.memo || ""
        };
      });

      const nextDays = uniqDates.map((dt, dIdx) => {
        const day = dIdx + 1;
        const stopIdxs = [];
        nextStops.forEach((st, i) => { if (st.day === day) stopIdxs.push(i); });
        // 이전 날 마지막 지점에서 오늘 첫 지점으로 이어지는 leg 포함
        const legs = [];
        for (let i = 0; i < nextStops.length - 1; i++) {
          if (nextStops[i + 1].day === day) legs.push(i);
        }
        const names = stopIdxs.map((i) => nextStops[i].name);
        return {
          day,
          title: `${day}일차`,
          color: DAY_COLORS[dIdx % DAY_COLORS.length],
          summary: names.join(" → "),
          legs,
          stops: stopIdxs
        };
      });

      ROUTE_STOPS.splice(0, ROUTE_STOPS.length, ...nextStops);
      ROUTE_DAYS.splice(0, ROUTE_DAYS.length, ...nextDays);
      fitProjectionToStops(ROUTE_STOPS, doc.id === "geoje-3day-demo");
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      svg.setAttribute("aria-label", `${byosMeta.title} 지도`);
      projectedStops = ROUTE_STOPS.map((s) => {
        const [x, y] = project(s.lng, s.lat);
        return { ...s, x, y };
      });
      const nextLegs = [];
      for (let i = 0; i < ROUTE_STOPS.length - 1; i++) {
        const roadPath = roadGraph.x.length ? findRoadPathSync(ROUTE_STOPS[i], ROUTE_STOPS[i + 1]) : null;
        nextLegs.push(makeLeg(roadPath && roadPath.length > 2 ? roadPath : [ROUTE_STOPS[i], ROUTE_STOPS[i + 1]]));
      }
      routeLegs = nextLegs;

      state.selectedDay = 0;
      state.selectedId = ROUTE_STOPS[0].id;
      state.editingKey = null;
      state.confirmDelete = false;
      state.progress = 0;
      setPlaying(false);
      closeStaySheet();
      rebuildDayControlsAndLegend();
      renderByosBanner(bannerLabel);
      renderNotes();
      rebuildGeoTopos();
      if (state.layer === "admin") renderSvg();
      else syncLeafletMarkers(true);
      hydrateGeoForPlan(docCountry, ROUTE_STOPS);
    }

    function restoreDemoPlan() {
      ROUTE_DAYS.splice(0, ROUTE_DAYS.length, ...JSON.parse(JSON.stringify(DEFAULT_ROUTE_DAYS)));
      ROUTE_STOPS.splice(0, ROUTE_STOPS.length, ...JSON.parse(JSON.stringify(DEFAULT_ROUTE_STOPS)));
      byosMeta.id = "geoje-3day-demo";
      byosMeta.title = "부울경 3일 여행 (BYOS 견본)";
      byosMeta.country = "kr";
      byosMeta.rev = 1;
      byosMeta.baseDates = ["2026-12-21", "2026-12-22", "2026-12-23"];
      byosMeta.owner = null;
      byosMeta.importedFrom = null;
      pendingRemoteDoc = null;
      state.isReadOnlyShare = false;
      state.shareRef = null;
      state.shareRefType = null;
      state.confirmDelete = false;
      if (!savedPlansList.some((p) => p.id === "geoje-3day-demo")) {
        savedPlansList.unshift({
          id: "geoje-3day-demo",
          cc: "kr",
          title: "부울경 3일 여행 (BYOS 견본)",
          range: "26/12 · 3일",
          count: 5,
          hidden: false,
          doc: null
        });
      }
      fitProjectionToStops(ROUTE_STOPS, true);
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      svg.setAttribute("aria-label", "양산에서 창원실내수영장 이동 경로 지도");
      projectedStops = ROUTE_STOPS.map((s) => {
        const [x, y] = project(s.lng, s.lat);
        return { ...s, x, y };
      });
      routeLegs = [];
      for (let i = 0; i < ROUTE_STOPS.length - 1; i++) {
        const rp = roadGraph.x.length ? findRoadPathSync(ROUTE_STOPS[i], ROUTE_STOPS[i + 1]) : null;
        routeLegs.push(makeLeg(rp && rp.length > 2 ? rp : [ROUTE_STOPS[i], ROUTE_STOPS[i + 1]]));
      }
      state.selectedDay = 0;
      state.selectedId = ROUTE_STOPS[0].id;
      state.editingKey = null;
      state.progress = 0;
      setPlaying(false);
      closeStaySheet();
      renderByosBanner();
      rebuildDayControlsAndLegend();
      renderNotes();
      rebuildGeoTopos();
      if (state.layer === "admin") renderSvg();
      else syncLeafletMarkers(true);
      hydrateGeoForPlan("kr", ROUTE_STOPS);
    }

    function deleteCurrentPlan() {
      const idx = savedPlansList.findIndex((p) => p.id === byosMeta.id);
      if (idx >= 0) savedPlansList.splice(idx, 1);
      ROUTE_STOPS.splice(0, ROUTE_STOPS.length);
      ROUTE_DAYS.splice(0, ROUTE_DAYS.length);
      projectedStops = [];
      routeLegs = [];
      state.selectedDay = 0;
      state.selectedId = null;
      state.editingKey = null;
      state.confirmDelete = false;
      state.isReadOnlyShare = false;
      state.shareRef = null;
      state.shareRefType = null;
      byosMeta.owner = null;
      byosMeta.importedFrom = null;
      pendingRemoteDoc = null;
      setPlaying(false);
      closeStaySheet();
      renderByosBanner();
      setEditMode(false);
      rebuildDayControlsAndLegend();
      if (state.layer === "admin") renderSvg();
      else if (leafletRouteLayer) leafletRouteLayer.clearLayers();
      flashByosMsg("일정을 완전히 삭제했습니다");
    }

    function renderDangerZone() {
      if (!dangerZoneEl) return;
      const show = state.editMode && !state.isReadOnlyShare && ROUTE_STOPS.length > 0;
      dangerZoneEl.hidden = !show;
      if (!show) {
        dangerZoneEl.innerHTML = "";
        return;
      }
      const curPlan = savedPlansList.find((p) => p.id === byosMeta.id);
      const isHidden = !!(curPlan && curPlan.hidden);
      dangerZoneEl.innerHTML = `
        <div class="map-danger-btns">
          <button type="button" class="pill-btn" id="map-plan-hide-btn">${isHidden ? "일정 다시 보이기" : "일정 숨기기"}</button>
          <button type="button" class="pill-btn btn-danger" id="map-plan-delete-btn" aria-expanded="${state.confirmDelete}">일정 삭제</button>
        </div>
        ${state.confirmDelete ? `
          <div class="map-delete-confirm" id="map-delete-confirm" role="alertdialog" aria-label="일정 삭제 확인">
            <p class="map-delete-prompt">이 일정을 완전히 삭제하려면 아래에 <strong>${escHtml(byosMeta.title)}</strong> 을(를) 그대로 입력하세요.</p>
            <div class="map-delete-row">
              <input type="text" class="map-delete-input" id="map-delete-input" placeholder="${escHtml(byosMeta.title)}" autocomplete="off" aria-label="삭제 확인 일정 제목 입력">
              <button type="button" class="pill-btn btn-danger" id="map-delete-confirm-btn" disabled>완전히 삭제</button>
              <button type="button" class="pill-btn" id="map-delete-cancel-btn">취소</button>
            </div>
          </div>
        ` : ""}
      `;

      const hideBtn = dangerZoneEl.querySelector("#map-plan-hide-btn");
      if (hideBtn) {
        hideBtn.addEventListener("click", () => {
          let target = savedPlansList.find((p) => p.id === byosMeta.id);
          if (!target) {
            target = { id: byosMeta.id, title: byosMeta.title, range: `${ROUTE_DAYS.length}일`, count: ROUTE_STOPS.length, hidden: false, doc: toByosPlanDoc() };
            savedPlansList.push(target);
          }
          target.hidden = !target.hidden;
          flashByosMsg(target.hidden ? "일정을 숨김 처리했습니다" : "숨긴 일정을 다시 표시합니다");
          renderDangerZone();
          renderSidebarPlans();
        });
      }
      const delBtn = dangerZoneEl.querySelector("#map-plan-delete-btn");
      if (delBtn) {
        delBtn.addEventListener("click", () => {
          state.confirmDelete = !state.confirmDelete;
          renderDangerZone();
          if (state.confirmDelete) {
            const inp = dangerZoneEl.querySelector("#map-delete-input");
            if (inp) inp.focus();
          }
        });
      }
      if (state.confirmDelete) {
        const inp = dangerZoneEl.querySelector("#map-delete-input");
        const confirmBtn = dangerZoneEl.querySelector("#map-delete-confirm-btn");
        const cancelBtn = dangerZoneEl.querySelector("#map-delete-cancel-btn");
        if (inp && confirmBtn) {
          inp.addEventListener("input", () => {
            confirmBtn.disabled = inp.value.trim() !== byosMeta.title.trim();
          });
          inp.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !confirmBtn.disabled) {
              e.preventDefault();
              deleteCurrentPlan();
            }
          });
          confirmBtn.addEventListener("click", () => {
            if (inp.value.trim() === byosMeta.title.trim()) deleteCurrentPlan();
          });
        }
        if (cancelBtn) {
          cancelBtn.addEventListener("click", () => {
            state.confirmDelete = false;
            renderDangerZone();
          });
        }
      }
    }

    if (byosImportInput) {
      byosImportInput.addEventListener("change", async () => {
        const file = byosImportInput.files && byosImportInput.files[0];
        byosImportInput.value = "";
        if (!file || !window.ShByos) return;
        try {
          const doc = await window.ShByos.readJsonFile(file, "plan");
          state.isReadOnlyShare = false;
          state.shareRef = null;
          state.shareRefType = null;
          const existingIdx = savedPlansList.findIndex((p) => p.id === doc.id);
          const item = {
            id: doc.id,
            title: doc.meta.title,
            range: `${(doc.data.entries[0] && doc.data.entries[0].date || "2026-12").slice(2, 7).replace("-", "/")}`,
            count: doc.data.entries.length,
            hidden: false,
            importedFrom: doc.meta.importedFrom || null,
            doc
          };
          if (existingIdx >= 0) savedPlansList[existingIdx] = item;
          else savedPlansList.push(item);
          applyByosPlanDoc(doc, `불러온 BYOS 일정: ${doc.meta.title} (rev ${doc.meta.rev})`);
          flashByosMsg("BYOS JSON을 불러왔습니다");
        } catch (err) {
          flashByosMsg(`불러오기 실패: ${err.message || err}`);
        }
      });
    }

    if (byosCopyLocalBtn) {
      byosCopyLocalBtn.addEventListener("click", async () => {
        const copyDoc = toByosPlanDoc();
        const newId = `${byosMeta.id}-copy-${Date.now().toString(36).slice(-4)}`;
        copyDoc.id = newId;
        if (copyDoc.meta) delete copyDoc.meta.shares;
        const isLive = state.shareRefType === "url" || state.shareRefType === "gd" || state.shareRefType === "od";
        if (isLive && state.shareRef) {
          copyDoc.meta.importedFrom = {
            ref: state.shareRef,
            title: byosMeta.title,
            rev: byosMeta.rev,
            importedAt: new Date().toISOString(),
            status: "linked"
          };
        }
        state.isReadOnlyShare = false;
        state.shareRef = null;
        state.shareRefType = null;
        byosMeta.id = newId;
        byosMeta.importedFrom = copyDoc.meta.importedFrom ? { ...copyDoc.meta.importedFrom } : null;
        savedPlansList.push({
          id: newId,
          title: copyDoc.meta.title,
          range: `${ROUTE_DAYS.length}일`,
          count: ROUTE_STOPS.length,
          hidden: false,
          importedFrom: byosMeta.importedFrom,
          doc: copyDoc
        });
        if (window.ShByos && window.ShByos.createLocalAdapter) {
          try {
            await window.ShByos.createLocalAdapter().save(`plans/${newId}.plan.json`, copyDoc);
          } catch (_) { /* IndexedDB 불가 환경 무시 */ }
        }
        renderByosBanner();
        renderNotes();
        flashByosMsg(isLive ? "내 저장소로 복사했습니다 (원본 링크 연동 중)" : "내 저장소로 복사했습니다");
      });
    }

    async function refreshFromUplink(applyImmediately = true) {
      if (!window.ShByos || !byosMeta.importedFrom || !byosMeta.importedFrom.ref) return null;
      const res = await window.ShByos.checkLinkedUpdate(toByosPlanDoc());
      if (res.status === "update-available") {
        if (applyImmediately && res.remoteDoc) {
          const nextImp = {
            ...byosMeta.importedFrom,
            rev: res.remoteRev || byosMeta.rev + 1,
            status: "linked"
          };
          delete nextImp.remoteRev;
          const merged = JSON.parse(JSON.stringify(res.remoteDoc));
          merged.id = byosMeta.id;
          merged.meta.importedFrom = nextImp;
          pendingRemoteDoc = null;
          const pl = savedPlansList.find((p) => p.id === byosMeta.id);
          if (pl) {
            pl.doc = merged;
            pl.importedFrom = nextImp;
          }
          if (window.ShByos.createLocalAdapter) {
            try { await window.ShByos.createLocalAdapter().save(`plans/${byosMeta.id}.plan.json`, merged); } catch (_) {}
          }
          applyByosPlanDoc(merged);
          flashByosMsg(`업링크에서 최신 변경 사항(v${nextImp.rev})을 반영했습니다`);
          return { status: "linked", importedFrom: byosMeta.importedFrom };
        }
        byosMeta.importedFrom.status = "update-available";
        byosMeta.importedFrom.remoteRev = res.remoteRev;
        pendingRemoteDoc = res.remoteDoc;
        flashByosMsg(`새 버전(v${res.remoteRev})을 찾았습니다`);
      } else if (res.status === "broken") {
        byosMeta.importedFrom.status = "broken";
        flashByosMsg("원본 링크가 만료되었거나 사라졌습니다 (저장된 사본은 유지됩니다)");
      } else if (res.status === "linked") {
        byosMeta.importedFrom.status = "linked";
        flashByosMsg("업링크와 동기화됨 (최신 상태)");
      } else {
        flashByosMsg("통신 상태로 확인할 수 없습니다 — 기존 연동 상태를 유지합니다");
      }
      const pl = savedPlansList.find((p) => p.id === byosMeta.id);
      if (pl) pl.importedFrom = { ...byosMeta.importedFrom };
      renderByosBanner();
      renderSidebarPlans();
      return { status: res.status, importedFrom: byosMeta.importedFrom };
    }

    async function disconnectUplink() {
      byosMeta.importedFrom = null;
      pendingRemoteDoc = null;
      const pl = savedPlansList.find((p) => p.id === byosMeta.id);
      if (pl) {
        pl.importedFrom = null;
        if (pl.doc && pl.doc.meta) delete pl.doc.meta.importedFrom;
      }
      if (window.ShByos && window.ShByos.createLocalAdapter) {
        try { await window.ShByos.createLocalAdapter().save(`plans/${byosMeta.id}.plan.json`, toByosPlanDoc()); } catch (_) {}
      }
      renderByosBanner();
      renderSidebarPlans();
      flashByosMsg("업링크 연결을 끊어 독립 일정으로 전환했습니다");
    }

    if (byosCheckUpdateBtn) {
      byosCheckUpdateBtn.addEventListener("click", () => { refreshFromUplink(true); });
    }

    if (byosApplyUpdateBtn) {
      byosApplyUpdateBtn.addEventListener("click", () => {
        if (!pendingRemoteDoc || !byosMeta.importedFrom) return;
        const nextImp = {
          ...byosMeta.importedFrom,
          rev: (pendingRemoteDoc.meta && pendingRemoteDoc.meta.rev) || byosMeta.importedFrom.remoteRev || byosMeta.rev + 1,
          status: "linked"
        };
        delete nextImp.remoteRev;
        const merged = JSON.parse(JSON.stringify(pendingRemoteDoc));
        merged.id = byosMeta.id;
        merged.meta.importedFrom = nextImp;
        pendingRemoteDoc = null;
        const pl = savedPlansList.find((p) => p.id === byosMeta.id);
        if (pl) {
          pl.doc = merged;
          pl.importedFrom = nextImp;
        }
        applyByosPlanDoc(merged);
        flashByosMsg("원본의 최신 변경 사항을 반영했습니다");
      });
    }

    if (byosUnlinkBtn) {
      byosUnlinkBtn.addEventListener("click", () => { disconnectUplink(); });
    }

    if (byosResetBtn) {
      byosResetBtn.addEventListener("click", restoreDemoPlan);
    }

    // URL 공유 참조(#/map.html?s=z:... | url:... | gd:... | od:...)가 있으면 BYOS JSON 자동 로드
    // 링크(url · gd · od)로 받은 경우 받는 쪽에서도 로컬 저장소에 다운로드해 관리하되 업링크 주소를 기억한다(표준).
    (async function checkIncomingByosShare() {
      if (!window.ShByos) return;
      const hash = window.location.hash || "";
      const qIdx = hash.indexOf("?");
      if (qIdx < 0) return;
      const params = new URLSearchParams(hash.slice(qIdx + 1));
      const sParam = params.get("s");
      if (!sParam) return;
      const parsedRef = window.ShByos.parseShareRef(sParam);
      const refType = parsedRef ? parsedRef.type : "z";
      const isLiveLink = refType === "url" || refType === "gd" || refType === "od";
      try {
        const doc = await window.ShByos.loadSharedJson(sParam, { expectedKind: "plan" });
        if (destroyed) return;
        state.shareRef = sParam;
        state.shareRefType = refType;
        if (isLiveLink) {
          const localId = `${doc.id || "linked-plan"}-link`;
          const localDoc = JSON.parse(JSON.stringify(doc));
          localDoc.id = localId;
          localDoc.meta = localDoc.meta || {};
          delete localDoc.meta.shares;
          localDoc.meta.importedFrom = {
            ref: sParam,
            title: localDoc.meta.title || "공유 일정",
            rev: localDoc.meta.rev || 1,
            importedAt: new Date().toISOString(),
            status: "linked"
          };
          state.isReadOnlyShare = false;
          const existingIdx = savedPlansList.findIndex((p) => p.id === localId);
          const item = {
            id: localId,
            title: localDoc.meta.title || "공유 일정",
            range: `${(localDoc.data && localDoc.data.entries && localDoc.data.entries[0] && localDoc.data.entries[0].date || "2026-12").slice(2, 7).replace("-", "/")}`,
            count: (localDoc.data && localDoc.data.entries || []).length,
            hidden: false,
            importedFrom: localDoc.meta.importedFrom,
            doc: localDoc
          };
          if (existingIdx >= 0) savedPlansList[existingIdx] = item;
          else savedPlansList.push(item);
          if (window.ShByos.createLocalAdapter) {
            try { await window.ShByos.createLocalAdapter().save(`plans/${localId}.plan.json`, localDoc); } catch (_) {}
          }
          applyByosPlanDoc(localDoc);
        } else {
          state.isReadOnlyShare = true;
          applyByosPlanDoc(doc);
        }
      } catch (err) {
        if (!destroyed) flashByosMsg(`공유 일정 열기 실패: ${err.message || err}`);
      }
    })();

    // ---------- 지도 사이드바(일정 목록) · 상단 헤더 편집/공유 버튼 ----------
    let sidebarPaneEl = null;
    let shareSheetEl = null;
    let shareSheetBackdrop = null;
    const createdLiveShares = [];
    const SamplePlans = window.SiteModules && window.SiteModules.MapSamplePlans;
    let sampleSeed = (SamplePlans && SamplePlans.DEFAULT_SEED) || 20261222;
    const savedPlansList = [
      {
        id: "geoje-3day-demo",
        cc: "kr",
        title: "부울경 3일 여행 (BYOS 견본)",
        range: "26/12 · 3일",
        count: 5,
        hidden: false,
        doc: null // 기본 예시
      },
      ...(SamplePlans && typeof SamplePlans.buildAllCountryPlans === "function"
        ? SamplePlans.buildAllCountryPlans(sampleSeed)
        : [])
    ];

    function rerollSamplePlans() {
      if (!SamplePlans || typeof SamplePlans.buildAllCountryPlans !== "function") return;
      sampleSeed = ((sampleSeed * 1664525 + 1013904223) ^ Date.now()) >>> 0;
      const fresh = SamplePlans.buildAllCountryPlans(sampleSeed);
      const keep = savedPlansList.filter((p) => !p.isSample);
      savedPlansList.splice(0, savedPlansList.length, ...keep, ...fresh);
      const curMatch = fresh.find((p) => p.id === byosMeta.id);
      if (curMatch && curMatch.doc) {
        applyByosPlanDoc(curMatch.doc);
      } else {
        renderSidebarPlans();
      }
      flashByosMsg(`${fresh.length}개국 3박 4일 가상 일정을 새로 뽑았습니다`);
    }

    function closeShareSheet() {
      if (shareSheetEl) { shareSheetEl.remove(); shareSheetEl = null; }
      if (shareSheetBackdrop) { shareSheetBackdrop.remove(); shareSheetBackdrop = null; }
    }

    function openShareSheet() {
      closeStaySheet();
      closeShareSheet();

      const fmtIso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      const addDaysIso = (iso, n) => {
        const [y, m, d] = iso.split("-").map(Number);
        return fmtIso(new Date(y, m - 1, d + n));
      };
      const mdStr = (iso) => (iso ? iso.slice(5).replace("-", "/") : "");
      const untilStr = (iso) => (iso ? `${iso.replace(/-/g, "/")}까지` : "기한 없음");
      const leftStr = (iso) => {
        if (!iso) return "";
        const diff = Math.ceil((Date.parse(`${iso}T23:59:59`) - Date.now()) / 86400000);
        if (diff < 0) return "만료됨";
        if (diff === 0) return "오늘까지";
        return `${diff}일 남음`;
      };
      const parseEmails = (raw) => {
        const parts = String(raw || "").split(/[\s,;]+/).map((v) => v.trim().toLowerCase()).filter(Boolean);
        const uniq = [...new Set(parts)];
        const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        const emails = uniq.filter((v) => emailRe.test(v));
        const bad = uniq.filter((v) => !emailRe.test(v));
        return { emails, bad };
      };

      const today = fmtIso(new Date());
      const maxEnd = addDaysIso(today, 364);
      const baseDays = [...new Set((byosMeta.baseDates || []).filter(Boolean))].sort();
      const firstDay = baseDays[0] || today;
      const lastDay = baseDays[baseDays.length - 1] || firstDay;
      const tripEndDisabled = lastDay < today;

      const formState = {
        mode: "link", // "link" | "file"
        chip: tripEndDisabled ? "d7" : "tripEnd",
        endDate: tripEndDisabled ? addDaysIso(today, 7) : lastDay,
        from: firstDay,
        to: lastDay,
        scope: { memo: true, seats: false, booking: false, actual: false },
        audience: "anyone",
        emailText: "",
        confirmUnlink: false
      };

      const MODE_DESC = {
        link: "사후 편집이 서로에게 업데이트 됩니다.",
        file: "독립적인 일정으로 파일이 전달됩니다."
      };

      const chipDateOf = (chipId) => {
        if (chipId === "tripEnd") return lastDay;
        if (chipId === "d1") return addDaysIso(today, 1);
        if (chipId === "d30") return addDaysIso(today, 30);
        return addDaysIso(today, 7);
      };
      const currentScopeObj = () => {
        const partial = baseDays.length > 1 && (formState.from !== firstDay || formState.to !== lastDay);
        return {
          memo: formState.scope.memo,
          seats: formState.scope.seats,
          booking: formState.scope.booking,
          actual: false,
          ...(partial ? { from: formState.from, to: formState.to } : {})
        };
      };
      const summaryTextOf = (sc, aud, emails) => {
        const parts = [];
        if (sc.from && sc.to) parts.push(`${mdStr(sc.from)}~${mdStr(sc.to)}`);
        if (sc.memo) parts.push("메모");
        if (sc.seats) parts.push("좌석 · 탑승자");
        if (sc.booking) parts.push("예약 · 결제");
        if (!parts.length) parts.push("기본 일정");
        parts.push(aud === "emails" ? `지정 ${emails.length}명 (${emails.slice(0, 2).join(", ")}${emails.length > 2 ? "…" : ""})` : "링크 있는 누구나");
        return parts.join(" · ");
      };
      const validateForm = () => {
        if (baseDays.length > 1 && formState.from > formState.to) return "보여 줄 날짜의 처음이 끝보다 늦습니다.";
        if (formState.mode === "link") {
          if (!formState.endDate || formState.endDate < today) return "만료일은 오늘 이후여야 합니다.";
          if (formState.endDate > maxEnd) return "만료일은 최대 1년(365일)까지 정할 수 있습니다.";
          if (formState.audience === "emails") {
            const { emails, bad } = parseEmails(formState.emailText);
            if (bad.length) return `메일 주소를 확인해 주세요: ${bad.slice(0, 3).join(", ")}`;
            if (!emails.length) return "받는 사람의 구글 계정 메일을 적어 주세요.";
            if (emails.length > 20) return "받는 사람은 20명까지 적을 수 있습니다.";
          }
        }
        return null;
      };

      const backdrop = document.createElement("div");
      backdrop.className = "cg-bs-backdrop";
      backdrop.addEventListener("click", closeShareSheet);

      const sheet = document.createElement("section");
      sheet.className = "cg-bs-sheet is-full cg-bs-share";
      sheet.id = "map-share-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-labelledby", "cg-share-title");
      sheet.tabIndex = -1;

      const dayOptionsHtml = (sel) => baseDays.map((d) => `<option value="${d}"${d === sel ? " selected" : ""}>${mdStr(d)}</option>`).join("");
      const ownerInfo = formatOwnerDisplay(resolveOwner());

      sheet.innerHTML = `
        <button type="button" class="cg-bs-grip-btn" data-share-close aria-label="공유 서랍 닫기" title="닫기">
          <span class="cg-bs-grip" aria-hidden="true"></span>
        </button>
        <div class="cg-sh-titlebar" id="cg-share-title">
          ${ownerInfo.empty
            ? `<button type="button" class="cg-sh-owner is-guest" id="share-owner-login" title="${escHtml(ownerInfo.full)}">${escHtml(ownerInfo.text)}</button>`
            : `<span class="cg-sh-owner" id="share-owner-label" title="${escHtml(ownerInfo.full)}">${escHtml(ownerInfo.text)}</span>`}
          <div class="cg-sh-title-actions" id="share-uplink-actions" hidden>
            <button type="button" class="cg-bs-icon-btn" id="share-uplink-refresh" title="업링크에서 변경 내용 다시 받기" aria-label="업링크 새로고침">${icon("refresh-cw")}</button>
            <button type="button" class="cg-bs-icon-btn cg-sh-link-btn" id="share-uplink-toggle" title="링크 연결 끊기" aria-label="링크 연결 끊기">${icon("link")}</button>
          </div>
        </div>

        <div class="cg-sh-unlink-confirm" id="share-unlink-confirm" role="alertdialog" aria-label="링크 연결 끊기 확인" hidden>
          <p class="cg-sh-unlink-msg">링크 연결을 끊을까요? 저장된 내 일정은 유지되며, 이후 원본 변경 내용이 자동으로 반영되지 않습니다.</p>
          <div class="cg-sh-unlink-btns">
            <button type="button" class="pill-btn btn-danger" id="share-unlink-yes">링크 끊기</button>
            <button type="button" class="pill-btn" id="share-unlink-no">유지</button>
          </div>
        </div>

        <section class="cg-sh-section">
          <div class="cg-sh-form">
            <span class="cg-sh-label" id="share-mode-lbl">공유방식</span>
            <div class="cg-sh-ctrl cg-sh-mode-ctrl">
              <div class="cg-sh-chips" role="radiogroup" aria-labelledby="share-mode-lbl">
                <button type="button" role="radio" class="cg-sh-chip" data-share-mode="link" aria-checked="true">링크</button>
                <button type="button" role="radio" class="cg-sh-chip" data-share-mode="file" aria-checked="false">파일복사</button>
              </div>
              <p class="cg-sh-mode-desc" id="share-mode-desc">${MODE_DESC.link}</p>
            </div>

            <span class="cg-sh-label" id="share-expiry-lbl" data-link-only>기간</span>
            <div class="cg-sh-ctrl" data-link-only>
              <span class="cg-sh-until">
                <input class="cg-sh-input" type="date" id="share-expiry-date" value="${formState.endDate}" min="${today}" max="${maxEnd}" aria-label="링크가 열리는 마지막 날">
                까지
              </span>
              <div class="cg-sh-chips" role="radiogroup" aria-labelledby="share-expiry-lbl">
                <button type="button" role="radio" class="cg-sh-chip" data-exp-chip="d1" aria-checked="${formState.chip === "d1"}">1일</button>
                <button type="button" role="radio" class="cg-sh-chip" data-exp-chip="d7" aria-checked="${formState.chip === "d7"}">7일</button>
                <button type="button" role="radio" class="cg-sh-chip" data-exp-chip="d30" aria-checked="${formState.chip === "d30"}">30일</button>
                <button type="button" role="radio" class="cg-sh-chip" data-exp-chip="tripEnd" aria-checked="${formState.chip === "tripEnd"}" ${tripEndDisabled ? "disabled" : ""} title="${tripEndDisabled ? "여행 마지막 날이 지났습니다" : "여행 마지막 날까지"}">끝날</button>
              </div>
            </div>

            ${baseDays.length ? `
              <span class="cg-sh-label" id="share-dates-lbl">날짜</span>
              <div class="cg-sh-ctrl" role="group" aria-labelledby="share-dates-lbl">
                <select class="cg-sh-input" id="share-date-from" aria-label="보여 줄 첫날">${dayOptionsHtml(formState.from)}</select>
                <span aria-hidden="true">~</span>
                <select class="cg-sh-input" id="share-date-to" aria-label="보여 줄 끝날">${dayOptionsHtml(formState.to)}</select>
              </div>
            ` : ""}

            <span class="cg-sh-label" id="share-content-lbl" title="일정 이름 · 시각 · 장소 · 숙소 이름은 늘 보입니다">내용</span>
            <div class="cg-sh-checks" role="group" aria-labelledby="share-content-lbl">
              <label><input type="checkbox" data-share-opt="memo" checked> 메모</label>
              <label><input type="checkbox" data-share-opt="seats"> 좌석 · 탑승자</label>
              <label title="예약번호 · 결제 · 숙소 예약 정보 (PIN · 이메일 · 확인 URL 자동 제외)"><input type="checkbox" data-share-opt="booking"> 예약 · 결제</label>
            </div>

            <span class="cg-sh-label" id="share-who-lbl" data-link-only>받는 사람</span>
            <div class="cg-sh-ctrl" data-link-only>
              <div class="cg-sh-chips" role="radiogroup" aria-labelledby="share-who-lbl">
                <button type="button" role="radio" class="cg-sh-chip" data-share-aud="anyone" aria-checked="true">링크 있는 누구나</button>
                <button type="button" role="radio" class="cg-sh-chip" data-share-aud="emails" aria-checked="false">구글 계정 지정</button>
              </div>
              <input class="cg-sh-input cg-sh-wide" id="share-emails-input" type="text" inputmode="email" autocomplete="off" spellcheck="false" placeholder="구글 계정 메일, 쉼표로 20명까지" aria-label="받는 사람 구글 계정 메일" hidden>
            </div>
          </div>

          <p class="cg-sh-problem" id="share-sheet-problem" hidden></p>
        </section>

        <section class="cg-sh-section cg-sh-made-wrap" id="share-made-list-sec" aria-labelledby="share-made-title" hidden>
          <h4 id="share-made-title" class="cg-sh-sec-title">만든 링크 0개</h4>
          <ul class="cg-sh-list" id="share-made-list"></ul>
        </section>

        <div class="cg-sh-footer-actions">
          <button type="button" class="cg-sh-btn cg-btn-primary" id="share-sheet-submit">공유</button>
          <button type="button" class="cg-sh-btn" id="share-sheet-cancel">취소</button>
        </div>
      `;

      const ownerLoginBtn = sheet.querySelector("#share-owner-login");
      const uplinkActionsEl = sheet.querySelector("#share-uplink-actions");
      const uplinkRefreshBtn = sheet.querySelector("#share-uplink-refresh");
      const uplinkToggleBtn = sheet.querySelector("#share-uplink-toggle");
      const unlinkConfirmEl = sheet.querySelector("#share-unlink-confirm");
      const unlinkYesBtn = sheet.querySelector("#share-unlink-yes");
      const unlinkNoBtn = sheet.querySelector("#share-unlink-no");
      const modeDescEl = sheet.querySelector("#share-mode-desc");
      const expiryInput = sheet.querySelector("#share-expiry-date");
      const fromSel = sheet.querySelector("#share-date-from");
      const toSel = sheet.querySelector("#share-date-to");
      const emailsInput = sheet.querySelector("#share-emails-input");
      const submitBtn = sheet.querySelector("#share-sheet-submit");
      const cancelBtn = sheet.querySelector("#share-sheet-cancel");
      const problemEl = sheet.querySelector("#share-sheet-problem");
      const madeListSec = sheet.querySelector("#share-made-list-sec");
      const madeListTitle = sheet.querySelector("#share-made-title");
      const madeListEl = sheet.querySelector("#share-made-list");

      async function copyWithToast(text, okMsg) {
        let copied = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          try { await navigator.clipboard.writeText(text); copied = true; } catch (_) {}
        }
        flashByosMsg(copied ? okMsg : `${okMsg} (복사 준비)`);
      }

      function syncUplinkUI() {
        const hasUplink = !!(byosMeta.importedFrom && byosMeta.importedFrom.ref);
        uplinkActionsEl.hidden = !hasUplink;
        if (hasUplink) {
          const isBroken = byosMeta.importedFrom.status === "broken";
          uplinkToggleBtn.classList.toggle("is-broken", isBroken);
          uplinkToggleBtn.innerHTML = icon(isBroken ? "unlink" : "link");
          uplinkToggleBtn.title = isBroken ? "링크 끊김 · 연결 해제" : "업링크 연동 중 · 눌러서 링크 끊기";
        } else {
          formState.confirmUnlink = false;
        }
        unlinkConfirmEl.hidden = !hasUplink || !formState.confirmUnlink;
      }

      function syncFormUI() {
        const isLink = formState.mode === "link";
        sheet.querySelectorAll("[data-share-mode]").forEach((b) => {
          b.setAttribute("aria-checked", String(b.dataset.shareMode === formState.mode));
        });
        modeDescEl.textContent = MODE_DESC[formState.mode];
        sheet.querySelectorAll("[data-link-only]").forEach((el) => {
          el.hidden = !isLink;
        });
        expiryInput.value = formState.endDate;
        sheet.querySelectorAll("[data-exp-chip]").forEach((b) => {
          b.setAttribute("aria-checked", String(b.dataset.expChip === formState.chip));
        });
        sheet.querySelectorAll("[data-share-aud]").forEach((b) => {
          b.setAttribute("aria-checked", String(b.dataset.shareAud === formState.audience));
        });
        emailsInput.hidden = !isLink || formState.audience !== "emails";
        const prob = validateForm();
        submitBtn.disabled = !!prob;
        problemEl.textContent = prob || "";
        problemEl.hidden = !prob;
        madeListSec.hidden = !isLink || createdLiveShares.length === 0;
        syncUplinkUI();
      }

      function renderMadeLinks() {
        madeListTitle.textContent = `만든 링크 ${createdLiveShares.length}개`;
        madeListEl.innerHTML = createdLiveShares.map((item) => `
          <li class="cg-sh-item" data-live-share="${item.id}">
            <div class="cg-sh-item-top">
              <strong>${untilStr(item.endDate)}</strong>
              <span class="cg-sh-hint">${leftStr(item.endDate)}</span>
            </div>
            <div class="cg-sh-item-sub">${escHtml(item.summary)}</div>
            <div class="cg-sh-item-btns">
              <button type="button" class="cg-sh-small" data-live-copy="${item.id}">링크 복사</button>
              <button type="button" class="cg-sh-small is-danger" data-live-cut="${item.id}">끊기</button>
            </div>
          </li>
        `).join("");
        madeListSec.hidden = formState.mode !== "link" || createdLiveShares.length === 0;
      }

      if (ownerLoginBtn) {
        ownerLoginBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          closeShareSheet();
          const Contact = window.SiteModules && window.SiteModules.Contact;
          if (Contact && typeof Contact.openLogin === "function") {
            Contact.openLogin();
          } else {
            const loginNav = document.getElementById("nav-login");
            if (loginNav) loginNav.click();
          }
        });
      }

      uplinkRefreshBtn.addEventListener("click", async () => {
        uplinkRefreshBtn.disabled = true;
        try {
          await refreshFromUplink(true);
        } finally {
          uplinkRefreshBtn.disabled = false;
          syncUplinkUI();
        }
      });

      uplinkToggleBtn.addEventListener("click", () => {
        formState.confirmUnlink = !formState.confirmUnlink;
        syncUplinkUI();
      });

      unlinkYesBtn.addEventListener("click", async () => {
        await disconnectUplink();
        formState.confirmUnlink = false;
        syncUplinkUI();
      });

      unlinkNoBtn.addEventListener("click", () => {
        formState.confirmUnlink = false;
        syncUplinkUI();
      });

      sheet.querySelectorAll("[data-share-close]").forEach((btn) => btn.addEventListener("click", closeShareSheet));
      cancelBtn.addEventListener("click", closeShareSheet);

      sheet.querySelectorAll("[data-share-mode]").forEach((btn) => {
        btn.addEventListener("click", () => {
          formState.mode = btn.dataset.shareMode === "file" ? "file" : "link";
          syncFormUI();
        });
      });

      expiryInput.addEventListener("change", () => {
        formState.endDate = expiryInput.value;
        formState.chip = null;
        syncFormUI();
      });
      sheet.querySelectorAll("[data-exp-chip]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (btn.disabled) return;
          formState.chip = btn.dataset.expChip;
          formState.endDate = chipDateOf(formState.chip);
          syncFormUI();
        });
      });
      if (fromSel) {
        fromSel.addEventListener("change", () => {
          formState.from = fromSel.value;
          syncFormUI();
        });
      }
      if (toSel) {
        toSel.addEventListener("change", () => {
          formState.to = toSel.value;
          syncFormUI();
        });
      }
      sheet.querySelectorAll("[data-share-opt]").forEach((chk) => {
        chk.addEventListener("change", () => {
          formState.scope[chk.dataset.shareOpt] = chk.checked;
          syncFormUI();
        });
      });
      sheet.querySelectorAll("[data-share-aud]").forEach((btn) => {
        btn.addEventListener("click", () => {
          formState.audience = btn.dataset.shareAud;
          syncFormUI();
          if (formState.audience === "emails") emailsInput.focus();
        });
      });
      emailsInput.addEventListener("input", () => {
        formState.emailText = emailsInput.value;
        syncFormUI();
      });

      submitBtn.addEventListener("click", async () => {
        if (validateForm() || !window.ShByos) return;
        const sc = currentScopeObj();
        const copy = window.ShByos.buildShareCopy(toByosPlanDoc(), sc);
        if (formState.mode === "file") {
          window.ShByos.exportJsonFile(copy, `${copy.id}.plan.json`);
          flashByosMsg(`${copy.id}.plan.json 파일을 저장했습니다 (독립 일정)`);
          closeShareSheet();
          return;
        }
        const encoded = await window.ShByos.encodeShareHash(copy);
        const shareUrl = `${window.location.origin}${window.location.pathname}#/map.html?s=z:${encoded}`;
        const { emails } = parseEmails(formState.emailText);
        const id = `sh-${Date.now().toString(36)}`;
        createdLiveShares.unshift({
          id,
          url: shareUrl,
          endDate: formState.endDate,
          summary: summaryTextOf(sc, formState.audience, emails)
        });
        submitBtn.dataset.lastShareUrl = shareUrl;
        const hdrShare = document.getElementById("header-share-btn");
        if (hdrShare) hdrShare.dataset.lastShareUrl = shareUrl;
        await copyWithToast(shareUrl, "공유 링크를 복사했습니다");
        closeShareSheet();
      });

      madeListEl.addEventListener("click", async (e) => {
        const copyTarget = e.target.closest("[data-live-copy]");
        if (copyTarget) {
          const item = createdLiveShares.find((x) => x.id === copyTarget.dataset.liveCopy);
          if (item) {
            await copyWithToast(item.url, "공유 링크를 복사했습니다");
            closeShareSheet();
          }
          return;
        }
        const cutTarget = e.target.closest("[data-live-cut]");
        if (cutTarget) {
          const idx = createdLiveShares.findIndex((x) => x.id === cutTarget.dataset.liveCut);
          if (idx >= 0) {
            createdLiveShares.splice(idx, 1);
            renderMadeLinks();
            flashByosMsg("공유 링크를 끊었습니다");
          }
        }
      });

      document.body.append(backdrop, sheet);
      shareSheetBackdrop = backdrop;
      shareSheetEl = sheet;
      syncFormUI();
      renderMadeLinks();
      sheet.focus();
    }

    function setEditMode(next) {
      state.editMode = !!next;
      if (!state.editMode) {
        state.editingKey = null;
        state.confirmDelete = false;
      }
      if (layoutEl) layoutEl.classList.toggle("is-edit-mode", state.editMode);
      const Header = window.SiteModules && window.SiteModules.Header;
      if (Header && typeof Header.updateAction === "function") {
        Header.updateAction("edit", {
          pressed: state.editMode,
          label: state.editMode ? "편집 끝내기" : "편집"
        });
      }
      renderNotes();
    }

    function renderSidebarPlans() {
      if (!sidebarPaneEl) return;
      // 표준: 사이드바의 일정 목록에는 일정의 제목만 표시한다
      const plansHtml = savedPlansList.map((pl) => {
        const isCurrent = pl.id === byosMeta.id;
        const imp = pl.importedFrom;
        let linkIcon = "";
        if (imp && imp.ref) {
          if (imp.status === "broken") linkIcon = `<span class="byos-link-ico is-broken" title="원본 링크 끊김">${icon("unlink", "ico-sm")}</span>`;
          else if (imp.status === "update-available") linkIcon = `<span class="byos-link-ico is-update" title="원본 업데이트 있음">${icon("link", "ico-sm")}</span>`;
          else linkIcon = `<span class="byos-link-ico" title="원본 링크 연동 중">${icon("link", "ico-sm")}</span>`;
        }
        const hiddenTag = pl.hidden ? `<em class="map-side-hidden-tag">숨김</em>` : "";
        return `
          <li>
            <button type="button" class="map-side-plan-btn${isCurrent ? " is-active" : ""}${pl.hidden ? " is-hidden-plan" : ""}" data-side-plan="${pl.id}" data-country="${pl.cc || ""}">
              <span class="map-side-plan-title">${linkIcon}${escHtml(pl.title)}${hiddenTag}</span>
            </button>
          </li>
        `;
      }).join("");

      const hasSamples = !!(SamplePlans && typeof SamplePlans.buildAllCountryPlans === "function");
      sidebarPaneEl.innerHTML = `
        <div class="map-side-wrap">
          <div class="map-side-sec-head">
            <span>일정 (${savedPlansList.length})</span>
            <span class="map-side-head-actions">
              ${hasSamples ? `<button type="button" class="site-action-btn" data-side-reroll title="가상 3박 4일 일정 다시 뽑기">재뽑기</button>` : ""}
              <button type="button" class="site-action-btn" data-side-import>+ JSON</button>
            </span>
          </div>
          <ul class="map-side-plans">${plansHtml}</ul>
        </div>
      `;
    }

    if (window.SiteModules.Navigation && typeof window.SiteModules.Navigation.setSidebarCustomPane === "function") {
      window.SiteModules.Navigation.setSidebarCustomPane({
        id: "tab-map-plans",
        title: "일정 목록",
        render: (pane) => {
          sidebarPaneEl = pane;
          pane.addEventListener("click", (e) => {
            if (e.target.closest("[data-side-reroll]")) {
              rerollSamplePlans();
              return;
            }
            if (e.target.closest("[data-side-import]") && byosImportInput) {
              byosImportInput.click();
              return;
            }
            const planBtn = e.target.closest("[data-side-plan]");
            if (planBtn) {
              const target = savedPlansList.find((p) => p.id === planBtn.dataset.sidePlan);
              if (target) {
                state.isReadOnlyShare = false;
                state.shareRef = null;
                state.shareRefType = null;
                if (target.doc) applyByosPlanDoc(target.doc, target.importedFrom || target.isSample ? "" : `불러온 BYOS 일정: ${target.title}`);
                else restoreDemoPlan();
              }
              return;
            }
          });
          renderSidebarPlans();
        }
      });
    }

    // 다루는 내용이 일정일 때: 상단 헤더에 편집 버튼(i-edit)과 공유 버튼(i-share) 제공 (표준)
    if (window.SiteModules.Header) {
      if (typeof window.SiteModules.Header.setActions === "function") {
        window.SiteModules.Header.setActions([
          {
            id: "edit",
            icon: "edit",
            label: "편집",
            pressed: state.editMode,
            onClick: () => {
              setEditMode(!state.editMode);
              if (window.SiteModules.Header.toast) {
                window.SiteModules.Header.toast(state.editMode ? "편집 모드 켜짐" : "편집 모드 꺼짐");
              }
            }
          }
        ]);
      }
      if (typeof window.SiteModules.Header.setShareVisible === "function") {
        window.SiteModules.Header.setShareVisible(true);
      }
      if (typeof window.SiteModules.Header.setShareHandler === "function") {
        window.SiteModules.Header.setShareHandler(openShareSheet, "일정 공유");
      }
    }

    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (shareSheetEl) {
          closeShareSheet();
        } else if (staySheetEl) {
          closeStaySheet();
        } else if (state.openSettings) {
          state.openSettings = false;
          syncPopUI();
        } else if (state.fullscreen) {
          state.fullscreen = false;
          card.classList.remove("is-fullscreen");
          fullBtn.setAttribute("aria-pressed", "false");
          fullBtn.innerHTML = icon("maximize");
          fullBtn.title = "크게보기";
          applyLayout();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);

    // 헤더 화면별 설정(톱니): 레이어 · 도로 단계 · 범례 · 지도 글자 크기 · 화면 배치 (상세설정과 완전 동기화)
    let settingsWrap = null;
    function resolveEffectiveLayout() {
      const vw = window.innerWidth;
      if (vw <= 600) return "vertical";
      if (state.layout === "vertical") return "vertical";
      if (state.layout === "split") return "split";
      return vw >= 1280 ? "split" : "vertical";
    }
    function applyLayout() {
      if (!layoutEl) return;
      const eff = resolveEffectiveLayout();
      layoutEl.dataset.layout = eff;
      layoutEl.dataset.vorder = state.verticalOrder;
      layoutEl.dataset.side = state.splitSide;
      if (eff === "split" && !state.fullscreen) {
        if (state.splitWidth >= 240) {
          const maxW = Math.max(300, (layoutEl.clientWidth || window.innerWidth) - 280);
          layoutEl.style.setProperty("--map-split-w", `${Math.min(state.splitWidth, maxW)}px`);
        } else {
          layoutEl.style.removeProperty("--map-split-w");
        }
        if (state.splitHeight >= 240) {
          layoutEl.style.setProperty("--map-split-h", `${state.splitHeight}px`);
        } else {
          layoutEl.style.removeProperty("--map-split-h");
        }
      } else {
        layoutEl.style.removeProperty("--map-split-w");
        layoutEl.style.removeProperty("--map-split-h");
      }
      if (cornerResizer) {
        cornerResizer.hidden = eff !== "split" || state.fullscreen;
      }
      syncHeaderSettingsUI();
      if (state.layer === "admin") requestAnimationFrame(renderSvg);
      else if (leafletMap) setTimeout(() => leafletMap.invalidateSize(), 60);
    }

    // 전체보기(2단) 안쪽 하단 모서리 드래그로 지도 폭 · 높이 동시 조절
    if (cornerResizer) {
      let cornerDrag = null;
      cornerResizer.addEventListener("pointerdown", (e) => {
        if (layoutEl.dataset.layout !== "split" || state.fullscreen) return;
        e.preventDefault();
        e.stopPropagation();
        cornerDrag = {
          startX: e.clientX,
          startY: e.clientY,
          startW: card.getBoundingClientRect().width,
          startH: bodyEl.getBoundingClientRect().height,
          layoutW: layoutEl.getBoundingClientRect().width || window.innerWidth,
          side: state.splitSide
        };
        layoutEl.classList.add("is-resizing-map");
        if (cornerResizer.setPointerCapture) {
          try { cornerResizer.setPointerCapture(e.pointerId); } catch (_) { /* ignore */ }
        }
      });
      cornerResizer.addEventListener("pointermove", (e) => {
        if (!cornerDrag) return;
        e.preventDefault();
        const dx = e.clientX - cornerDrag.startX;
        const dy = e.clientY - cornerDrag.startY;
        const rawW = cornerDrag.side === "right" ? cornerDrag.startW - dx : cornerDrag.startW + dx;
        const maxW = Math.max(300, cornerDrag.layoutW - 280);
        const nextW = Math.round(Math.max(260, Math.min(maxW, rawW)));
        const maxH = Math.min(900, Math.max(320, Math.round(window.innerHeight * 0.85)));
        const nextH = Math.round(Math.max(260, Math.min(maxH, cornerDrag.startH + dy)));
        state.splitWidth = nextW;
        state.splitHeight = nextH;
        layoutEl.style.setProperty("--map-split-w", `${nextW}px`);
        layoutEl.style.setProperty("--map-split-h", `${nextH}px`);
        if (state.layer === "admin") renderSvg();
        else if (leafletMap) leafletMap.invalidateSize();
      });
      const finishCornerDrag = () => {
        if (!cornerDrag) return;
        cornerDrag = null;
        layoutEl.classList.remove("is-resizing-map");
        if (Settings && Settings.set) {
          Settings.set("mapSplitWidth", String(state.splitWidth));
          Settings.set("mapSplitHeight", String(state.splitHeight));
        }
        if (state.layer === "admin") renderSvg();
        else if (leafletMap) leafletMap.invalidateSize();
      };
      cornerResizer.addEventListener("pointerup", finishCornerDrag);
      cornerResizer.addEventListener("pointercancel", finishCornerDrag);
      cornerResizer.addEventListener("dblclick", (e) => {
        e.preventDefault();
        e.stopPropagation();
        state.splitWidth = 0;
        state.splitHeight = 0;
        if (Settings && Settings.set) {
          Settings.set("mapSplitWidth", "");
          Settings.set("mapSplitHeight", "");
        }
        applyLayout();
      });
    }

    const onWindowResize = () => {
      if (!destroyed) applyLayout();
    };
    window.addEventListener("resize", onWindowResize);

    function setMapFontScale(nextVal) {
      const clamped = Math.round(Math.max(0.7, Math.min(1.6, nextVal)) * 100) / 100;
      state.mapFontScale = clamped;
      if (Settings && Settings.set) Settings.set("mapFontScale", String(clamped));
      syncHeaderSettingsUI();
      renderSvg();
    }
    function syncHeaderSettingsUI() {
      if (!settingsWrap) return;
      settingsWrap.querySelectorAll("[data-hdr-layer]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.hdrLayer === state.layer));
      });
      settingsWrap.querySelectorAll("[data-hdr-road]").forEach((b) => {
        b.setAttribute("aria-pressed", String(Number(b.dataset.hdrRoad) === state.roadLevel));
      });
      settingsWrap.querySelectorAll("[data-hdr-layout]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.hdrLayout === state.layout));
      });
      settingsWrap.querySelectorAll("[data-hdr-vorder]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.hdrVorder === state.verticalOrder));
      });
      settingsWrap.querySelectorAll("[data-hdr-side]").forEach((b) => {
        b.setAttribute("aria-pressed", String(b.dataset.hdrSide === state.splitSide));
      });
      const lgChk = settingsWrap.querySelector("[data-hdr-legend]");
      if (lgChk) lgChk.checked = state.showLegend;
      const tbChk = settingsWrap.querySelector("[data-hdr-titlebar]");
      if (tbChk) tbChk.checked = state.showTitlebar;
      const fsVal = settingsWrap.querySelector("[data-hdr-map-font-val]");
      if (fsVal) fsVal.textContent = `${Math.round(state.mapFontScale * 100)}%`;
      const dec = settingsWrap.querySelector('[data-hdr-map-font="dec"]');
      const rst = settingsWrap.querySelector('[data-hdr-map-font="reset"]');
      const inc = settingsWrap.querySelector('[data-hdr-map-font="inc"]');
      if (dec) dec.disabled = state.mapFontScale <= 0.701;
      if (inc) inc.disabled = state.mapFontScale >= 1.599;
      if (rst) rst.setAttribute("aria-pressed", String(Math.abs(state.mapFontScale - 1) < 0.001));
    }

    if (window.SiteModules.Header && typeof window.SiteModules.Header.setPanels === "function") {
      filterWrap = document.createElement("div");
      filterWrap.className = "cal-filter-content";
      filterWrap.innerHTML = `
        <table class="cal-filter-table">
          <tbody>
            <tr>
              <th>일차</th>
              <td>
                <div class="cal-filter-options" data-hdr-day-list></div>
              </td>
            </tr>
          </tbody>
        </table>
      `;
      filterWrap.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-hdr-day]");
        if (!btn) return;
        state.selectedDay = Number(btn.dataset.hdrDay);
        renderNotes();
        if (state.playing) setPlaying(true, true);
        else if (state.layer === "admin") renderSvg();
      });

      settingsWrap = document.createElement("div");
      settingsWrap.className = "cal-filter-content";
      settingsWrap.innerHTML = `
        <table class="cal-filter-table">
          <tbody>
            <tr>
              <th>화면 배치</th>
              <td>
                <div class="cal-filter-options">
                  <button type="button" class="pill-btn" data-hdr-layout="auto" aria-pressed="${state.layout === "auto"}">자동(기본)</button>
                  <button type="button" class="pill-btn" data-hdr-layout="vertical" aria-pressed="${state.layout === "vertical"}">세로보기</button>
                  <button type="button" class="pill-btn" data-hdr-layout="split" aria-pressed="${state.layout === "split"}">2단 보기</button>
                </div>
              </td>
            </tr>
            <tr>
              <th>세로보기 순서</th>
              <td>
                <div class="cal-filter-options">
                  <button type="button" class="pill-btn" data-hdr-vorder="map-first" aria-pressed="${state.verticalOrder === "map-first"}">지도 우선</button>
                  <button type="button" class="pill-btn" data-hdr-vorder="plan-first" aria-pressed="${state.verticalOrder === "plan-first"}">일정 우선</button>
                </div>
              </td>
            </tr>
            <tr>
              <th>전체보기 지도 위치</th>
              <td>
                <div class="cal-filter-options">
                  <button type="button" class="pill-btn" data-hdr-side="left" aria-pressed="${state.splitSide === "left"}">왼쪽</button>
                  <button type="button" class="pill-btn" data-hdr-side="right" aria-pressed="${state.splitSide === "right"}">오른쪽</button>
                </div>
              </td>
            </tr>
            <tr>
              <th>레이어</th>
              <td>
                <div class="cal-filter-options">
                  <button type="button" class="pill-btn" data-hdr-layer="admin" aria-pressed="${state.layer === "admin"}">행정구역도</button>
                  <button type="button" class="pill-btn" data-hdr-layer="satellite" aria-pressed="${state.layer === "satellite"}">위성지도</button>
                </div>
              </td>
            </tr>
            <tr>
              <th>도로 표시</th>
              <td>
                <div class="cal-filter-options">
                  <button type="button" class="cg-map-pop-circle" data-hdr-road="0" title="도로 숨김" aria-label="도로 숨김" aria-pressed="${state.roadLevel === 0}">0</button>
                  <button type="button" class="cg-map-pop-circle" data-hdr-road="1" title="도로 1단계" aria-label="도로 1단계" aria-pressed="${state.roadLevel === 1}">1</button>
                  <button type="button" class="cg-map-pop-circle" data-hdr-road="2" title="도로 2단계" aria-label="도로 2단계" aria-pressed="${state.roadLevel === 2}">2</button>
                </div>
              </td>
            </tr>
            <tr>
              <th>지도 글자 크기</th>
              <td>
                <div class="cal-filter-options">
                  <button type="button" class="pill-btn" data-hdr-map-font="dec">더 작게</button>
                  <button type="button" class="pill-btn" data-hdr-map-font="reset" aria-pressed="true">기본크기</button>
                  <button type="button" class="pill-btn" data-hdr-map-font="inc">더 크게</button>
                  <span class="font-scale-value" data-hdr-map-font-val>${Math.round(state.mapFontScale * 100)}%</span>
                </div>
              </td>
            </tr>
            <tr>
              <th>표시</th>
              <td>
                <div class="cal-filter-options">
                  <label class="cal-filter-chip"><input type="checkbox" data-hdr-titlebar ${state.showTitlebar ? "checked" : ""}> 지도 타이틀바</label>
                  <label class="cal-filter-chip"><input type="checkbox" data-hdr-legend ${state.showLegend ? "checked" : ""}> 범례</label>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      `;
      settingsWrap.querySelectorAll("[data-hdr-layout]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.layout = btn.dataset.hdrLayout;
          if (Settings && Settings.set) Settings.set("mapLayout", state.layout);
          applyLayout();
        });
      });
      settingsWrap.querySelectorAll("[data-hdr-vorder]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.verticalOrder = btn.dataset.hdrVorder;
          if (Settings && Settings.set) Settings.set("mapVerticalOrder", state.verticalOrder);
          applyLayout();
        });
      });
      settingsWrap.querySelectorAll("[data-hdr-side]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.splitSide = btn.dataset.hdrSide;
          if (Settings && Settings.set) Settings.set("mapSplitSide", state.splitSide);
          applyLayout();
        });
      });
      settingsWrap.querySelectorAll("[data-hdr-layer]").forEach((btn) => {
        btn.addEventListener("click", () => setLayer(btn.dataset.hdrLayer));
      });
      settingsWrap.querySelectorAll("[data-hdr-road]").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.roadLevel = Number(btn.dataset.hdrRoad);
          if (Settings && Settings.set) Settings.set("mapRoadLevel", String(state.roadLevel));
          syncPopUI();
          syncHeaderSettingsUI();
          renderSvg();
        });
      });
      settingsWrap.querySelector('[data-hdr-map-font="dec"]').addEventListener("click", () => setMapFontScale(state.mapFontScale - 0.1));
      settingsWrap.querySelector('[data-hdr-map-font="reset"]').addEventListener("click", () => setMapFontScale(1));
      settingsWrap.querySelector('[data-hdr-map-font="inc"]').addEventListener("click", () => setMapFontScale(state.mapFontScale + 0.1));
      settingsWrap.querySelector("[data-hdr-titlebar]").addEventListener("change", (e) => {
        state.showTitlebar = e.target.checked;
        titlebarEl.hidden = !state.showTitlebar;
        if (Settings && Settings.set) Settings.set("mapShowTitlebar", state.showTitlebar ? "true" : "false");
        if (state.layer === "admin") requestAnimationFrame(renderSvg);
        else if (leafletMap) setTimeout(() => leafletMap.invalidateSize(), 60);
      });
      settingsWrap.querySelector("[data-hdr-legend]").addEventListener("change", (e) => {
        state.showLegend = e.target.checked;
        legendEl.hidden = !state.showLegend;
        if (Settings && Settings.set) Settings.set("mapShowLegend", state.showLegend ? "true" : "false");
        syncPopUI();
      });
      window.SiteModules.Header.setPanels({ filter: filterWrap, settings: settingsWrap });
      rebuildDayControlsAndLegend();
      syncHeaderSettingsUI();
    }

    // 현재 가시 영역(+ 상하좌우 반 화면 여유)의 1°×1° 도로 칸을 동적으로 받는다 (rules/map.md 「필요할 때 받기」)
    function scheduleVisibleRoads(wLng, sLat, eLng, nLat) {
      if (roadFetchTimer) clearTimeout(roadFetchTimer);
      roadFetchTimer = setTimeout(async () => {
        if (destroyed || state.layer !== "admin" || state.roadLevel <= 0) return;
        const padLng = Math.min(1.0, (eLng - wLng) * 0.5);
        const padLat = Math.min(1.0, (nLat - sLat) * 0.5);
        try {
          const added = await loadRoadCells([wLng - padLng, sLat - padLat, eLng + padLng, nLat + padLat]);
          if (!destroyed && added > 0) {
            state.hasRoads = true;
            if (state.layer === "admin") renderSvg();
          }
        } catch (err) {
          console.warn("[MapDemo] 가시 영역 도로 칸을 받지 못했습니다:", err);
        }
      }, 140);
    }

    const onOnline = () => {
      roadGraph.failedCells.clear();
      if (!destroyed && state.layer === "admin") renderSvg();
    };
    window.addEventListener("online", onOnline);

    // 즉시 1차 렌더 (화면 배치 적용 + 오프라인/대체 윤곽 + 이동 노트)
    applyLayout();
    renderSvg();
    renderNotes();
    syncPopUI();

    // 컨테이너 크기 변화(크게보기 · 창 리사이즈 · 패널 열림) 시 실제 가시 영역 기준으로 다시 그림
    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (destroyed) return;
        if (state.layer === "admin") renderSvg();
        else if (leafletMap) leafletMap.invalidateSize();
      });
      resizeObserver.observe(container.querySelector("#map-demo-body"));
    }

    // 비동기로 현재 일정 국가의 실제 행정경계(1단계 + 겹치는 2단계 + 세계지도 이웃 땅)와 1°×1° 큰길 로드
    async function hydrateGeoForPlan(cc, stops) {
      const seq = ++geoLoadSeq;
      const targetCC = (cc || "kr").toLowerCase();
      const targetStops = (stops || ROUTE_STOPS).slice();

      // 다른 나라로 전환할 때 기존 나라의 잔상을 지우고 캐시된 세계지도를 즉시 투영한다
      if (targetCC !== lastHydratedCC) {
        geoData.provinces = targetCC === "kr" ? FALLBACK_FEATURES : [];
        geoData.subs = [];
        geoData.foreign = worldFeaturesCache ? worldFeaturesCache.slice() : [];
        rebuildGeoTopos();
        if (state.layer === "admin") renderSvg();
      }

      try {
        const primaryReq = loadAdminGeo(targetCC, 1).catch(() => null);
        const jpReq = targetCC === "kr" ? loadAdminGeo("jp", 1).catch(() => null) : Promise.resolve(null);
        const worldReq = worldFeaturesCache
          ? Promise.resolve({ features: worldFeaturesCache })
          : loadWorldLite().catch(() => null);

        const [primary1, jp1, world] = await Promise.all([primaryReq, jpReq, worldReq]);
        if (destroyed || seq !== geoLoadSeq) return;

        if (world && world.features && !worldFeaturesCache) {
          worldFeaturesCache = world.features;
        }

        const hasPrimary = !!(primary1 && primary1.features && primary1.features.length);
        const hasJp = !!(jp1 && jp1.features && jp1.features.length);
        const loadedCCs = new Set();
        if (hasPrimary) loadedCCs.add(targetCC);
        if (hasJp) loadedCCs.add("jp");

        if (hasPrimary || hasJp) {
          geoData.provinces = [
            ...(hasPrimary ? primary1.features : []),
            ...(hasJp ? jp1.features : [])
          ];
          state.hasRealGeo = true;
        } else if (targetCC === "kr") {
          geoData.provinces = FALLBACK_FEATURES;
        } else {
          geoData.provinces = [];
        }

        if (worldFeaturesCache) {
          geoData.foreign = worldFeaturesCache.filter((f) => {
            const code = f.properties && f.properties.code;
            return !loadedCCs.has(code);
          });
        }

        // 현재 일정 범위와 겹치는 상위 구역(최대 6개)의 2단계(시군구 등) 경계를 자동 로드
        const b = proj.bounds;
        const pad = 0.25;
        let subParentCodes = [];
        if (hasPrimary) {
          for (const f of primary1.features) {
            const p = f.properties || {};
            const code = p.code;
            const fb = p.bbox;
            if (!code || !fb) continue;
            if (fb[2] >= b.minLng - pad && fb[0] <= b.maxLng + pad && fb[3] >= b.minLat - pad && fb[1] <= b.maxLat + pad) {
              subParentCodes.push(code);
            }
          }
          if (subParentCodes.length > 6) {
            // 일정 경유지가 직접 포함된 구역을 우선 유지
            const scored = subParentCodes.map((code) => {
              const feat = primary1.features.find((f) => f.properties && f.properties.code === code);
              const fb = feat && feat.properties && feat.properties.bbox;
              let hits = 0;
              if (fb) {
                for (const s of targetStops) {
                  if (s.lng >= fb[0] && s.lng <= fb[2] && s.lat >= fb[1] && s.lat <= fb[3]) hits++;
                }
              }
              return { code, hits };
            }).sort((a, c) => c.hits - a.hits);
            subParentCodes = scored.slice(0, 6).map((x) => x.code);
          }
        }

        // 1단계 행정경계 먼저 반영
        geoData.subs = [];
        lastHydratedCC = targetCC;
        rebuildGeoTopos();
        if (state.layer === "admin") renderSvg();

        if (subParentCodes.length) {
          const subResults = await Promise.all(
            subParentCodes.map((code) => loadAdminGeo(targetCC, 2, code).catch(() => null))
          );
          if (destroyed || seq !== geoLoadSeq) return;
          const subFeatures = [];
          for (const sr of subResults) {
            if (sr && sr.features && sr.features.length) subFeatures.push(...sr.features);
          }
          if (subFeatures.length) {
            geoData.subs = subFeatures;
            rebuildGeoTopos();
            if (state.layer === "admin") renderSvg();
          }
        }
      } catch (err) {
        console.warn("[MapDemo] 실제 행정경계를 불러오지 못해 간략 윤곽으로 표시합니다:", err);
      }

      // 큰길 타일 로드 및 A* 경로 계산
      try {
        const b = proj.bounds;
        await loadRoadCells([b.minLng - 0.4, b.minLat - 0.4, b.maxLng + 0.4, b.maxLat + 0.4]);
        if (destroyed || seq !== geoLoadSeq || !roadGraph.addedCells.size) return;
        let anyRoad = false;
        const nextLegs = [];
        for (let i = 0; i < ROUTE_STOPS.length - 1; i++) {
          const path = findRoadPathSync(ROUTE_STOPS[i], ROUTE_STOPS[i + 1]);
          if (path && path.length > 2) {
            nextLegs.push(makeLeg(path));
            anyRoad = true;
          } else {
            nextLegs.push(makeLeg([ROUTE_STOPS[i], ROUTE_STOPS[i + 1]]));
          }
        }
        routeLegs = nextLegs;
        state.hasRoads = anyRoad || roadGraph.x.length > 0;
        if (state.layer === "admin") renderSvg();
        else drawLeafletRoute();
      } catch (err) {
        console.warn("[MapDemo] 큰길 자료를 불러오지 못해 직선 경로로 표시합니다:", err);
      }
    }

    hydrateGeoForPlan("kr", ROUTE_STOPS);

    if (typeof window.SiteModules.registerPageCleanup === "function") {
      window.SiteModules.registerPageCleanup(() => {
        destroyed = true;
        closeShareSheet();
        closeStaySheet();
        setPlaying(false);
        if (roadFetchTimer) { clearTimeout(roadFetchTimer); roadFetchTimer = null; }
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("online", onOnline);
        window.removeEventListener("resize", onWindowResize);
        if (resizeObserver) {
          resizeObserver.disconnect();
          resizeObserver = null;
        }
        if (leafletMap) {
          leafletMap.remove();
          leafletMap = null;
        }
      });
    }
  }

  return {
    mount: mount,
    ROUTE_STOPS: ROUTE_STOPS,
    ROUTE_DAYS: ROUTE_DAYS
  };
})();
