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
    { day: 2, title: "2일차", color: "#00897b", summary: "통영시장 → 통영 케이블카", legs: [2, 3], stops: [3, 4] },
    { day: 3, title: "3일차", color: "#fb8c00", summary: "창원실내수영장 → 진해루", legs: [4, 5], stops: [5, 6] }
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
      note: "2일차 오전. 거제 숙소에서 출발해 통영 중앙전통시장에 도착합니다."
    },
    {
      id: "tongyeong-cablecar",
      order: 5,
      day: 2,
      name: "통영 케이블카",
      region: "경남 통영시",
      time: "2일차 14:30",
      lat: 34.8253,
      lng: 128.4264,
      note: "2일차 오후. 미륵산 한려수도 조망 케이블카로 이동합니다."
    },
    {
      id: "changwon-pool",
      order: 6,
      day: 3,
      name: "창원실내수영장",
      region: "경남 창원시",
      time: "3일차 10:30",
      lat: 35.2323,
      lng: 128.6634,
      note: "3일차 오전. 통영에서 창원실내수영장으로 이동합니다."
    },
    {
      id: "jinhaeru",
      order: 7,
      day: 3,
      name: "진해루",
      region: "경남 창원시 진해구",
      time: "3일차 14:00",
      lat: 35.1462,
      lng: 128.6908,
      note: "3일차 오후. 진해만 해변공원 진해루에서 부울경 일정을 마무리합니다."
    }
  ];

  const DEFAULT_ROUTE_DAYS = JSON.parse(JSON.stringify(ROUTE_DAYS));
  const DEFAULT_ROUTE_STOPS = JSON.parse(JSON.stringify(ROUTE_STOPS));
  const DAY_COLORS = ["#1e88e5", "#00897b", "#fb8c00", "#8e24aa", "#e53935", "#3949ab", "#00acc1"];
  const LEG_COLORS = ["#1e88e5", "#00897b", "#fb8c00", "#8e24aa", "#e53935", "#3949ab", "#00acc1", "#7cb342", "#d81b60", "#6d4c41"];
  const LOCAL_PLANS_KEY = "iseohyun_byos_plans_v1";
  const ACTIVE_PLAN_KEY = "iseohyun_byos_active_plan_id";

  const MIN_ZOOM = 0.06;
  const MAX_ZOOM = 180;
  // 표준(rules/map.md): 위도 1°당 화면 260px 미만으로 축소(전국·주변국 조망 수준)되면 도로를 표시·요청하지 않는다
  const ROAD_MIN_PX_PER_DEG = 260;
  const ROAD_RETRY_MS = 30000;
  // 표준(rules/map.md · map-neighbor-admin-dynamic): 축척 ≥ 36 px/deg · 화면 경도 폭 ≤ 24°(위도 ≤ 20°)에서
  // 화면(+15% 여유)에 드러나는 이웃 나라의 1단계 행정구역(대용량 > 900KB는 lite, 소국은 adm0)을 동적 수신해 대체한다
  const NEIGHBOR_MIN_PX_PER_DEG = 36;
  const NEIGHBOR_MAX_LNG_DEG = 24;
  const NEIGHBOR_MAX_LAT_DEG = 20;
  const NEIGHBOR_MAX_DETAIL_GZ = 900 * 1024;
  const NEIGHBOR_MAX_PER_VIEW = 6;
  const NEIGHBOR_RETRY_MS = 30000;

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
  let catalogResolved = null;
  const neighborRawCache = new Map(); // cc -> Feature[]
  const neighborInFlight = new Set();
  const neighborFailed = new Map(); // cc -> timestamp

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
    if (cache && (hash || relPath === "catalog.json")) {
      const headers = {
        "content-type": "application/json",
        "x-geo-bytes": String(new Blob([text]).size),
        "x-geo-saved": new Date().toISOString()
      };
      if (hash) headers["x-geo-hash"] = hash;
      await cache.put(cacheUrl, new Response(text, { headers })).catch(() => {});
    }
    return data;
  }

  function getCatalog() {
    if (!catalogPromise) {
      catalogPromise = fetchGeoJson("catalog.json", null).then((cat) => {
        catalogResolved = cat;
        return cat;
      }).catch((err) => {
        catalogPromise = null;
        throw err;
      });
    }
    return catalogPromise;
  }

  async function loadAdminGeo(cc, level, parent, opts) {
    const cat = await getCatalog();
    const entry = cat.countries && cat.countries[cc] && cat.countries[cc].admin;
    if (!entry || entry.status !== "ready") return null;
    const manifest = await fetchGeoJson(entry.manifest, entry.hash);
    const dir = entry.manifest.replace(/manifest\.json$/, "");
    let same = manifest.files.filter((f) => f.level === level && (level < 2 || parent === undefined || f.parent === parent));
    if (!same.length && level === 1 && parent === undefined) {
      same = manifest.files.filter((f) => f.level === 0);
    }
    if (!same.length) return null;
    const detail = same.find((f) => f.lod === "detail");
    const lite = same.find((f) => f.lod === "lite");
    // 캐나다(7.4MB) · 러시아(3.6MB) 등 초대형 detail 파일은 lite가 있으면 우선 선택해 전환 지연을 방지한다
    const maxGz = (opts && opts.maxDetailGz) || NEIGHBOR_MAX_DETAIL_GZ;
    let picked = detail || same[0];
    if (level === 1 && detail && lite && (detail.gz || 0) > maxGz) picked = lite;
    if (level >= 2 && (picked.gz || 0) > 1200000) return null;
    return fetchGeoJson(dir + picked.file, picked.hash);
  }

  async function loadWorldDetail() {
    const cat = await getCatalog();
    const files = cat.world && cat.world.files;
    if (!files || !files.length) return null;
    const picked = files.find((f) => f.lod === "detail") || files[0];
    return fetchGeoJson(picked.path, picked.hash);
  }

  function clipGeoRing(ring, box) {
    const [w, s, e, n] = box;
    const sides = [
      [(p) => p[0] >= w, (a, b) => [w, a[1] + ((w - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]],
      [(p) => p[0] <= e, (a, b) => [e, a[1] + ((e - a[0]) * (b[1] - a[1])) / (b[0] - a[0])]],
      [(p) => p[1] >= s, (a, b) => [a[0] + ((s - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), s]],
      [(p) => p[1] <= n, (a, b) => [a[0] + ((n - a[1]) * (b[0] - a[0])) / (b[1] - a[1]), n]]
    ];
    let pts = ring;
    for (const [inside, cut] of sides) {
      const out = [];
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i];
        const prev = pts[(i + pts.length - 1) % pts.length];
        if (inside(cur)) {
          if (!inside(prev)) out.push(cut(prev, cur));
          out.push(cur);
        } else if (inside(prev)) {
          out.push(cut(prev, cur));
        }
      }
      pts = out;
      if (!pts.length) break;
    }
    return pts;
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

  async function loadRoadCells(bbox, onProgress) {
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
    let doneCount = 0;
    const totalCount = toFetch.length;
    if (onProgress) onProgress(0, totalCount);
    const results = await Promise.allSettled(toFetch.map((f) => fetchGeoJson(dir + f.file, f.hash).finally(() => {
      doneCount++;
      if (onProgress) onProgress(doneCount, totalCount);
    })));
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

  function findRoadPathSync(a, b, opts) {
    const minRouteM = opts && typeof opts.minRouteM === "number" ? opts.minRouteM : MIN_ROUTE_M;
    const maxSnapLimit = opts && typeof opts.maxSnapM === "number" ? opts.maxSnapM : MAX_SNAP_M;
    const maxDetour = opts && typeof opts.maxDetour === "number" ? opts.maxDetour : MAX_DETOUR;
    const direct = meters(a.lat, a.lng, b.lat, b.lng);
    if (direct < minRouteM || !roadGraph.x.length) return null;
    const maxSnap = Math.min(maxSnapLimit, Math.max(400, direct * 0.65));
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
    if (!best || (direct >= 500 && best.d >= direct * 1.15)) return null;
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
    if (len > direct * maxDetour + 2000) return null;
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

  function icon(name, extraClass = "") {
    const Icons = window.SiteModules && window.SiteModules.Icons;
    return Icons && Icons.html ? Icons.html(name, extraClass) : "";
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

    const initialLayer = savedLayer === "satellite" ? "satellite" : "admin";

    const state = {
      layer: "admin", // 초기 DOM(SVG 표시 · API 숨김)과 일치시키고, 저장값이 satellite면 부팅 직후 setLayer로 전환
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
      showMoves: true, // 표준(header-trail-toggle-moves): 발자취 아이콘(i-trail)으로 이동 수단 출력/생략 토글
      focusBounds: "day", // 표준(map-entry-select-day-all-toggle-pulse): 'day' ↔ 'all' 카메라 토글
      highlightPin: null, // { id, seq } — 2회 확장 강조 펄스 애니메이션
      openMoreMenuId: null, // 타임라인 일정 줄 우측 …(i-more) 빠른 메뉴 열림 대상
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
      hasRoads: false,
      myLoc: null,      // { lat, lng, accuracy }
      locating: false,
      followMyLoc: false,
      focusedMove: null, // { legIdx, fromId, toId, draftMove?: Move | null } | null
      focusedStepIdx: -1
    };

    // 이전 방문에서 BYOS JSON을 불러왔더라도 기본 예시 상태로 깨끗하게 복원
    ROUTE_DAYS.splice(0, ROUTE_DAYS.length, ...JSON.parse(JSON.stringify(DEFAULT_ROUTE_DAYS)));
    ROUTE_STOPS.splice(0, ROUTE_STOPS.length, ...JSON.parse(JSON.stringify(DEFAULT_ROUTE_STOPS)));
    setProjectionBounds(DEFAULT_BOUNDS);

    // 지리 데이터 (초기에는 간략 윤곽, 비동기로 iseohyun/geo 실제 경계 · 세계지도 자세한 판 · 동적 주변국 행정구역 · 도로 로드)
    const geoData = {
      provinces: FALLBACK_FEATURES,
      provTopo: buildEdges(FALLBACK_FEATURES),
      subs: [],
      subTopo: null,
      foreign: [],
      foreignTopo: null,
      neighborTopos: new Map(), // cc -> { features, topo }
      seams: [], // [{ id, fillD, maskD, band }]
      primaryCC: "kr"
    };
    let worldFeaturesCache = null;
    let lastHydratedCC = "";
    let geoLoadSeq = 0;

    function worldFeatureToSvgPath(f) {
      const reach = [-179.5, -80, 179.5, 82];
      const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
      let d = "";
      for (const poly of polys) {
        for (const ring of poly) {
          const clipped = clipGeoRing(ring, reach);
          if (clipped.length < 3) continue;
          let part = "";
          for (let i = 0; i < clipped.length; i++) {
            const [x, y] = project(clipped[i][0], clipped[i][1]);
            part += `${i ? "L" : "M"}${x.toFixed(2)},${y.toFixed(2)}`;
          }
          d += `${part}Z`;
        }
      }
      return d;
    }

    const polyBoxCache = new WeakMap();
    function polyBoxesOf(f) {
      let boxes = polyBoxCache.get(f);
      if (!boxes) {
        boxes = [];
        const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
        for (const poly of polys) {
          const ring = poly[0];
          if (!ring || ring.length < 3) continue;
          let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
          for (const [x, y] of ring) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
          if (x1 > x0 && y1 > y0) boxes.push([x0, y0, x1, y1]);
        }
        polyBoxCache.set(f, boxes);
      }
      return boxes;
    }

    function featureOverlapArea(f, vw, vs, ve, vn) {
      const fb = f.properties && f.properties.bbox;
      if (!fb || fb[2] <= vw || fb[0] >= ve || fb[3] <= vs || fb[1] >= vn) return 0;
      let area = 0;
      for (const [x0, y0, x1, y1] of polyBoxesOf(f)) {
        const ix0 = Math.max(x0, vw), ix1 = Math.min(x1, ve);
        const iy0 = Math.max(y0, vs), iy1 = Math.min(y1, vn);
        if (ix1 > ix0 && iy1 > iy0) area += (ix1 - ix0) * (iy1 - iy0);
      }
      return area;
    }

    function featuresNear(a, b, pad = 0.2) {
      const ab = a.properties && a.properties.bbox;
      const bb = b.properties && b.properties.bbox;
      if (!ab || !bb) return false;
      if (ab[2] + pad < bb[0] || ab[0] - pad > bb[2] || ab[3] + pad < bb[1] || ab[1] - pad > bb[3]) return false;
      const aBoxes = polyBoxesOf(a);
      const bBoxes = polyBoxesOf(b);
      for (const [ax0, ay0, ax1, ay1] of aBoxes) {
        const ew0 = ax0 - pad, es0 = ay0 - pad, ee0 = ax1 + pad, en0 = ay1 + pad;
        for (const [bx0, by0, bx1, by1] of bBoxes) {
          if (bx0 < ee0 && bx1 > ew0 && by0 < en0 && by1 > es0) return true;
        }
      }
      return false;
    }

    function rebuildSeamMasks() {
      if (!worldFeaturesCache || !worldFeaturesCache.length) {
        geoData.seams = [];
        return;
      }
      const primaryCC = (geoData.primaryCC || "kr").toLowerCase();
      const detailedCodes = new Set([primaryCC]);
      for (const cc of geoData.neighborTopos.keys()) detailedCodes.add(cc);
      const band = ((2 * 10) / 111.2) * proj.baseScale;
      const worldPathCache = new Map();
      const getWorldD = (f) => {
        const c = f.properties && f.properties.code;
        if (worldPathCache.has(c)) return worldPathCache.get(c);
        const d = worldFeatureToSvgPath(f);
        worldPathCache.set(c, d);
        return d;
      };
      const seams = [];
      for (const f of worldFeaturesCache) {
        const cc = f.properties && f.properties.code;
        if (!cc || !detailedCodes.has(cc)) continue;
        let maskD = "";
        for (const other of worldFeaturesCache) {
          const oc = other.properties && other.properties.code;
          if (!oc || oc === cc) continue;
          if (!featuresNear(f, other, 0.2)) continue;
          maskD += getWorldD(other);
        }
        if (!maskD) continue;
        const fillD = getWorldD(f);
        if (!fillD) continue;
        seams.push({ id: `map-demo-seam-${cc}`, fillD, maskD, band });
      }
      geoData.seams = seams;
    }

    function rebuildGeoTopos() {
      const primaryCC = (geoData.primaryCC || "kr").toLowerCase();
      geoData.provTopo = geoData.provinces && geoData.provinces.length ? buildEdges(geoData.provinces) : null;
      geoData.subTopo = geoData.subs && geoData.subs.length ? buildEdges(geoData.subs) : null;
      geoData.foreignTopo = geoData.foreign && geoData.foreign.length ? buildEdges(geoData.foreign) : null;
      geoData.neighborTopos.clear();
      for (const [cc, feats] of neighborRawCache.entries()) {
        if (cc === primaryCC || !feats || !feats.length) continue;
        geoData.neighborTopos.set(cc, { features: feats, topo: buildEdges(feats) });
      }
      rebuildSeamMasks();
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
    let neighborFetchTimer = null;
    let myLocWatchId = null;
    let simCameraTarget = null; // { zoom, panX, panY } | null
    let lastSimStepIdx = -1;
    let isScrubbingSim = false;
    let endScrubHandler = null;
    let lastLeafletRouteKey = "";
    let leafletMap = null;
    let leafletTileLayer = null;
    let leafletMarkers = new Map();
    let leafletRouteLayer = null;
    let leafletSimLayer = null;
    let leafletMyLocLayer = null;

    container.innerHTML = `
      <div class="map-demo-layout" id="map-demo-layout" data-layout="vertical" data-vorder="${state.verticalOrder}" data-side="${state.splitSide}">
        <div class="map-demo-col">
        <section class="cg-map-card" id="map-demo-card" aria-label="이동 경로 지도">
          <div class="cg-map-titlebar" id="map-titlebar" ${state.showTitlebar ? "" : "hidden"}>
            <button type="button" class="cg-map-tb-btn" id="map-tb-prev" title="이전 일정" aria-label="이전 일정">${icon("chevron-left")}</button>
            <div class="cg-map-tb-main" id="map-tb-main"></div>
            <button type="button" class="cg-map-tb-btn" id="map-tb-next" title="다음 일정" aria-label="다음 일정">${icon("chevron-right")}</button>
            <span class="cg-map-tb-sep" aria-hidden="true"></span>
            <button type="button" class="cg-map-tb-btn" id="map-btn-play" title="재생" aria-label="재생" aria-pressed="false">${icon("play")}</button>
          </div>
          <div class="cg-map-body" id="map-demo-body">
            <svg class="cg-map-svg${state.locked ? " is-still" : ""}" id="map-demo-svg" viewBox="0 0 ${SVG_W} ${SVG_H}" role="img" aria-label="양산에서 창원실내수영장 이동 경로 지도"></svg>
            <div class="cg-map-api${state.locked ? " is-locked" : ""}" id="map-demo-api" hidden></div>

            <div class="cg-map-controls" role="toolbar" aria-label="지도 조작">
              <button type="button" class="cg-map-ctl" id="map-btn-lock" title="${state.locked ? "지도 잠금 해제" : "지도 잠금"}" aria-label="${state.locked ? "지도 잠금 해제" : "지도 잠금"}" aria-pressed="${state.locked}">${icon(state.locked ? "lock" : "unlock")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-full" title="크게보기" aria-label="크게보기" aria-pressed="false">${icon("maximize")}</button>
              <hr class="cg-map-ctl-sep">
              <button type="button" class="cg-map-ctl" id="map-btn-reset" title="초기화" aria-label="초기화">${icon("rotate-ccw")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-locate" title="내 위치 보기" aria-label="내 위치 보기" aria-pressed="false">${icon("locate")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-layer" title="위성지도 보기" aria-label="위성지도 보기" aria-pressed="false">${icon("layers")}</button>
              <button type="button" class="cg-map-ctl" id="map-btn-settings" title="지도 설정" aria-label="지도 설정" aria-expanded="false">${icon("gear")}</button>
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

            <div class="cg-map-focus-pill" id="map-focus-pill" hidden>
              <span class="cg-map-focus-label" id="map-focus-label"></span>
              <button type="button" class="cg-map-focus-detail" id="map-focus-detail" title="교통편 상세 서랍 열기" aria-label="교통편 상세 서랍 열기">상세</button>
              <button type="button" class="cg-map-focus-exit" id="map-focus-exit" title="전체 경로 보기" aria-label="전체 경로 보기">전체 경로 보기 ×</button>
            </div>
            <div class="cg-map-sim-bar" id="map-sim-bar" hidden>
              <div class="cg-map-sim-top">
                <button type="button" class="cg-map-sim-btn" id="map-sim-prev" title="이전 구간 · 환승" aria-label="이전 구간 · 환승">${icon("chevron-left", "ico-sm")}</button>
                <button type="button" class="cg-map-sim-btn" id="map-sim-play" title="재생/일시정지" aria-label="재생/일시정지" data-icon-state="play">${icon("play", "ico-sm")}</button>
                <button type="button" class="cg-map-sim-btn" id="map-sim-next" title="다음 구간 · 환승" aria-label="다음 구간 · 환승">${icon("chevron-right", "ico-sm")}</button>
                <span class="cg-map-sim-status" id="map-sim-status"></span>
              </div>
              <div class="cg-map-sim-track" id="map-sim-track"></div>
              <input type="range" class="cg-map-sim-range" id="map-sim-range" min="0" max="1000" value="0" aria-label="이동 시뮬레이션 진행률">
            </div>
            <div class="cg-map-tip" id="map-demo-tip" hidden></div>
            <div class="cg-map-toast-slot" id="map-lock-toast" hidden>
              <div class="cg-map-toast" role="status">
                <span>지도가 잠겨 있습니다</span>
                <button type="button" class="cg-map-toast-btn" id="map-unlock-quick">켜기</button>
              </div>
            </div>
            <div class="cg-map-loading" id="map-demo-loading" role="status" aria-live="polite" aria-busy="true">
              <div class="cg-map-loading-spinner" aria-hidden="true"></div>
              <span class="cg-map-loading-text" id="map-demo-loading-text">지도를 불러오는 중...</span>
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
        <div class="cg-map-prefetch" id="map-prefetch-bar" role="status" aria-live="polite" hidden></div>
        </div>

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
    const loadingEl = container.querySelector("#map-demo-loading");
    const loadingTextEl = container.querySelector("#map-demo-loading-text");
    let loadingHideTimer = null;
    function setMapLoading(active, text) {
      if (!loadingEl) return;
      if (loadingHideTimer) {
        clearTimeout(loadingHideTimer);
        loadingHideTimer = null;
      }
      if (active) {
        if (loadingTextEl && text) loadingTextEl.textContent = text;
        loadingEl.hidden = false;
        loadingEl.setAttribute("aria-busy", "true");
        loadingEl.classList.remove("is-hidden");
      } else {
        loadingEl.setAttribute("aria-busy", "false");
        loadingEl.classList.add("is-hidden");
        loadingHideTimer = setTimeout(() => {
          loadingHideTimer = null;
          if (loadingEl && loadingEl.classList.contains("is-hidden")) loadingEl.hidden = true;
        }, 240);
      }
    }
    const focusPillEl = container.querySelector("#map-focus-pill");
    const focusLabelEl = container.querySelector("#map-focus-label");
    const focusDetailBtn = container.querySelector("#map-focus-detail");
    const focusExitBtn = container.querySelector("#map-focus-exit");
    const simBarEl = container.querySelector("#map-sim-bar");
    const simPrevBtn = container.querySelector("#map-sim-prev");
    const simPlayBtn = container.querySelector("#map-sim-play");
    const simNextBtn = container.querySelector("#map-sim-next");
    const simStatusEl = container.querySelector("#map-sim-status");
    const simTrackEl = container.querySelector("#map-sim-track");
    const simRangeEl = container.querySelector("#map-sim-range");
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
    const locateBtn = container.querySelector("#map-btn-locate");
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
      const digits = state.zoom >= 40 ? 3 : state.zoom >= 8 ? 2 : 1;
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
      if (!leg || !leg.pts || !leg.pts.length) return { x: 0, y: 0, lat: 0, lng: 0, idx: 0 };
      const target = Math.max(0, Math.min(1, frac)) * (leg.total || 1);
      let lo = 0;
      let hi = leg.cum.length - 1;
      while (lo + 1 < hi) {
        const mid = (lo + hi) >> 1;
        if (leg.cum[mid] <= target) lo = mid;
        else hi = mid;
      }
      const segLen = leg.cum[hi] - leg.cum[lo] || 1;
      const r = Math.max(0, Math.min(1, (target - leg.cum[lo]) / segLen));
      const a = leg.pts[lo];
      const b = leg.pts[hi];
      return {
        x: a.x + (b.x - a.x) * r,
        y: a.y + (b.y - a.y) * r,
        lat: typeof a.lat === "number" && typeof b.lat === "number" ? a.lat + (b.lat - a.lat) * r : (a.lat || 0),
        lng: typeof a.lng === "number" && typeof b.lng === "number" ? a.lng + (b.lng - a.lng) * r : (a.lng || 0),
        idx: lo
      };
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

    function buildArcLatLngs(a, b, steps = 16) {
      const pts = [];
      const dLat = b.lat - a.lat;
      const dLng = b.lng - a.lng;
      const lift = Math.min(2.5, Math.hypot(dLat, dLng) * 0.16);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pts.push({ lat: a.lat + dLat * t + Math.sin(Math.PI * t) * lift, lng: a.lng + dLng * t });
      }
      return pts;
    }

    function shortBadgeLabel(raw) {
      const s = String(raw || "").trim();
      if (!s) return "";
      return s.length > 18 ? `${s.slice(0, 17)}…` : s;
    }

    function accessModeDash(mode) {
      if (mode === "walk") return "2 4";
      if (mode === "taxi") return "5 3";
      if (mode === "bus") return "6 3";
      return "";
    }

    function accessModeColor(mode, custom) {
      if (custom) return custom;
      if (mode === "taxi") return "#d97706";
      if (mode === "bus") return "#0284c7";
      if (mode === "walk") return "#64748b";
      return "#0052A4";
    }

    function pickAccessOpt(leg) {
      if (!leg || !Array.isArray(leg.options) || !leg.options.length) return null;
      return leg.options.find((o) => o.mode === leg.selectedMode) || leg.options[0];
    }

    function legPtsBetween(a, b, preferRoad) {
      if (preferRoad && roadGraph.x.length) {
        const rp = findRoadPathSync(a, b, { minRouteM: 180, maxSnapM: 3500, maxDetour: 3.6 });
        if (rp && rp.length > 2) return rp;
      }
      return [{ lat: a.lat, lng: a.lng }, { lat: b.lat, lng: b.lng }];
    }

    /**
     * 이동 구간(idx: ROUTE_STOPS[idx] → ROUTE_STOPS[idx+1])을 고유 구간색 + 환승 세부 구간(승차지 연계 · 본선 · 도착지 연계)으로 분해
     */
    function buildLegRenderParts(idx) {
      const from = ROUTE_STOPS[idx];
      const to = ROUTE_STOPS[idx + 1];
      const baseLeg = routeLegs[idx];
      if (!from || !to || !baseLeg) return [];
      const mv = to.move;
      const info = mv && mv.info;
      const legColor = LEG_COLORS[idx % LEG_COLORS.length];
      const mainColor = (info && info.lineColor) || legColor;
      const mainDash = mv && mv.mode === "plane" ? "8 5" : "";
      const mainLabel = shortBadgeLabel((info && info.vehicleLabel) || (mv && mv.by) || "");
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      const modeNames = (Transit && Transit.ACCESS_MODE_LABELS) || { subway: "지하철", bus: "시내버스", taxi: "택시", walk: "도보" };

      const board = info && info.board && typeof info.board.lat === "number" && typeof info.board.lng === "number"
        ? { lat: info.board.lat, lng: info.board.lng }
        : null;
      const alight = info && info.alight && typeof info.alight.lat === "number" && typeof info.alight.lng === "number"
        ? { lat: info.alight.lat, lng: info.alight.lng }
        : null;

      const hasAccess = !!(board && info && info.accessFrom && meters(from.lat, from.lng, board.lat, board.lng) >= 150);
      const hasEgress = !!(alight && info && info.accessTo && meters(alight.lat, alight.lng, to.lat, to.lng) >= 150);

      const hasSubwayLegs = !!(info && Array.isArray(info.subwayLegs) && info.subwayLegs.length);
      const isSubwayMain = !!(mv && info && /지하철|도시철도|호선/.test(`${info.serviceKind || ""} ${mv.by || ""} ${info.lineName || ""}`));
      if (!hasAccess && !hasEgress && !hasSubwayLegs && !isSubwayMain) {
        const legObj = mv && mv.mode === "plane" ? makeLeg(buildArcLatLngs(from, to)) : baseLeg;
        return [{
          key: `leg-${idx}-main`,
          legIdx: idx,
          leg: legObj,
          color: mainColor,
          dash: mainDash,
          label: mainLabel,
          isMain: true
        }];
      }

      const parts = [];
      const mainStart = hasAccess ? board : from;
      const mainEnd = hasEgress ? alight : to;

      if (hasAccess) {
        const opt = pickAccessOpt(info.accessFrom);
        if (opt) {
          const pts = legPtsBetween(from, board, opt.mode === "taxi" || opt.mode === "bus");
          parts.push({
            key: `leg-${idx}-access`,
            legIdx: idx,
            leg: makeLeg(pts),
            color: accessModeColor(opt.mode, opt.lineColor),
            dash: accessModeDash(opt.mode),
            label: shortBadgeLabel(opt.vehicleLabel || modeNames[opt.mode]),
            isMain: false
          });
        }
      }

      if (info && Array.isArray(info.subwayLegs) && info.subwayLegs.length) {
        const cc = byosMeta.country || "kr";
        info.subwayLegs.forEach((sl, si) => {
          const inf = Transit && typeof Transit.inferSubwayMeta === "function"
            ? Transit.inferSubwayMeta(sl.lineName, sl.lineId, sl.region, sl.fromLat, sl.fromLng)
            : { region: sl.region || "", lineId: sl.lineId || "" };
          const rmap = inf.region ? getCachedSubwayRegionMap(cc, inf.region) : null;
          const ln = rmap && Array.isArray(rmap.lines) ? rmap.lines.find((l) => l.id === (inf.lineId || sl.lineId)) : null;
          let stPts = Array.isArray(sl.stations) && sl.stations.length >= 2
            ? sl.stations
            : (typeof sl.fromLat === "number" && typeof sl.toLat === "number"
              ? [{ name: sl.fromName, lat: sl.fromLat, lng: sl.fromLng }, { name: sl.toName, lat: sl.toLat, lng: sl.toLng }]
              : []);
          if (stPts.length >= 2 && ln && Array.isArray(ln.trackPolylines) && ln.trackPolylines.length && Transit && typeof Transit.snapSubwayStationsToTrack === "function") {
            stPts = Transit.snapSubwayStationsToTrack(stPts, ln.trackPolylines);
          }
          if (stPts.length < 2) return;
          const officialColor = (ln && ln.color)
            || (Transit && typeof Transit.resolveOfficialSubwayColor === "function"
              ? Transit.resolveOfficialSubwayColor(inf.lineId || sl.lineId, sl.lineName, sl.color)
              : sl.color)
            || mainColor;
          parts.push({
            key: `leg-${idx}-sub-${si}`,
            legIdx: idx,
            leg: makeLeg(stPts),
            color: officialColor,
            dash: "",
            label: shortBadgeLabel(sl.lineName || mainLabel),
            isMain: true
          });
        });
      } else {
        if (mv && info && /지하철|도시철도|호선/.test(`${info.serviceKind || ""} ${mv.by || ""} ${info.lineName || ""}`)) {
          ensureMoveSubwayHydrated(from, to, mv, true);
        }
        const mainPts = mv && mv.mode === "plane"
          ? buildArcLatLngs(mainStart, mainEnd)
          : legPtsBetween(mainStart, mainEnd, mv && mv.mode !== "train");
        parts.push({
          key: `leg-${idx}-main`,
          legIdx: idx,
          leg: makeLeg(mainPts),
          color: mainColor,
          dash: mainDash,
          label: mainLabel,
          isMain: true
        });
      }

      if (hasEgress) {
        const opt = pickAccessOpt(info.accessTo);
        if (opt) {
          const pts = legPtsBetween(alight, to, opt.mode === "taxi" || opt.mode === "bus");
          parts.push({
            key: `leg-${idx}-egress`,
            legIdx: idx,
            leg: makeLeg(pts),
            color: accessModeColor(opt.mode, opt.lineColor),
            dash: accessModeDash(opt.mode),
            label: shortBadgeLabel(opt.vehicleLabel || modeNames[opt.mode]),
            isMain: false
          });
        }
      }
      return parts;
    }

    function daySwatchBackground(dayInfo) {
      if (!dayInfo || !Array.isArray(dayInfo.legs) || !dayInfo.legs.length) return (dayInfo && dayInfo.color) || DAY_COLORS[0];
      const colors = dayInfo.legs.map((li) => LEG_COLORS[li % LEG_COLORS.length]);
      if (colors.length === 1) return colors[0];
      const stops = colors.map((c, i) => `${c} ${Math.round((i / colors.length) * 100)}%, ${c} ${Math.round(((i + 1) / colors.length) * 100)}%`).join(", ");
      return `linear-gradient(90deg, ${stops})`;
    }

    // ---------- 이동 집중 모드 · 지하철 권역 노선도 · 실제 버스 정류장/도로 노선 · 실시간/시뮬레이션 강화 ----------
    const subwayRegionCache = new Map();
    const subwayRegionPending = new Set();
    const subwayHydratePending = new Set();
    const busCorridorCache = new Map();
    const busCorridorPending = new Set();

    /** 레거시/단일 지하철 저장본을 iseohyun/transit 그래프로 자동 복원(노선 분할 + 환승역 + 공식 노선색) */
    function ensureMoveSubwayHydrated(fromStop, toStop, move, persist) {
      if (!fromStop || !toStop || !move || !move.info) return;
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      if (!Transit || typeof Transit.hydrateMoveSubway !== "function") return;
      const cc = byosMeta.country || "kr";
      const info = move.info;
      const isSubMain = /지하철|도시철도|호선/.test(`${info.serviceKind || ""} ${move.by || ""} ${info.lineName || ""}`);
      const legs = Array.isArray(info.subwayLegs) ? info.subwayLegs : [];
      const needsMain = isSubMain && (!legs.length || legs.some((sl) => !Array.isArray(sl.stations) || sl.stations.length < 2 || !sl.lineId));
      const needsAcc = ["accessFrom", "accessTo"].some((k) => {
        const opt = Transit.selectedAccessOption ? Transit.selectedAccessOption(info[k]) : null;
        return opt && opt.mode === "subway" && (!Array.isArray(opt.subwayLegs) || !opt.subwayLegs.length || opt.subwayLegs.some((sl) => !Array.isArray(sl.stations) || sl.stations.length < 2));
      });
      if (!needsMain && !needsAcc) return;
      const key = `${byosMeta.id}:${fromStop.id}>${toStop.id}:${move.by || ""}`;
      if (subwayHydratePending.has(key)) return;
      subwayHydratePending.add(key);
      Transit.hydrateMoveSubway(fromStop, toStop, move, cc).then((changed) => {
        if (!changed || destroyed) return;
        if (persist && toStop.move === move) {
          persistCurrentPlan();
        }
        lastLeafletRouteKey = "";
        renderNotes();
        if (state.focusedMove && state.focusedMove.fromId === fromStop.id && state.focusedMove.toId === toStop.id) {
          const updatedData = buildFocusedMoveData(state.focusedMove);
          if (updatedData && state.focusedStepIdx >= 0 && updatedData.steps[state.focusedStepIdx]) {
            const st = updatedData.steps[state.focusedStepIdx];
            if (state.layer === "satellite" && leafletMap) flyLeafletToStep(st, updatedData, 0.35);
            else {
              const cam = computeStepCamera(st, updatedData);
              if (cam) { state.zoom = cam.zoom; state.panX = cam.panX; state.panY = cam.panY; }
            }
          }
        }
        if (state.layer === "admin") renderSvg();
        else drawLeafletRoute();
      }).catch(() => { /* ignore */ });
    }

    function getCachedSubwayRegionMap(cc, region) {
      const c = cc || byosMeta.country || "kr";
      const reg = String(region || "").trim();
      const key = `${c}:${reg}`;
      if (subwayRegionCache.has(key)) return subwayRegionCache.get(key);
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      if (!subwayRegionPending.has(key) && Transit && typeof Transit.loadSubwayRegionMap === "function") {
        subwayRegionPending.add(key);
        Transit.loadSubwayRegionMap(c, reg).then((res) => {
          subwayRegionPending.delete(key);
          if (res) {
            subwayRegionCache.set(key, res);
            if (!destroyed) {
              if (state.layer === "admin") renderSvg();
              else drawLeafletRoute();
            }
          }
        }).catch(() => { subwayRegionPending.delete(key); });
      }
      return null;
    }

    /** 저장된 시내버스 구간에 실제 노선 DB(routeNo/fullRoutePts)가 부족할 때 비동기 보강 (실제 버스 노선 우선 → 정류장 축 폴백) */
    function getCachedBusCorridor(fromPt, toPt) {
      if (!fromPt || !toPt || typeof fromPt.lat !== "number" || typeof toPt.lat !== "number") return null;
      const key = `${fromPt.lat.toFixed(4)},${fromPt.lng.toFixed(4)}>${toPt.lat.toFixed(4)},${toPt.lng.toFixed(4)}`;
      if (busCorridorCache.has(key)) return busCorridorCache.get(key);
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      if (!busCorridorPending.has(key) && Transit && (byosMeta.country || "kr") === "kr") {
        busCorridorPending.add(key);
        const lookup = typeof Transit.findKrLocalBusRoute === "function"
          ? Transit.findKrLocalBusRoute(fromPt, toPt).then((real) => {
              if (real) return { ...real, isRoadSnapped: true };
              return typeof Transit.buildKrLocalBusCorridor === "function"
                ? Transit.buildKrLocalBusCorridor(fromPt, toPt)
                : null;
            })
          : (typeof Transit.buildKrLocalBusCorridor === "function"
            ? Transit.buildKrLocalBusCorridor(fromPt, toPt)
            : Promise.resolve(null));
        lookup.then((res) => {
          busCorridorPending.delete(key);
          if (res) {
            busCorridorCache.set(key, res);
            if (!destroyed && state.focusedMove) {
              lastLeafletRouteKey = "";
              if (state.layer === "admin") renderSvg();
              else drawLeafletRoute();
            }
          }
        }).catch(() => { busCorridorPending.delete(key); });
      }
      return null;
    }

    /** 정류장·경유지 시퀀스를 보유한 도로망(roads.json A*)에 스냅해 실제 도로 위 폴리라인을 만든다 */
    function snapWaypointsToRoads(pts) {
      if (!Array.isArray(pts) || pts.length < 2) return pts || [];
      if (roadGraph.eu.length === 0) return pts;
      const out = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dM = meters(a.lat, a.lng, b.lat, b.lng);
        const seg = dM >= 140
          ? (findRoadPathSync(a, b, { minRouteM: 120, maxSnapM: 900, maxDetour: 3.2 }) || [a, b])
          : [a, b];
        if (!out.length) out.push(...seg);
        else out.push(...seg.slice(1));
      }
      return out.length >= 2 ? out : pts;
    }

    function shortStepTransport(transport) {
      return String(transport || "").split("/")[0].trim();
    }

    function sliceSubwayLineFromCache(cc, region, lineId, fromName, destName) {
      const rmap = getCachedSubwayRegionMap(cc, region);
      if (!rmap || !Array.isArray(rmap.lines)) return null;
      const ln = rmap.lines.find((l) => l.id === lineId);
      if (!ln) return null;
      const norm = (s) => String(s || "").replace(/\s+/g, "").replace(/역$/, "");
      const fn = norm(fromName);
      const tn = norm(destName);
      for (const poly of (ln.stationPolylines || ln.polylines || [])) {
        const iA = poly.findIndex((p) => norm(p.name) === fn);
        const iB = poly.findIndex((p) => norm(p.name) === tn);
        if (iA >= 0 && iB >= 0 && iA !== iB) {
          const slice = iA < iB ? poly.slice(iA, iB + 1) : poly.slice(iB, iA + 1).reverse();
          if (slice.length >= 2) return slice;
        }
      }
      return null;
    }

    function stepSimSeconds(st) {
      const m = Math.max(1, Number(st.min) || 3);
      if (st.kind === "transfer") return 2.8;
      if (st.kind === "walk") return Math.max(3.2, Math.min(4.5, m * 0.85));
      if (st.kind === "bus") return Math.max(4.8, Math.min(7.0, m * 0.55));
      if (st.kind === "subway") return Math.max(5.4, Math.min(8.0, m * 0.14));
      return Math.max(3.8, Math.min(6.5, m * 0.25));
    }

    function buildFocusedMoveData(fm) {
      if (!fm) return null;
      const fromStop = ROUTE_STOPS.find((s) => s.id === fm.fromId) || ROUTE_STOPS[fm.legIdx];
      const toStop = ROUTE_STOPS.find((s) => s.id === fm.toId) || ROUTE_STOPS[fm.legIdx + 1];
      if (!fromStop || !toStop) return null;
      const move = fm.draftMove || toStop.move;
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      if (move && move.info) {
        ensureMoveSubwayHydrated(fromStop, toStop, move, !fm.draftMove);
      }
      const rawSteps = (Transit && Transit.buildMoveSteps && move)
        ? Transit.buildMoveSteps(fromStop, toStop, move)
        : [{
            kind: (move && move.mode) || "car",
            transport: (move && move.by) || "이동",
            fromName: fromStop.name,
            fromLat: fromStop.lat,
            fromLng: fromStop.lng,
            destName: toStop.name,
            destLat: toStop.lat,
            destLng: toStop.lng,
            timeText: move && move.min ? `${move.min}분` : "",
            min: (move && move.min) || 15,
            color: LEG_COLORS[Math.max(0, fm.legIdx || 0) % LEG_COLORS.length]
          }];

      const cc = byosMeta.country || "kr";
      const fmtMin = (m) => (Transit && Transit.formatMinutes ? Transit.formatMinutes(m) : `${m}분`);
      const built = [];
      let totalWeight = 0;
      let totalSimSec = 0;

      for (let i = 0; i < rawSteps.length; i++) {
        const st = rawSteps[i];
        let latLngs = null;
        let stopMarkers = [];
        let fullRouteStopMarkers = [];
        let fullRouteLatLngs = null;
        let stepTransport = st.transport;
        let stepStopsCount = st.stopsCount;
        let stepRegion = st.region || "";
        let stepLineId = st.lineId || "";
        let stepColor = st.color;

        const a = typeof st.fromLat === "number" && typeof st.fromLng === "number"
          ? { lat: st.fromLat, lng: st.fromLng, name: st.fromName }
          : { lat: fromStop.lat, lng: fromStop.lng, name: fromStop.name };
        const b = typeof st.destLat === "number" && typeof st.destLng === "number"
          ? { lat: st.destLat, lng: st.destLng, name: st.destName }
          : { lat: toStop.lat, lng: toStop.lng, name: toStop.name };

        if (st.kind === "subway" || st.kind === "transfer") {
          if (Transit && typeof Transit.inferSubwayMeta === "function") {
            const inf = Transit.inferSubwayMeta(st.transport, stepLineId, stepRegion, a.lat, a.lng);
            stepRegion = inf.region || stepRegion;
            stepLineId = inf.lineId || stepLineId;
          }
          const rmap = stepRegion ? getCachedSubwayRegionMap(cc, stepRegion) : null;
          const lineObj = (rmap && Array.isArray(rmap.lines) && stepLineId)
            ? rmap.lines.find((l) => l.id === stepLineId)
            : null;
          if (st.kind === "subway") {
            stepColor = (lineObj && lineObj.color)
              || (Transit && typeof Transit.resolveOfficialSubwayColor === "function"
                ? Transit.resolveOfficialSubwayColor(stepLineId, st.transport, stepColor)
                : stepColor);
          }
          if (st.kind === "transfer") {
            latLngs = [a, a];
            stopMarkers = [a];
          } else {
            let stationSeq = null;
            if (Array.isArray(st.pts) && st.pts.length >= 3) {
              stationSeq = st.pts;
            } else if (stepLineId && stepRegion) {
              stationSeq = sliceSubwayLineFromCache(cc, stepRegion, stepLineId, st.fromName, st.destName);
            }
            if (!stationSeq) stationSeq = [a, b];
            stopMarkers = stationSeq;
            // 실제 OSM 곡선 선로(tracks.json)에 정차역 시퀀스를 정합해 직선 이동을 방지한다
            if (lineObj && Array.isArray(lineObj.trackPolylines) && lineObj.trackPolylines.length && Transit && typeof Transit.snapSubwayStationsToTrack === "function") {
              latLngs = Transit.snapSubwayStationsToTrack(stationSeq, lineObj.trackPolylines);
            } else {
              latLngs = stationSeq;
            }
          }
        } else if (st.kind === "bus") {
          const isLongIntercity = !st.routeNo && meters(a.lat, a.lng, b.lat, b.lng) >= 4000 && (!Array.isArray(st.pts) || st.pts.length <= 2);
          // 기존 짧은 6점 저장본 또는 routeNo 미보유 시내버스는 실제 시내버스 전체 노선 DB(bus/routes)로 자동 보강
          const hasRichBusRoute = Boolean(st.routeNo && Array.isArray(st.fullRoutePts) && st.fullRoutePts.length >= 12);
          const cachedCorr = (!hasRichBusRoute && !isLongIntercity) ? getCachedBusCorridor(a, b) : null;
          if (isLongIntercity) {
            latLngs = findRoadPathSync(a, b, { minRouteM: 180, maxSnapM: 3500, maxDetour: 3.6 }) || [a, b];
            stopMarkers = [a, b];
            fullRouteLatLngs = latLngs;
          } else if (cachedCorr && cachedCorr.routeNo && cachedCorr.fullRoutePts && cachedCorr.fullRoutePts.length >= 8) {
            latLngs = cachedCorr.ridePts;
            stopMarkers = cachedCorr.rideStops || cachedCorr.ridePts;
            fullRouteLatLngs = cachedCorr.fullRoutePts;
            fullRouteStopMarkers = cachedCorr.fullRouteStops || cachedCorr.fullRoutePts;
            stepStopsCount = cachedCorr.stopsCount || stepStopsCount;
            if (!st.routeNo && /시내버스/.test(stepTransport || "")) {
              stepTransport = stepTransport.replace("시내버스", `버스 ${cachedCorr.routeNo}`);
            }
          } else if (hasRichBusRoute) {
            latLngs = Array.isArray(st.pts) && st.pts.length >= 2 ? st.pts : [a, b];
            stopMarkers = Array.isArray(st.rideStops) && st.rideStops.length >= 2 ? st.rideStops : latLngs;
            fullRouteLatLngs = st.fullRoutePts;
            fullRouteStopMarkers = Array.isArray(st.fullRouteStops) && st.fullRouteStops.length >= 2 ? st.fullRouteStops : st.fullRoutePts;
          } else {
            const rideStopPts = Array.isArray(st.pts) && st.pts.length >= 2
              ? st.pts
              : (cachedCorr && cachedCorr.ridePts ? cachedCorr.ridePts : [a, b]);
            stopMarkers = rideStopPts;
            latLngs = snapWaypointsToRoads(rideStopPts);
            const fullStopPts = Array.isArray(st.fullRoutePts) && st.fullRoutePts.length >= 3
              ? st.fullRoutePts
              : (cachedCorr && cachedCorr.fullRoutePts && cachedCorr.fullRoutePts.length >= 3 ? cachedCorr.fullRoutePts : null);
            if (fullStopPts) {
              fullRouteStopMarkers = fullStopPts;
              fullRouteLatLngs = snapWaypointsToRoads(fullStopPts);
            } else {
              fullRouteLatLngs = latLngs;
            }
          }
        } else if (st.kind === "plane") {
          latLngs = buildArcLatLngs(a, b, 28);
        } else if (st.kind === "ship" || (Transit && typeof Transit.isShipMove === "function" && Transit.isShipMove(move))) {
          // 표준(car-osrm-route-and-byos-cache): 유람선·여객선·페리 등 선박 구간은 차도 라우팅에서 제외하고 곡선 점선 해로로 분리
          latLngs = buildArcLatLngs(a, b, 24);
        } else if (
          (st.kind === "walk" || st.kind === "car" || st.kind === "taxi") &&
          move && move.info && Array.isArray(move.info.roadPts) && move.info.roadPts.length >= 2 &&
          rawSteps.length === 1
        ) {
          // 표준(car-osrm-route-and-byos-cache · transit-sheet-6modes-and-walk-osrm): BYOS 저장 roadPts 최우선
          latLngs = move.info.roadPts.map((pt) => (Array.isArray(pt) ? { lat: pt[0], lng: pt[1] } : pt));
        } else if ((st.kind === "taxi" || st.kind === "car") && meters(a.lat, a.lng, b.lat, b.lng) >= 180) {
          // 도심 택시/자차: 1) 시내 도로 기반 OSRM 곡선(bus/routes)이 출발·도착지 근접(≤500m)이면 실제 시내 도로 곡선 우선 적용
          // 2) 그 외에는 큰길 그래프(geo/roads) A* 경로(최대 스냅 3.5km 허용)로 직선 이동 방지
          const dM = meters(a.lat, a.lng, b.lat, b.lng);
          let roadPts = null;
          if (dM <= 15000 && (byosMeta.country || "kr") === "kr") {
            const urbanStreet = getCachedBusCorridor(a, b);
            if (
              urbanStreet &&
              urbanStreet.isRoadSnapped &&
              Array.isArray(urbanStreet.ridePts) &&
              urbanStreet.ridePts.length >= 6 &&
              (urbanStreet.walkFromKm || 0) <= 0.5 &&
              (urbanStreet.walkToKm || 0) <= 0.5 &&
              (!urbanStreet.rideKm || urbanStreet.rideKm <= (dM / 1000) * 1.9 + 1.0)
            ) {
              roadPts = [a, ...urbanStreet.ridePts, b];
            }
          }
          if (!roadPts && roadGraph.eu.length > 0) {
            roadPts = findRoadPathSync(a, b, { minRouteM: 180, maxSnapM: 3500, maxDetour: 3.6 });
          }
          latLngs = roadPts || [a, b];
        } else {
          latLngs = [a, b];
        }

        const leg = makeLeg(latLngs);
        const fullRouteLeg = st.kind === "bus" && fullRouteLatLngs && fullRouteLatLngs.length >= 2
          ? makeLeg(fullRouteLatLngs)
          : null;
        const wMin = Math.max(1, Number(st.min) || 3);
        const simSec = stepSimSeconds(st);
        const shortMode = shortStepTransport(stepTransport);
        const label = st.kind === "transfer"
          ? `환승 · ${st.destName || "환승역"}`
          : st.kind === "walk"
            ? `도보 ${fmtMin(wMin)}`
            : (st.min ? `${shortMode} · ${fmtMin(wMin)}` : shortMode);
        const computedStops = stepStopsCount || (stopMarkers.length >= 2 ? stopMarkers.length - 1 : 0);
        // 정류장/역별 구간 내 진행률(0~1)을 미리 계산해 이동 중 통과 정거장을 실시간 강조한다
        const stopProgressFracs = (st.kind === "bus" || st.kind === "subway") && stopMarkers.length >= 2
          ? stopMarkers.map((sp, si) => {
              if (si === 0) return 0;
              if (si === stopMarkers.length - 1) return 1;
              if (typeof sp.lat === "number" && typeof sp.lng === "number") {
                const [spx, spy] = project(sp.lng, sp.lat);
                const hit = projectPointToLeg(leg, spx, spy);
                if (hit) return hit.frac;
              }
              return si / Math.max(1, stopMarkers.length - 1);
            })
          : [];
        built.push({
          ...st,
          color: stepColor,
          transport: stepTransport,
          region: stepRegion,
          lineId: stepLineId,
          idx: i,
          leg,
          fullRouteLeg,
          latLngs,
          stopMarkers,
          stopProgressFracs,
          fullRouteStopMarkers,
          stopsCount: computedStops,
          weightMin: wMin,
          simSec,
          label,
          t0: totalWeight,
          t1: totalWeight + wMin,
          s0: totalSimSec,
          s1: totalSimSec + simSec
        });
        totalWeight += wMin;
        totalSimSec += simSec;
      }

      const normTotal = totalWeight || 1;
      const normSim = totalSimSec || 1;
      built.forEach((s) => {
        s.frac0 = s.t0 / normTotal;
        s.frac1 = s.t1 / normTotal;
        s.simFrac0 = s.s0 / normSim;
        s.simFrac1 = s.s1 / normSim;
      });

      return { fromStop, toStop, move, legIdx: fm.legIdx, steps: built, totalMin: totalWeight, totalSimSec: normSim };
    }

    function projectPointToLeg(leg, x, y) {
      if (!leg || !leg.pts || leg.pts.length < 2) return null;
      let bestDist = Infinity;
      let bestAlong = 0;
      let bestPt = leg.pts[0];
      for (let i = 1; i < leg.pts.length; i++) {
        const a = leg.pts[i - 1];
        const b = leg.pts[i];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy;
        const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
        const px = a.x + dx * t;
        const py = a.y + dy * t;
        const d = Math.hypot(x - px, y - py);
        if (d < bestDist) {
          bestDist = d;
          bestAlong = leg.cum[i - 1] + Math.sqrt(len2) * t;
          bestPt = { x: px, y: py, lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
        }
      }
      return { distSvg: bestDist, frac: leg.total > 0 ? Math.max(0, Math.min(1, bestAlong / leg.total)) : 0, pt: bestPt };
    }

    function buildLiveHudOutput(source, step, stepIdx, stepFrac, pt) {
      if (!step) return null;
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      const fmtMin = (m) => (Transit && Transit.formatMinutes ? Transit.formatMinutes(m) : `${m}분`);
      const kind = step.kind || "bus";
      // 표준: 걷기(walk)는 교통망 확장이 없습니다 (지도 확대 + 보행 이동 애니메이션만 수행)
      if (kind === "walk") {
        return {
          source,
          step,
          stepIdx,
          stepFrac,
          pt,
          enhanced: null,
          hideRoads: false,
          activeSubwayLineId: null,
          activeSubwayLineIds: [],
          activeSubwayRegion: null,
          isTransferStop: false,
          liveLabel: ""
        };
      }
      // 표준: 지하철 환승 스탑 — 환승역에서 정차/강조 + 전체 노선도 유지(이전·다음 호선 함께 강조)
      if (kind === "transfer") {
        const region = step.region
          || (step.toLineId && step.toLineId.includes("-") ? step.toLineId.split("-")[0] : "")
          || (step.fromLineId && step.fromLineId.includes("-") ? step.fromLineId.split("-")[0] : "");
        const ids = [step.fromLineId, step.toLineId].filter(Boolean);
        const xTitle = step.fromLineName && step.toLineName
          ? `환승 · ${step.destName || "환승역"} (${step.fromLineName} → ${step.toLineName})`
          : `환승 · ${step.destName || "환승역"}`;
        return {
          source,
          step,
          stepIdx,
          stepFrac,
          pt,
          enhanced: "subway",
          hideRoads: true,
          activeSubwayLineId: step.toLineId || step.fromLineId || null,
          activeSubwayLineIds: ids,
          activeSubwayRegion: region || null,
          isTransferStop: true,
          liveLabel: xTitle
        };
      }
      const findPassingStopInfo = (stObj, frac) => {
        const markers = Array.isArray(stObj.stopMarkers) ? stObj.stopMarkers : [];
        const fracs = Array.isArray(stObj.stopProgressFracs) ? stObj.stopProgressFracs : [];
        if (markers.length < 2 || fracs.length !== markers.length) {
          return { passingIdx: -1, stopName: "" };
        }
        let bestIdx = 0;
        let bestDiff = Infinity;
        for (let i = 0; i < fracs.length; i++) {
          const d = Math.abs(fracs[i] - frac);
          if (d < bestDiff) {
            bestDiff = d;
            bestIdx = i;
          }
        }
        const passingIdx = bestDiff <= 0.14 ? bestIdx : -1;
        const nameIdx = passingIdx >= 0 ? passingIdx : Math.min(markers.length - 1, Math.max(0, fracs.findIndex((f) => f >= frac - 0.01)));
        const rawName = markers[nameIdx] && markers[nameIdx].name ? String(markers[nameIdx].name).replace(/\(\d+\)$/, "").trim() : "";
        return { passingIdx, stopName: rawName };
      };

      const remMin = Math.max(1, Math.ceil((step.weightMin || step.min || 1) * Math.max(0.01, 1 - stepFrac)));
      const shortMode = shortStepTransport(step.transport);
      if (kind === "bus") {
        const totalStops = step.stopsCount || 0;
        const remStops = totalStops ? Math.max(1, Math.ceil(totalStops * Math.max(0.01, 1 - stepFrac))) : 0;
        const passInfo = findPassingStopInfo(step, stepFrac);
        const stopTag = passInfo.stopName ? ` · ${passInfo.stopName}` : "";
        const liveLabel = remStops
          ? `${shortMode}${stopTag} · ${remStops}정거장 · ${fmtMin(remMin)}`
          : `${shortMode}${stopTag} · ${fmtMin(remMin)}`;
        return {
          source,
          step,
          stepIdx,
          stepFrac,
          pt,
          enhanced: "bus",
          hideRoads: false,
          activeSubwayLineId: null,
          activeSubwayLineIds: [],
          activeSubwayRegion: null,
          isTransferStop: false,
          passingStopIdx: passInfo.passingIdx,
          currentStopName: passInfo.stopName,
          liveLabel
        };
      }
      if (kind === "subway") {
        const totalStops = step.stopsCount || Math.max(1, (step.stopMarkers ? step.stopMarkers.length - 1 : 1));
        const remStops = Math.max(1, Math.ceil(totalStops * Math.max(0.01, 1 - stepFrac)));
        const passInfo = findPassingStopInfo(step, stepFrac);
        const stopTag = passInfo.stopName ? ` · ${passInfo.stopName}` : "";
        const region = step.region || (step.lineId && step.lineId.includes("-") ? step.lineId.split("-")[0] : "");
        const liveLabel = `${shortMode}${stopTag} · ${remStops}정거장 · ${fmtMin(remMin)}`;
        return {
          source,
          step,
          stepIdx,
          stepFrac,
          pt,
          enhanced: "subway",
          hideRoads: true,
          activeSubwayLineId: step.lineId || null,
          activeSubwayLineIds: step.lineId ? [step.lineId] : [],
          activeSubwayRegion: region || null,
          isTransferStop: false,
          passingStopIdx: passInfo.passingIdx,
          currentStopName: passInfo.stopName,
          liveLabel
        };
      }
      return {
        source,
        step,
        stepIdx,
        stepFrac,
        pt,
        enhanced: "other",
        hideRoads: false,
        activeSubwayLineId: null,
        activeSubwayLineIds: [],
        activeSubwayRegion: null,
        isTransferStop: false,
        liveLabel: `${shortMode} · ${fmtMin(remMin)}`
      };
    }

    function resolveLiveTransit(focusedData) {
      const isPlayback = state.playing || state.progress > 0;
      if (isPlayback) {
        if (focusedData && focusedData.steps.length) {
          const p = Math.max(0, Math.min(1, state.progress || 0));
          let idx = focusedData.steps.findIndex((s) => p <= s.simFrac1 + 1e-6);
          if (idx < 0) idx = focusedData.steps.length - 1;
          const st = focusedData.steps[idx];
          const span = Math.max(1e-6, st.simFrac1 - st.simFrac0);
          const stepFrac = Math.max(0, Math.min(1, (p - st.simFrac0) / span));
          const pt = pointOnLeg(st.leg, stepFrac);
          return buildLiveHudOutput("sim", st, idx, stepFrac, pt);
        }
        // 전체 일정 재생 중에도 세부 교통편이 저장된 구간은 교통편별 출력 강화 적용
        if (routeLegs.length) {
          const clamped = Math.max(0, Math.min(routeLegs.length, state.progress || 0));
          const legIdx = Math.max(0, Math.min(routeLegs.length - 1, Math.floor(clamped)));
          const legFrac = clamped >= routeLegs.length ? 1 : Math.max(0, Math.min(1, clamped - legIdx));
          const a = ROUTE_STOPS[legIdx];
          const b = ROUTE_STOPS[legIdx + 1];
          if (a && b && b.move && b.move.info) {
            const legData = buildFocusedMoveData({ legIdx, fromId: a.id, toId: b.id, draftMove: null });
            if (legData && legData.steps.length) {
              let idx = legData.steps.findIndex((s) => legFrac <= s.simFrac1 + 1e-6);
              if (idx < 0) idx = legData.steps.length - 1;
              const st = legData.steps[idx];
              const span = Math.max(1e-6, st.simFrac1 - st.simFrac0);
              const stepFrac = Math.max(0, Math.min(1, (legFrac - st.simFrac0) / span));
              const pt = pointOnLeg(st.leg, stepFrac);
              return buildLiveHudOutput("sim", st, idx, stepFrac, pt);
            }
          }
        }
        return null;
      }

      // 실시간 GPS ('내 위치') 활성 시: 현재 좌표를 가장 가까운 세부 구간에 투영
      // (지하철은 탑승 시점~하차 시점 구간 안에 있을 때만 전체 노선도 표시)
      if (state.myLoc && typeof state.myLoc.lat === "number" && typeof state.myLoc.lng === "number") {
        const [gx, gy] = project(state.myLoc.lng, state.myLoc.lat);
        const candidates = [];
        if (focusedData && focusedData.steps.length) {
          candidates.push(focusedData);
        } else {
          for (let i = 0; i < ROUTE_STOPS.length - 1; i++) {
            const b = ROUTE_STOPS[i + 1];
            if (b && b.move && b.move.info) {
              const d = buildFocusedMoveData({ legIdx: i, fromId: ROUTE_STOPS[i].id, toId: b.id, draftMove: null });
              if (d && d.steps.length) candidates.push(d);
            }
          }
        }
        let best = null;
        for (const bundle of candidates) {
          bundle.steps.forEach((st, idx) => {
            const projHit = projectPointToLeg(st.leg, gx, gy);
            if (!projHit) return;
            const distM = meters(state.myLoc.lat, state.myLoc.lng, projHit.pt.lat, projHit.pt.lng);
            const maxSnapM = st.kind === "walk" ? 280 : st.kind === "bus" ? 800 : 2200;
            if (distM <= maxSnapM && (!best || distM < best.distM)) {
              best = { distM, st, idx, frac: projHit.frac, pt: { x: gx, y: gy, lat: state.myLoc.lat, lng: state.myLoc.lng } };
            }
          });
        }
        if (best) {
          return buildLiveHudOutput("gps", best.st, best.idx, best.frac, best.pt);
        }
      }
      return null;
    }

    function computeCameraForLatLngs(pts, opts = {}) {
      if (!Array.isArray(pts) || !pts.length) return null;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (!p || typeof p.lat !== "number" || typeof p.lng !== "number") continue;
        const [px, py] = project(p.lng, p.lat);
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
      }
      if (!Number.isFinite(minX)) return null;
      const minSpan = opts.minSpan || 18;
      const spanX = Math.max(minSpan, maxX - minX);
      const spanY = Math.max(minSpan * 0.85, maxY - minY);
      const marginX = opts.marginX || 0.66;
      const marginY = opts.marginY || 0.56; // 하단 시뮬레이션 바 + 상단 여백 확보
      const maxZ = opts.maxZoom || MAX_ZOOM;
      const targetZoom = Math.min(maxZ, Math.max(MIN_ZOOM, Math.min((SVG_W * marginX) / spanX, (SVG_H * marginY) / spanY)));
      const yShift = (opts.yBiasPx || 22) / Math.max(0.5, targetZoom);
      return {
        zoom: targetZoom,
        panX: SVG_W / 2 - (minX + maxX) / 2,
        panY: SVG_H / 2 - (minY + maxY) / 2 - yShift
      };
    }

    function computeStepCamera(st, focusedData) {
      if (!st) return null;
      // 표준: 버스 · 지하철 모두 전체 노선이 아니라 실제 탑승~하차 구간(st.latLngs)을 기준으로 확대·축소한다
      const pts = [];
      if (Array.isArray(st.latLngs)) {
        for (const p of st.latLngs) pts.push({ lat: p.lat, lng: p.lng });
      }
      if (!pts.length && focusedData) {
        pts.push(focusedData.fromStop, focusedData.toStop);
      }
      if (st.kind === "walk") {
        // 걷기 구간: 거리 축척에 맞춰 충분히 확대(약 150~400m 시야)해 보행 애니메이션이 또렷하게 보이게 한다
        return computeCameraForLatLngs(pts, {
          minSpan: 0.9,
          marginX: 0.46,
          marginY: 0.40,
          maxZoom: 165,
          yBiasPx: 26
        });
      }
      if (st.kind === "bus") {
        // 버스 탑승 구간: 탑승~하차 구간 기준으로 확대해 정거장 통과 과정을 선명하게 본다
        return computeCameraForLatLngs(pts, {
          minSpan: 2.2,
          marginX: 0.54,
          marginY: 0.46,
          maxZoom: 90,
          yBiasPx: 26
        });
      }
      if (st.kind === "transfer") {
        return computeCameraForLatLngs(pts, {
          minSpan: 12,
          marginX: 0.56,
          marginY: 0.48,
          maxZoom: 28,
          yBiasPx: 26
        });
      }
      if (st.kind === "subway") {
        // 지하철 탑승 구간: 탑승역~하차역 노선 구간 기준으로 확대·축소(장거리 2호선 · 단거리 1호선 모두 최적화)
        return computeCameraForLatLngs(pts, {
          minSpan: 5.5,
          marginX: 0.60,
          marginY: 0.54,
          maxZoom: 26,
          yBiasPx: 26
        });
      }
      return computeCameraForLatLngs(pts, {
        minSpan: 20,
        marginX: 0.62,
        marginY: 0.52,
        maxZoom: 16,
        yBiasPx: 26
      });
    }

    function flyLeafletToStep(st, focusedData, duration = 0.45) {
      if (!leafletMap || !window.L || !st) return;
      const L = window.L;
      if (st.kind === "transfer" && typeof st.destLat === "number" && typeof st.destLng === "number") {
        leafletMap.flyTo([st.destLat, st.destLng], 15, { duration });
        return;
      }
      // 표준: 버스 · 지하철 모두 실제 탑승~하차 구간(st.latLngs) 기준으로 확대·축소
      const pts = st.latLngs && st.latLngs.length >= 2
        ? st.latLngs
        : (focusedData ? [focusedData.fromStop, focusedData.toStop] : []);
      if (pts.length >= 2) {
        const maxZ = st.kind === "walk" ? 18 : st.kind === "bus" ? 17 : st.kind === "subway" ? 15 : 14;
        const padTL = st.kind === "walk" ? [80, 88] : st.kind === "bus" ? [64, 80] : [56, 76];
        const padBR = st.kind === "walk" ? [80, 108] : st.kind === "bus" ? [64, 108] : [56, 108];
        leafletMap.flyToBounds(L.latLngBounds(pts.map((p) => [p.lat, p.lng])), {
          paddingTopLeft: padTL,
          paddingBottomRight: padBR,
          maxZoom: maxZ,
          duration
        });
      }
    }

    function renderLegend(focusedData, liveTransit) {
      if (!legendEl) return;
      if (focusedData && focusedData.steps && focusedData.steps.length) {
        const activeIdx = liveTransit ? liveTransit.stepIdx : state.focusedStepIdx;
        const stepKey = focusedData.steps.map((st) => `${st.idx}:${st.kind}:${st.color}:${st.label || st.transport}`).join("|");
        if (legendEl.dataset.legendMode !== "steps" || legendEl.dataset.legendKey !== stepKey) {
          legendEl.dataset.legendMode = "steps";
          legendEl.dataset.legendKey = stepKey;
          legendEl.innerHTML = focusedData.steps.map((st, idx) => {
            const dashStyle = st.kind === "walk"
              ? `background: repeating-linear-gradient(90deg, ${st.color} 0 3px, transparent 3px 6px)`
              : st.kind === "transfer"
                ? `background: radial-gradient(circle, var(--bg) 2px, ${st.color} 3px)`
                : `background:${st.color}`;
            return `
              <button type="button" class="cg-map-legend-row map-legend-step-btn" data-legend-step="${idx}" aria-pressed="${idx === activeIdx}">
                <i class="cg-map-swatch" style="${dashStyle}"></i>
                <span>${escHtml(st.label || st.transport)}</span>
              </button>
            `;
          }).join("");
        } else {
          legendEl.querySelectorAll("[data-legend-step]").forEach((btn) => {
            btn.setAttribute("aria-pressed", String(Number(btn.dataset.legendStep) === activeIdx));
          });
        }
        return;
      }
      if (legendEl.dataset.legendMode !== "days") {
        legendEl.dataset.legendMode = "days";
        legendEl.dataset.legendKey = "";
        legendEl.innerHTML = ROUTE_DAYS.map((d) => `
          <button type="button" class="cg-map-legend-row map-legend-day-btn" data-legend-day="${d.day}" aria-pressed="${state.selectedDay === d.day}">
            <i class="cg-map-swatch" style="background:${daySwatchBackground(d)}"></i>
            <span>${escHtml(d.title)}</span>
          </button>
        `).join("");
      } else {
        legendEl.querySelectorAll("[data-legend-day]").forEach((btn) => {
          btn.setAttribute("aria-pressed", String(Number(btn.dataset.legendDay) === state.selectedDay));
        });
      }
    }

    function syncSimBar(focusedData, liveTransit) {
      if (!simBarEl) return;
      if (!focusedData || !focusedData.steps || !focusedData.steps.length) {
        simBarEl.hidden = true;
        return;
      }
      simBarEl.hidden = false;
      const activeIdx = liveTransit ? liveTransit.stepIdx : -1;
      if (simPlayBtn) {
        const desiredIcon = state.playing ? "pause" : "play";
        // 중요: 매 프레임 innerHTML을 덮어쓰면 클릭 중 SVG 대상이 파괴되어 일시정지 click 이벤트가 누락된다
        if (simPlayBtn.dataset.iconState !== desiredIcon) {
          simPlayBtn.dataset.iconState = desiredIcon;
          simPlayBtn.innerHTML = icon(desiredIcon, "ico-sm");
          simPlayBtn.title = state.playing ? "일시정지" : "구간 시뮬레이션 재생";
          simPlayBtn.setAttribute("aria-label", simPlayBtn.title);
          simPlayBtn.setAttribute("aria-pressed", String(state.playing));
        }
      }
      if (simStatusEl) {
        let nextStatus = "";
        if (liveTransit && liveTransit.liveLabel) {
          nextStatus = liveTransit.liveLabel;
        } else if (liveTransit && liveTransit.step) {
          const pct = Math.round((liveTransit.stepFrac || 0) * 100);
          nextStatus = `${liveTransit.step.label || liveTransit.step.transport} · ${liveTransit.step.destName || ""} (${pct}%)`.trim();
        } else {
          const Transit = window.SiteModules && window.SiteModules.MapTransit;
          const tot = Transit && Transit.formatMinutes ? Transit.formatMinutes(focusedData.totalMin) : `${focusedData.totalMin}분`;
          nextStatus = `${focusedData.fromStop.name} → ${focusedData.toStop.name} · ${tot}`;
        }
        if (simStatusEl.textContent !== nextStatus) simStatusEl.textContent = nextStatus;
      }
      if (simRangeEl && !isScrubbingSim) {
        const val = String(Math.round(Math.max(0, Math.min(1, state.progress || 0)) * 1000));
        if (simRangeEl.value !== val) simRangeEl.value = val;
      }
      if (simTrackEl) {
        const segKey = focusedData.steps.map((s) => `${s.idx}:${s.kind}:${s.color}:${s.simSec.toFixed(1)}`).join("|");
        if (simTrackEl.dataset.segKey !== segKey) {
          simTrackEl.dataset.segKey = segKey;
          simTrackEl.innerHTML = focusedData.steps.map((st, idx) => `
            <button type="button" class="cg-map-sim-seg${st.kind === "transfer" ? " is-transfer" : ""}" data-sim-step="${idx}" style="flex:${st.simSec.toFixed(3)};background:${st.color}" title="${escHtml(st.label || st.transport)}" aria-label="${escHtml(st.label || st.transport)} 구간으로 이동"></button>
          `).join("");
        }
        simTrackEl.querySelectorAll("[data-sim-step]").forEach((el) => {
          el.classList.toggle("is-active", Number(el.dataset.simStep) === activeIdx);
        });
      }
    }

    function jumpToFocusedStep(stepIdx) {
      if (!state.focusedMove) return;
      const focusedData = buildFocusedMoveData(state.focusedMove);
      if (!focusedData || !focusedData.steps.length) return;
      const idx = Math.max(0, Math.min(focusedData.steps.length - 1, stepIdx));
      const st = focusedData.steps[idx];
      state.focusedStepIdx = idx;
      // 정확히 해당 구간 · 승차 · 환승 시작 경계(simFrac0 + 최소 오차)에 맞춰 이전/이후 화살표가 환승 시기와 1:1 일치
      const EPS = 0.0005;
      state.progress = idx === 0 ? EPS : Math.min(0.999, st.simFrac0 + EPS);
      lastSimStepIdx = idx;
      simCameraTarget = null;
      const cam = computeStepCamera(st, focusedData);
      if (state.layer === "satellite" && leafletMap && window.L) {
        lastLeafletRouteKey = "";
        drawLeafletRoute();
        flyLeafletToStep(st, focusedData, 0.45);
      } else {
        if (cam) {
          state.zoom = cam.zoom;
          state.panX = cam.panX;
          state.panY = cam.panY;
        }
        renderSvg();
      }
    }

    function stepFocusedPrev() {
      const fd = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
      if (!fd || !fd.steps.length) return;
      const lt = resolveLiveTransit(fd);
      if (!lt) {
        jumpToFocusedStep(0);
        return;
      }
      // 현재 구간/환승 시작에서 20% 이상 진행 중이면 먼저 현재 구간 시작(환승 경계)으로 스냅, 아니면 이전 구간/환승으로
      if (lt.stepFrac > 0.20) jumpToFocusedStep(lt.stepIdx);
      else jumpToFocusedStep(Math.max(0, lt.stepIdx - 1));
    }

    function stepFocusedNext() {
      const fd = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
      if (!fd || !fd.steps.length) return;
      const lt = resolveLiveTransit(fd);
      if (!lt) {
        jumpToFocusedStep(0);
        return;
      }
      jumpToFocusedStep(Math.min(fd.steps.length - 1, lt.stepIdx + 1));
    }

    function syncFocusPill() {
      if (!focusPillEl || !focusLabelEl) return;
      if (!state.focusedMove) {
        focusPillEl.hidden = true;
        if (simBarEl) simBarEl.hidden = true;
        return;
      }
      const fromSt = ROUTE_STOPS.find((s) => s.id === state.focusedMove.fromId) || ROUTE_STOPS[state.focusedMove.legIdx];
      const toSt = ROUTE_STOPS.find((s) => s.id === state.focusedMove.toId) || ROUTE_STOPS[state.focusedMove.legIdx + 1];
      if (!fromSt || !toSt) {
        focusPillEl.hidden = true;
        return;
      }
      focusLabelEl.textContent = `${fromSt.name} → ${toSt.name}`;
      if (focusDetailBtn) {
        const hasSaved = Boolean(toSt.move && toSt.move.by);
        focusDetailBtn.hidden = !hasSaved;
      }
      focusPillEl.hidden = false;
    }

    function setFocusedMove(nextFm, fit = true) {
      const prevKey = state.focusedMove ? `${state.focusedMove.fromId}>${state.focusedMove.toId}` : "";
      const nextKey = nextFm ? `${nextFm.fromId}>${nextFm.toId}` : "";
      if (prevKey !== nextKey) {
        state.progress = 0;
        state.focusedStepIdx = -1;
        lastSimStepIdx = -1;
        simCameraTarget = null;
        if (state.playing) setPlaying(false);
      }
      state.focusedMove = nextFm || null;
      lastLeafletRouteKey = "";
      syncFocusPill();
      renderTitlebar();
      renderNotes();
      if (!state.focusedMove) {
        renderLegend(null, null);
        if (fit) {
          state.zoom = 1;
          state.panX = 0;
          state.panY = 0;
        }
        if (state.layer === "satellite" && leafletMap) {
          syncLeafletMarkers(fit);
        } else {
          renderSvg();
        }
        return;
      }
      const fromStop = ROUTE_STOPS.find((s) => s.id === state.focusedMove.fromId) || ROUTE_STOPS[state.focusedMove.legIdx];
      const toStop = ROUTE_STOPS.find((s) => s.id === state.focusedMove.toId) || ROUTE_STOPS[state.focusedMove.legIdx + 1];
      if (fit && fromStop && toStop) {
        focusMoveOnMap(fromStop, toStop, state.focusedMove.draftMove || null, false);
      } else {
        if (state.layer === "satellite" && leafletMap) syncLeafletMarkers(false);
        else renderSvg();
      }
    }

    function exitFocusedMove() {
      if (!state.focusedMove) return;
      setFocusedMove(null, true);
    }

    /** 지도 서랍 「지도정렬」 버튼 · 이동 집중 보기: 해당 이동(출발지·세부 구간·도착지)만 시작과 끝으로 인식하고 화면 중심으로 이동 · 확대 */
    function focusMoveOnMap(fromStop, toStop, customMove = null, scrollIntoView = true) {
      if (!fromStop || !toStop) return;
      const fromIdx = ROUTE_STOPS.findIndex((s) => s.id === fromStop.id);
      const fm = {
        legIdx: Math.max(0, fromIdx),
        fromId: fromStop.id,
        toId: toStop.id,
        draftMove: customMove || null
      };
      if (!state.focusedMove || state.focusedMove.fromId !== fm.fromId || state.focusedMove.toId !== fm.toId) {
        state.progress = 0;
        if (state.playing) setPlaying(false);
      }
      state.focusedMove = fm;
      syncFocusPill();

      const focusedData = buildFocusedMoveData(fm);
      const pts = [{ lat: fromStop.lat, lng: fromStop.lng }, { lat: toStop.lat, lng: toStop.lng }];
      if (focusedData && focusedData.steps.length) {
        for (const st of focusedData.steps) {
          if (Array.isArray(st.latLngs)) {
            const stride = Math.max(1, Math.floor(st.latLngs.length / 8));
            for (let i = 0; i < st.latLngs.length; i += stride) {
              pts.push({ lat: st.latLngs[i].lat, lng: st.latLngs[i].lng });
            }
          }
          if (typeof st.destLat === "number" && typeof st.destLng === "number") {
            pts.push({ lat: st.destLat, lng: st.destLng });
          }
        }
      } else {
        const leg = fromIdx >= 0 ? routeLegs[fromIdx] : null;
        if (leg && leg.pts && leg.pts.length > 2) {
          const step = Math.max(1, Math.floor(leg.pts.length / 10));
          for (let i = 0; i < leg.pts.length; i += step) pts.push({ lat: leg.pts[i].lat, lng: leg.pts[i].lng });
        }
      }

      state.selectedId = toStop.id;
      renderNotes();
      if (state.layer === "satellite" && leafletMap && window.L) {
        syncLeafletMarkers(false);
        const bounds = window.L.latLngBounds(pts.map((p) => [p.lat, p.lng]));
        leafletMap.flyToBounds(bounds, { padding: [56, 56], maxZoom: 15, duration: 0.6 });
      } else {
        const cam = computeCameraForLatLngs(pts, { marginX: 0.64, marginY: 0.54, yBiasPx: 26 });
        if (cam) {
          state.zoom = cam.zoom;
          state.panX = cam.panX;
          state.panY = cam.panY;
          renderSvg();
        }
      }
      if (scrollIntoView && card && typeof card.scrollIntoView === "function") {
        card.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    }

    function renderSvg() {
      const fr = currentFrame();
      // 표준(rules/map.md): 확대 · 축소 · 창 크기와 무관하게 레이블과 점이 항상 일정한 화면 px 크기를 유지하도록
      // 실제 화면 축척(fr.scale = CSS px / SVG unit)의 역수를 사용한다.
      const inv = 1 / (fr.scale || 1);
      const fScale = state.mapFontScale || 1;

      // 1. 양측 국경 ±10km 이음새 마스크(.cg-map-seam) + 미수신 이웃 나라(세계지도 자세한 판 .cg-map-foreign) + 동적 로드된 이웃 나라 행정구역(.cg-map-foreign-area/.cg-map-foreign-edge)
      let seamMarkup = "";
      if (geoData.seams && geoData.seams.length) {
        const defs = [];
        const paths = [];
        for (const sm of geoData.seams) {
          defs.push(`<mask id="${sm.id}"><path d="${sm.maskD}" fill="none" stroke="#fff" stroke-width="${sm.band.toFixed(2)}" stroke-linejoin="round"/></mask>`);
          paths.push(`<path class="cg-map-seam" d="${sm.fillD}" mask="url(#${sm.id})"/>`);
        }
        seamMarkup = `<defs>${defs.join("")}</defs>${paths.join("")}`;
      }

      let foreignMarkup = "";
      if (geoData.foreignTopo) {
        const fDraw = drawEdges(geoData.foreignTopo, fr);
        foreignMarkup = fDraw.fills.map((d, i) => {
          if (!d) return "";
          const prop = geoData.foreign[i].properties || {};
          if (prop.code && geoData.neighborTopos.has(prop.code)) return "";
          return `<path class="cg-map-foreign" d="${d}" data-region="${prop.name || ""}" data-country="${prop.code || ""}"/>`;
        }).join("");
      }

      let neighborFillsMarkup = "";
      let neighborEdgesMarkup = "";
      if (geoData.neighborTopos.size) {
        const nFills = [];
        const nEdges = [];
        for (const [cc, entry] of geoData.neighborTopos.entries()) {
          if (cc === geoData.primaryCC || !entry.topo) continue;
          const nDraw = drawEdges(entry.topo, fr);
          for (let i = 0; i < nDraw.fills.length; i++) {
            const d = nDraw.fills[i];
            if (!d) continue;
            const prop = entry.features[i].properties || {};
            nFills.push(`<path class="cg-map-foreign-area" d="${d}" data-country="${cc}" data-region="${prop.name || ""}"/>`);
          }
          if (nDraw.edges) nEdges.push(`<path class="cg-map-foreign-edge" data-country="${cc}" d="${nDraw.edges}"/>`);
        }
        neighborFillsMarkup = nFills.join("");
        neighborEdgesMarkup = nEdges.join("");
      }

      // 2. 주 나라 시도 면 · 공유 경계선 + 시군구 경계선(plans와 동일: 면 따로, 경계선 한 겹, 이웃 나라 위에 그려 국경/해안선 우선)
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

      // 3. 집중 이동 · 실시간/시뮬레이션 상태 해석 (지하철 탑승~하차 구간에서만 도로 자동 숨김 + 노선도 표시)
      const focusedData = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
      const liveTransit = resolveLiveTransit(focusedData);
      const isPlayback = state.playing || state.progress > 0;
      const hideRoadsForSubway = !!(liveTransit && liveTransit.hideRoads);
      svg.dataset.focusMove = focusedData ? "1" : "0";
      svg.dataset.roadsHidden = hideRoadsForSubway ? "1" : "0";
      svg.dataset.liveMode = liveTransit
        ? (liveTransit.isTransferStop ? "transfer" : (liveTransit.enhanced || "walk"))
        : "";

      renderLegend(focusedData, liveTransit);
      syncSimBar(focusedData, liveTransit);

      let subEdgesMarkup = "";
      if (geoData.subTopo && !hideRoadsForSubway) {
        const subDraw = drawEdges(geoData.subTopo, fr);
        if (subDraw.edges) {
          subEdgesMarkup = `<path class="cg-map-edge cg-map-edge-sub" d="${subDraw.edges}"/>`;
        }
      }

      // 3b. 주변국 행정구역 동적 로딩 (축척 ≥ 36 px/deg · 경도 폭 ≤ 24° · 위도 폭 ≤ 20° 시 화면에 드러난 이웃 나라 adm1 자동 수신)
      const pxPerDeg = (fr.scale || 1) * proj.baseScale;
      const [visWLng, visNLat] = unproject(fr.x0, fr.y0);
      const [visELng, visSLat] = unproject(fr.x1, fr.y1);
      scheduleVisibleNeighbors(visWLng, visSLat, visELng, visNLat, pxPerDeg);

      // 3c. 도로 배경 (일정 축척 미만 또는 지하철 실시간/시뮬레이션 시 숨김 · 가시 영역 이동 시 동적 1°×1° 칸 로딩)
      const showRoadsAtZoom = state.roadLevel > 0 && pxPerDeg >= ROAD_MIN_PX_PER_DEG && !hideRoadsForSubway;
      let roadsMarkup = "";
      if (showRoadsAtZoom) {
        const wLng = visWLng, nLat = visNLat, eLng = visELng, sLat = visSLat;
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

      // 3c. 지하철 탑승~하차 구간 시 권역 전체 노선도 표시 (실제 OSM 곡선 tracks.json + 이용 노선 강조 · 타 노선 음영)
      let subwayOverlayMarkup = "";
      const subwayBadgeCandidates = [];
      if (liveTransit && liveTransit.enhanced === "subway") {
        const cc = byosMeta.country || "kr";
        const rmap = getCachedSubwayRegionMap(cc, liveTransit.activeSubwayRegion || "");
        if (rmap && Array.isArray(rmap.lines)) {
          const activeIds = new Set(
            Array.isArray(liveTransit.activeSubwayLineIds) && liveTransit.activeSubwayLineIds.length
              ? liveTransit.activeSubwayLineIds
              : (liveTransit.activeSubwayLineId ? [liveTransit.activeSubwayLineId] : [])
          );
          const dimCases = [];
          const dimPaths = [];
          const dimStops = [];
          const activeCases = [];
          const activeLinePaths = [];
          const dimStopR = (2.1 * inv).toFixed(2);
          for (const ln of rmap.lines) {
            const isUsed = activeIds.has(ln.id);
            const sourcePolys = Array.isArray(ln.trackPolylines) && ln.trackPolylines.length ? ln.trackPolylines : (ln.polylines || []);
            let longestMid = null;
            let longestCount = 0;
            const ds = sourcePolys.map((poly) => {
              let seg = "";
              for (let i = 0; i < poly.length; i++) {
                const [px, py] = project(poly[i].lng, poly[i].lat);
                seg += `${i ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`;
              }
              if (poly.length > longestCount) {
                longestCount = poly.length;
                const mp = poly[Math.floor(poly.length / 2)];
                const [mx, my] = project(mp.lng, mp.lat);
                longestMid = { x: mx, y: my };
              }
              return seg;
            }).filter(Boolean).join("");
            if (!ds) continue;
            if (isUsed) {
              activeCases.push(`<path class="cg-map-subway-line-case" d="${ds}"/>`);
              activeLinePaths.push(`<path class="cg-map-subway-line" data-subway-line="${escHtml(ln.id)}" d="${ds}" style="stroke:${ln.color}"/>`);
            } else {
              // 표준: 타 노선도 대외 공식 노선색(ln.color)을 그대로 유지하되 음영(투명도)으로 구분한다
              dimCases.push(`<path class="cg-map-subway-dim-case" d="${ds}"/>`);
              dimPaths.push(`<path class="cg-map-subway-dim" data-subway-line="${escHtml(ln.id)}" data-line-color="${escHtml(ln.color)}" d="${ds}" style="stroke:${ln.color}"/>`);
              const stList = Array.isArray(ln.stations) ? ln.stations : [];
              const stride = Math.max(1, Math.floor(stList.length / 18));
              for (let si = 0; si < stList.length; si += stride) {
                const stp = stList[si];
                if (typeof stp.lat !== "number" || typeof stp.lng !== "number") continue;
                const [sx, sy] = project(stp.lng, stp.lat);
                dimStops.push(`<circle class="cg-map-subway-dim-stop" cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${dimStopR}" style="stroke:${ln.color}"/>`);
              }
              if (longestMid && ln.badgeLabel) {
                subwayBadgeCandidates.push({ id: ln.id, label: ln.badgeLabel, color: ln.color, x: longestMid.x, y: longestMid.y });
              }
            }
          }
          subwayOverlayMarkup = dimCases.join("") + dimPaths.join("") + dimStops.join("") + activeCases.join("") + activeLinePaths.join("");
        }
      }

      // 4. 이동 경로 (.cg-map-seg-case 표면색 테두리 + .cg-map-seg 구간별 고유 색 · 환승 분할 · 이동 수단 배지)
      const activeDayObj = state.selectedDay ? ROUTE_DAYS.find((d) => d.day === state.selectedDay) : null;

      let routeCases = "";
      let routeLines = "";
      let extraOverlayLines = "";
      let moverMarkup = "";
      let liveHudMarkup = "";
      const allRenderParts = [];
      const routeSegsPx = [];
      const pxScale = fr.scale || 1;
      const toPx = (x, y) => [x * pxScale, y * pxScale];
      const toSvg = (px, py) => [px / pxScale, py / pxScale];

      const pushSegsPx = (leg) => {
        if (!leg || !leg.pts) return;
        const pts = leg.pts;
        const stride = Math.max(1, Math.floor(pts.length / 40));
        for (let i = 0; i < pts.length - 1; i += stride) {
          const j = Math.min(pts.length - 1, i + stride);
          const a = toPx(pts[i].x, pts[i].y);
          const b = toPx(pts[j].x, pts[j].y);
          routeSegsPx.push([a[0], a[1], b[0], b[1]]);
        }
      };

      const renderBusFullAndActive = (st, emphasize, curLive) => {
        if (st.fullRouteLeg) {
          const fullD = legPathD(st.fullRouteLeg);
          if (fullD) {
            extraOverlayLines += `<path class="cg-map-bus-full-case" d="${fullD}"/>`;
            extraOverlayLines += `<path class="cg-map-bus-full${emphasize ? " is-live" : ""}" data-step-kind="bus-full" d="${fullD}" style="stroke:${st.color}"/>`;
          }
        }
        // 전체 노선 배경 정류장 점 (미탑승 구간은 흐리고 작게)
        const outsideStops = Array.isArray(st.fullRouteStopMarkers) ? st.fullRouteStopMarkers : [];
        if (outsideStops.length >= 2) {
          const outR = (2.3 * inv).toFixed(2);
          extraOverlayLines += outsideStops.map((p) => {
            if (typeof p.lat !== "number" || typeof p.lng !== "number") return "";
            const [bx, by] = project(p.lng, p.lat);
            return `<circle class="cg-map-bus-stop is-outside" cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${outR}" stroke="${st.color}"/>`;
          }).join("");
        }
        // 탑승~하차 구간 정류장 점 (지나온 정류장 · 현재 통과 정류장 · 남은 정류장 구분 표시)
        const riddenStops = Array.isArray(st.stopMarkers) && st.stopMarkers.length >= 2
          ? st.stopMarkers
          : outsideStops;
        const fracs = Array.isArray(st.stopProgressFracs) ? st.stopProgressFracs : [];
        const curFrac = curLive && curLive.step === st ? curLive.stepFrac : -1;
        const passingIdx = curLive && curLive.step === st && typeof curLive.passingStopIdx === "number" ? curLive.passingStopIdx : -1;
        if (riddenStops.length >= 2) {
          const rNorm = (4.2 * inv).toFixed(2);
          const rPass = (5.8 * inv).toFixed(2);
          const rHalo = (9.2 * inv).toFixed(2);
          extraOverlayLines += riddenStops.map((p, si) => {
            if (typeof p.lat !== "number" || typeof p.lng !== "number") return "";
            const [bx, by] = project(p.lng, p.lat);
            const f = fracs[si] != null ? fracs[si] : (si / Math.max(1, riddenStops.length - 1));
            const isPassing = curFrac >= 0 && (si === passingIdx || Math.abs(f - curFrac) <= 0.075);
            const isPassed = curFrac >= 0 && !isPassing && f < curFrac;
            const stateCls = isPassing ? " is-passing" : isPassed ? " is-passed" : " is-upcoming";
            const fillStyle = isPassed ? `fill:${st.color};stroke:var(--bg)` : `stroke:${st.color}`;
            const halo = isPassing
              ? `<circle class="cg-map-bus-stop-halo" cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${rHalo}" style="stroke:${st.color}"/>`
              : "";
            return `${halo}<circle class="cg-map-bus-stop is-ridden${stateCls}" data-stop-idx="${si}" data-stop-state="${isPassing ? "passing" : isPassed ? "passed" : "upcoming"}" cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="${isPassing ? rPass : rNorm}" style="${fillStyle}"/>`;
          }).join("");
        }
      };

      const renderSubwayStationsDots = (st, curLive) => {
        const pts = (Array.isArray(st.stopMarkers) && st.stopMarkers.length >= 2)
          ? st.stopMarkers.map((p) => { const [x, y] = project(p.lng, p.lat); return { x, y, name: p.name }; })
          : (st && st.leg && st.leg.pts && st.leg.pts.length >= 2 ? st.leg.pts : []);
        if (pts.length < 2) return "";
        const fracs = Array.isArray(st.stopProgressFracs) ? st.stopProgressFracs : [];
        const curFrac = curLive && curLive.step === st ? curLive.stepFrac : -1;
        const passingIdx = curLive && curLive.step === st && typeof curLive.passingStopIdx === "number" ? curLive.passingStopIdx : -1;
        const sr = (3.6 * inv).toFixed(2);
        const srPass = (5.4 * inv).toFixed(2);
        return pts.map((p, si) => {
          const f = fracs[si] != null ? fracs[si] : (si / Math.max(1, pts.length - 1));
          const isPassing = curFrac >= 0 && (si === passingIdx || Math.abs(f - curFrac) <= 0.025);
          const isPassed = curFrac >= 0 && !isPassing && f < curFrac;
          const fillStyle = isPassed ? `fill:${st.color};stroke:var(--bg)` : `stroke:${st.color}`;
          return `<circle class="cg-map-subway-stop${isPassing ? " is-passing" : isPassed ? " is-passed" : ""}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isPassing ? srPass : sr}" style="${fillStyle}"/>`;
        }).join("");
      };

      let xferNodesMarkup = "";
      const xferLabelCandidates = [];
      let activePins = [];

      if (focusedData) {
        // 집중 이동 모드: 선택·편집 중인 이동만 시작(출발)과 끝(도착)으로 인식하고 각 세부 구간을 다른 색 + 레이블로 표시
        const stepDots = [];
        focusedData.steps.forEach((st, idx) => {
          const isLiveThis = !!(liveTransit && liveTransit.stepIdx === idx);
          const isOtherDim = !!(liveTransit && liveTransit.enhanced === "subway" && !isLiveThis && !(liveTransit.isTransferStop && (st.lineId === liveTransit.step.fromLineId || st.lineId === liveTransit.step.toLineId)));
          const dimCls = isOtherDim ? " cg-map-dim" : "";

          if (st.kind === "transfer") {
            const pt0 = st.leg && st.leg.pts && st.leg.pts[0];
            if (pt0) {
              const rOut = ((isLiveThis ? 10.5 : 7.5) * inv).toFixed(2);
              const rIn = ((isLiveThis ? 6.0 : 4.2) * inv).toFixed(2);
              stepDots.push(
                `<g class="cg-map-xfer-stop${isLiveThis ? " is-live" : ""}" data-step-kind="transfer" data-xfer-station="${escHtml(st.destName || "")}">` +
                `<circle class="cg-map-xfer-stop-outer" cx="${pt0.x.toFixed(1)}" cy="${pt0.y.toFixed(1)}" r="${rOut}" stroke="${st.fromColor || st.color}"/>` +
                `<circle class="cg-map-xfer-stop-inner" cx="${pt0.x.toFixed(1)}" cy="${pt0.y.toFixed(1)}" r="${rIn}" stroke="${st.toColor || "var(--fg)"}"/>` +
                `</g>`
              );
              if (st.destName) xferLabelCandidates.push({ name: `${st.destName} (환승)`, x: pt0.x, y: pt0.y, color: st.color });
            }
            return;
          }

          const d = legPathD(st.leg);
          if (!d) return;
          pushSegsPx(st.leg);

          // 표준: 시내버스 전체 노선(점선) · 정류장 통과점은 실제 시내버스 탑승~하차 구간에서만 출력
          if (st.kind === "bus" && isLiveThis && liveTransit && liveTransit.enhanced === "bus") {
            renderBusFullAndActive(st, true, liveTransit);
          }

          const styleParts = [`stroke:${st.color}`];
          if (st.kind === "walk") {
            styleParts.push("stroke-dasharray:2 5");
            if (isLiveThis && isPlayback) styleParts.push("opacity:0.35");
          } else if (st.kind === "taxi") styleParts.push("stroke-dasharray:8 4");
          else if (st.kind === "plane") styleParts.push("stroke-dasharray:8 6");

          const segCls = `cg-map-seg${st.kind === "bus" ? " cg-map-bus-active" : ""}${st.kind === "subway" && isLiveThis ? " cg-map-subway-active" : ""}${dimCls}`;
          routeCases += `<path class="cg-map-seg-case${dimCls}" d="${d}"/>`;
          routeLines += `<path class="${segCls}" data-step-idx="${idx}" data-step-kind="${escHtml(st.kind)}" d="${d}" style="${styleParts.join(";")}"/>`;

          // 걷기 시뮬레이션/실시간 진행 궤적 (교통망 확장 없이 보행 이동 애니메이션 가시화)
          if (st.kind === "walk" && isLiveThis && isPlayback && liveTransit) {
            const walkDoneD = legPathD(st.leg, liveTransit.stepFrac);
            if (walkDoneD) {
              routeLines += `<path class="cg-map-walk-progress" data-walk-progress="1" d="${walkDoneD}" style="stroke:#0f172a"/>`;
            }
          }

          if (st.kind === "subway" && (!liveTransit || isLiveThis)) {
            stepDots.push(renderSubwayStationsDots(st, liveTransit));
          }

          allRenderParts.push({
            leg: st.leg,
            color: st.color,
            label: st.label,
            isMain: st.kind !== "walk",
            legIdx: focusedData.legIdx,
            stepIdx: idx,
            dimCls
          });

          // 중간 환승/경유 정류장·역 점 (라벨은 충돌 회피 레이어에서 중복·겹침 제거 후 배치)
          if (idx < focusedData.steps.length - 1 && typeof st.destLat === "number" && typeof st.destLng === "number") {
            const [tx, ty] = project(st.destLng, st.destLat);
            const rXfer = (4.8 * inv).toFixed(2);
            stepDots.push(`<circle class="cg-map-xfer-dot" data-xfer-name="${escHtml(st.destName)}" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="${rXfer}" stroke="${st.color}"/>`);
            if (st.destName) {
              xferLabelCandidates.push({ name: st.destName, x: tx, y: ty, color: st.color });
            }
          }
        });
        xferNodesMarkup = stepDots.join("");

        const [sx0, sy0] = project(focusedData.fromStop.lng, focusedData.fromStop.lat);
        const [sx1, sy1] = project(focusedData.toStop.lng, focusedData.toStop.lat);
        activePins = [
          { ...focusedData.fromStop, x: sx0, y: sy0, badgeText: "출발", pinRole: "start" },
          { ...focusedData.toStop, x: sx1, y: sy1, badgeText: "도착", pinRole: "end" }
        ];
      } else {
        const clampedProg = Math.max(0, Math.min(routeLegs.length, state.progress || 0));
        const curLegIdx = Math.max(0, Math.min(routeLegs.length - 1, Math.floor(clampedProg)));
        const curLegFrac = Math.max(0, Math.min(1, clampedProg - curLegIdx));

        routeLegs.forEach((leg, idx) => {
          pushSegsPx(leg);
          const dimCls = activeDayObj && !activeDayObj.legs.includes(idx) ? " cg-map-dim" : "";
          let cls = "";
          if (isPlayback) {
            if (idx < curLegIdx || state.progress >= routeLegs.length) cls = " is-played";
            else if (idx === curLegIdx) cls = " is-now";
          }
          if (isPlayback) {
            const fullD = legPathD(leg);
            routeCases += `<path class="cg-map-seg-case${cls === " is-now" ? " is-now" : ""}${dimCls}" d="${fullD}"/>`;
            if (idx === curLegIdx && state.progress < routeLegs.length) {
              routeLines += `<path class="cg-map-seg${dimCls}" d="${fullD}"/>`;
              const partialD = legPathD(leg, curLegFrac);
              if (partialD) routeLines += `<path class="cg-map-seg is-now${dimCls}" d="${partialD}"/>`;
            } else {
              routeLines += `<path class="cg-map-seg${cls}${dimCls}" d="${fullD}"/>`;
            }
            return;
          }
          const parts = buildLegRenderParts(idx);
          parts.forEach((part) => {
            const d = legPathD(part.leg);
            if (!d) return;
            const styleParts = [`stroke:${part.color}`];
            if (part.dash) styleParts.push(`stroke-dasharray:${part.dash}`);
            routeCases += `<path class="cg-map-seg-case${dimCls}" d="${d}"/>`;
            routeLines += `<path class="cg-map-seg${dimCls}" d="${d}" style="${styleParts.join(";")}"/>`;
            allRenderParts.push({ ...part, dimCls });
          });
        });

        // 전체 일정 재생/GPS 중 활성 교통편(버스·지하철) 출력 강화
        if (liveTransit && liveTransit.enhanced === "bus" && liveTransit.step) {
          renderBusFullAndActive(liveTransit.step, true, liveTransit);
          const actD = legPathD(liveTransit.step.leg);
          if (actD) {
            extraOverlayLines += `<path class="cg-map-seg cg-map-bus-active" d="${actD}" style="stroke:${liveTransit.step.color}"/>`;
          }
        } else if (liveTransit && liveTransit.enhanced === "subway" && liveTransit.step) {
          const actD = legPathD(liveTransit.step.leg);
          if (actD) {
            extraOverlayLines += `<path class="cg-map-seg cg-map-subway-active" d="${actD}" style="stroke:${liveTransit.step.color}"/>`;
            xferNodesMarkup += renderSubwayStationsDots(liveTransit.step, liveTransit);
          }
        }

        activePins = projectedStops.map((s) => ({ ...s, badgeText: String(s.order), pinRole: "normal" }));
      }

      // 시뮬레이션 이동 점 + 실시간/시뮬레이션 따라다니는 남은 정거장·시간 레이블 (걷기는 확장 없음)
      if (isPlayback) {
        let moverPt = null;
        if (liveTransit && liveTransit.pt) {
          moverPt = liveTransit.pt;
        } else if (routeLegs.length) {
          const clampedProg = Math.max(0, Math.min(routeLegs.length, state.progress || 0));
          const curLegIdx = Math.max(0, Math.min(routeLegs.length - 1, Math.floor(clampedProg)));
          const curLegFrac = Math.max(0, Math.min(1, clampedProg - curLegIdx));
          const activeLeg = clampedProg >= routeLegs.length ? routeLegs[routeLegs.length - 1] : routeLegs[curLegIdx];
          moverPt = pointOnLeg(activeLeg, clampedProg >= routeLegs.length ? 1 : curLegFrac);
        }
        if (moverPt) {
          const isWalkNow = Boolean(liveTransit && liveTransit.step && liveTransit.step.kind === "walk");
          const mColor = isWalkNow ? "#0f172a" : ((liveTransit && liveTransit.step && liveTransit.step.color) || "var(--alert)");
          const pulsePhase = state.playing ? (9.5 + 3.5 * Math.abs(Math.sin(performance.now() / 280))) : 11;
          moverMarkup =
            `<circle class="cg-map-mover-pulse" cx="${moverPt.x.toFixed(1)}" cy="${moverPt.y.toFixed(1)}" r="${(pulsePhase * inv).toFixed(2)}" style="stroke:${mColor}"/>` +
            `<circle class="cg-map-mover" data-mover-kind="${escHtml((liveTransit && liveTransit.step && liveTransit.step.kind) || "route")}" cx="${moverPt.x.toFixed(1)}" cy="${moverPt.y.toFixed(1)}" r="${(6.5 * inv).toFixed(2)}" style="fill:${mColor}"/>`;
        }
      }

      const visPx = {
        x0: fr.x0 * pxScale + 8,
        y0: fr.y0 * pxScale + 8,
        x1: fr.x1 * pxScale - 8,
        y1: fr.y1 * pxScale - (focusedData ? 84 : 8)
      };

      // 5. 경유지 번호 핀(집중 모드: 출발/도착 핀) + plans 충돌 회피 알고리즘(callouts.ts) 기반 이름표 · 끌줄 배치
      const spotsPx = activePins.map((s) => {
        const [px, py] = toPx(s.x, s.y);
        return { x: px, y: py, label: s.name, first: s.pinRole === "start" || s.id === state.selectedId };
      });
      const keepBox = { x0: visPx.x0 + 8, y0: visPx.y0 + 8, x1: visPx.x1 - 8, y1: visPx.y1 - 8 };
      const callouts = placeCallouts(spotsPx, routeSegsPx, keepBox, fScale);

      // 6. 행정 지도명(시도 · 주변국 · 시군구) 우선 회피 · 생략 배치 (플랜 핀 · 이름표 · 끌줄 · 실시간 HUD · 경로선 우선)
      const planBoxes = [];
      const planLeaders = [];
      activePins.forEach((s, idx) => {
        const [px, py] = toPx(s.x, s.y);
        const pinR = (s.id === state.selectedId ? 12 : 10.5) + 4;
        planBoxes.push({ x0: px - pinR, y0: py - pinR, x1: px + pinR, y1: py + pinR });
        const co = callouts[idx];
        if (co) {
          planBoxes.push({ x0: co.box.x0 - 4, y0: co.box.y0 - 4, x1: co.box.x1 + 4, y1: co.box.y1 + 4 });
          planLeaders.push([co.p0[0], co.p0[1], co.ax, co.ay]);
          planLeaders.push([co.ax, co.ay, co.ax + co.side * co.w, co.ay]);
        }
      });

      // 6b. 실시간 HUD (핀 · 출발/도착 이름표 · 뷰포트 가장자리를 모두 피해 겹침 0건 배치)
      if (liveTransit && liveTransit.liveLabel && liveTransit.pt) {
        const hudFontPx = 11 * fScale;
        const hudH = Math.round(hudFontPx + 10);
        const hudW = Math.round(estimateAdminLabelWidth(liveTransit.liveLabel, hudFontPx, true) + 24);
        const hColor = (liveTransit.step && liveTransit.step.color) || "#2563eb";
        const [ptPxX, ptPxY] = toPx(liveTransit.pt.x, liveTransit.pt.y);
        const hudMaxX = visPx.x1 - 56;
        const clampX = (cx) => Math.max(visPx.x0 + hudW / 2 + 4, Math.min(hudMaxX - hudW / 2 - 4, cx));
        const clampY = (cy) => Math.max(visPx.y0 + hudH / 2 + 4, Math.min(visPx.y1 - hudH / 2 - 4, cy));
        const candidates = [
          { cx: clampX(ptPxX), cy: clampY(ptPxY - (hudH / 2 + 16)), pos: "above" },
          { cx: clampX(ptPxX), cy: clampY(ptPxY + (hudH / 2 + 16)), pos: "below" },
          { cx: clampX(ptPxX + hudW / 2 + 16), cy: clampY(ptPxY - (hudH / 2 + 14)), pos: "above" },
          { cx: clampX(ptPxX - hudW / 2 - 16), cy: clampY(ptPxY - (hudH / 2 + 14)), pos: "above" },
          { cx: clampX(ptPxX + hudW / 2 + 16), cy: clampY(ptPxY + (hudH / 2 + 14)), pos: "below" },
          { cx: clampX(ptPxX - hudW / 2 - 16), cy: clampY(ptPxY + (hudH / 2 + 14)), pos: "below" },
          { cx: clampX(ptPxX), cy: clampY(ptPxY - (hudH / 2 + 42)), pos: "above" },
          { cx: clampX(ptPxX), cy: clampY(ptPxY + (hudH / 2 + 42)), pos: "below" }
        ];
        let picked = null;
        for (const cand of candidates) {
          const box = { x0: cand.cx - hudW / 2 - 3, y0: cand.cy - hudH / 2 - 3, x1: cand.cx + hudW / 2 + 3, y1: cand.cy + hudH / 2 + 3 };
          if (!planBoxes.some((b) => coOverlaps(b, box))) {
            picked = { ...cand, box };
            break;
          }
        }
        if (!picked) {
          const c0 = candidates[0];
          picked = { ...c0, box: { x0: c0.cx - hudW / 2 - 3, y0: c0.cy - hudH / 2 - 3, x1: c0.cx + hudW / 2 + 3, y1: c0.cy + hudH / 2 + 3 } };
        }
        planBoxes.push(picked.box);
        const dxPx = picked.cx - ptPxX;
        const dyPx = picked.cy - ptPxY;
        const tailBaseY = picked.pos === "above" ? (dyPx + hudH / 2 - 1) : (dyPx - hudH / 2 + 1);
        const tailTipY = picked.pos === "above" ? (dyPx + hudH / 2 + 6) : (dyPx - hudH / 2 - 6);
        const tailX = Math.max(dxPx - hudW / 2 + 12, Math.min(dxPx + hudW / 2 - 12, 0));
        liveHudMarkup = `
          <g class="cg-map-live-hud" data-live-kind="${escHtml(liveTransit.step.kind)}" data-live-source="${escHtml(liveTransit.source)}" transform="translate(${liveTransit.pt.x.toFixed(1)} ${liveTransit.pt.y.toFixed(1)}) scale(${inv.toFixed(4)})" aria-live="polite">
            <rect x="${(dxPx - hudW / 2).toFixed(1)}" y="${(dyPx - hudH / 2).toFixed(1)}" width="${hudW}" height="${hudH}" rx="${(hudH / 2).toFixed(1)}" fill="var(--fg)" stroke="${hColor}" stroke-width="1.8"/>
            <path d="M${(tailX - 5).toFixed(1)},${tailBaseY.toFixed(1)}L${tailX.toFixed(1)},${tailTipY.toFixed(1)}L${(tailX + 5).toFixed(1)},${tailBaseY.toFixed(1)}Z" fill="var(--fg)"/>
            <circle cx="${(dxPx - hudW / 2 + 10).toFixed(1)}" cy="${dyPx.toFixed(1)}" r="3.5" fill="${hColor}"/>
            <text x="${(dxPx + 4).toFixed(1)}" y="${dyPx.toFixed(1)}" dy="0.35em" text-anchor="middle" fill="var(--bg)" font-weight="700" style="font-size:${hudFontPx.toFixed(1)}px">${escHtml(liveTransit.liveLabel)}</text>
          </g>
        `;
      }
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
      if (geoData.neighborTopos.size) {
        for (const [cc, entry] of geoData.neighborTopos.entries()) {
          if (cc === geoData.primaryCC || !entry.topo) continue;
          collectAdmin(entry.features, entry.topo, 1.5, "cg-map-label cg-map-label-quiet", 9.8, 2.8);
        }
      }
      if (geoData.subTopo && state.zoom >= 1.35 && !hideRoadsForSubway) {
        collectAdmin(geoData.subs, geoData.subTopo, 2, "cg-map-label cg-map-label-sub", 9.5, 2.6);
      }

      const placedAdmin = placeAdminLabels(adminCandidates, visPx, pxScale, planBoxes, planLeaders, routeSegsPx);
      const adminLabelsMarkup = placedAdmin.map((lbl) => (
        `<text class="${lbl.cls}" x="${lbl.x.toFixed(1)}" y="${lbl.y.toFixed(1)}" data-shifted="${lbl.shifted ? "1" : "0"}" style="font-size:${(lbl.fontPx * inv).toFixed(2)}px;stroke-width:${(lbl.strokePx * inv).toFixed(2)}px">${lbl.text}</text>`
      )).join("");

      const pinsMarkup = activePins.map((s, idx) => {
        const selected = s.id === state.selectedId;
        let cls = "cg-map-stop";
        if (s.pinRole === "start") cls += " is-start";
        else if (s.pinRole === "end") cls += " is-end";
        else if (selected) cls += " is-on";
        if (!focusedData && activeDayObj && !activeDayObj.stops.includes(idx)) cls += " cg-map-dim";
        if (!focusedData && isPlayback) {
          const activeStop = Math.floor(state.progress + 0.0001);
          if (idx < activeStop) cls += " is-played";
          else if (idx === activeStop) cls += " is-now";
        }
        const isNow = !focusedData && isPlayback && idx === Math.floor(state.progress + 0.0001);
        const baseR = s.pinRole !== "normal" ? 13 : (isNow ? 12 : selected ? 11 : 9.5);
        const r = (baseR * inv).toFixed(2);
        const numSize = ((s.pinRole !== "normal" ? 9 : 11) * fScale * inv).toFixed(2);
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
        const isPulsing = Boolean(state.highlightPin && state.highlightPin.id === s.id);
        const pulseMarkup = isPulsing
          ? `<circle class="cg-map-pin-pulse" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${(baseR * inv).toFixed(2)}" data-pulse-seq="${state.highlightPin.seq}" style="stroke-width:${(2.5 * inv).toFixed(2)}px"/>
             <circle class="cg-map-pin-pulse is-delayed" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${(baseR * inv).toFixed(2)}" data-pulse-seq="${state.highlightPin.seq}" style="stroke-width:${(2.2 * inv).toFixed(2)}px"/>`
          : "";
        const ariaText = s.pinRole === "start" ? `출발: ${s.name}` : s.pinRole === "end" ? `도착: ${s.name}` : `${s.order}. ${s.name}`;
        return `
          <g class="${cls}${isPulsing ? " is-pulsing" : ""}" data-stop-id="${s.id}" data-pin-role="${s.pinRole}" tabindex="0" role="button" aria-label="${escHtml(ariaText)}">
            ${pulseMarkup}
            <circle class="cg-map-stop-dot" cx="${s.x.toFixed(1)}" cy="${s.y.toFixed(1)}" r="${r}"/>
            <text class="cg-map-stop-num" x="${s.x.toFixed(1)}" y="${s.y.toFixed(1)}" style="font-size:${numSize}px" dy="0.36em">${escHtml(s.badgeText)}</text>
            ${labelMarkup}
          </g>
        `;
      }).join("");

      let myLocMarkup = "";
      if (state.myLoc) {
        const [lx, ly] = project(state.myLoc.lng, state.myLoc.lat);
        const haloR = (14 * inv).toFixed(2);
        const dotR = (6.5 * inv).toFixed(2);
        myLocMarkup = `
          <g class="cg-map-myloc" data-my-loc="1" aria-label="내 위치">
            <circle class="cg-map-myloc-halo" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${haloR}"/>
            <circle class="cg-map-myloc-dot" cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${dotR}"/>
          </g>
        `;
      }

      // 7. 통합 충돌 회피 레이어: 환승지 라벨 · 구간 배지 · 음영 지하철 호선 배지 (핀·이름표·실시간 HUD·서로 간 겹침 0건)
      const overlayTaken = planBoxes.slice();
      const insideVis = (b) => b.x0 >= visPx.x0 && b.x1 <= visPx.x1 && b.y0 >= visPx.y0 && b.y1 <= visPx.y1;

      // 7a. 환승지 라벨 (출발/도착과 동일 이름 또는 근접 중복 생략 + 6방향 회피 배치)
      let xferLabelsMarkup = "";
      if (xferLabelCandidates.length) {
        const cleanNorm = (s) => String(s || "").replace(/\s*\([^)]*\)$/, "").replace(/\s+/g, "").replace(/역$/, "");
        const pinNorms = new Set(activePins.map((p) => cleanNorm(p.name)));
        const pinCoordsPx = activePins.map((p) => toPx(p.x, p.y));
        const xFontPx = 10 * fScale;
        const xH = Math.round(xFontPx + 4);
        const seenXfer = new Set();
        const xParts = [];
        for (const cand of xferLabelCandidates) {
          const shortName = String(cand.name || "").replace(/\s*\([^)]*\)$/, "").trim();
          const norm = cleanNorm(shortName);
          if (!shortName || pinNorms.has(norm) || seenXfer.has(norm)) continue;
          const [txPx, tyPx] = toPx(cand.x, cand.y);
          if (pinCoordsPx.some(([px, py]) => Math.hypot(txPx - px, tyPx - py) < 26)) continue;
          const xW = Math.round(estimateAdminLabelWidth(shortName, xFontPx, false) + 6);
          const tries = [
            { dx: 8, dy: -6, anchor: "start" },
            { dx: -8, dy: -6, anchor: "end" },
            { dx: 8, dy: xH, anchor: "start" },
            { dx: -8, dy: xH, anchor: "end" },
            { dx: 0, dy: -11, anchor: "middle" },
            { dx: 0, dy: xH + 5, anchor: "middle" }
          ];
          let placed = null;
          for (const t of tries) {
            const bx0 = t.anchor === "start" ? txPx + t.dx : t.anchor === "end" ? txPx + t.dx - xW : txPx + t.dx - xW / 2;
            const by0 = tyPx + t.dy - xFontPx;
            const box = { x0: bx0 - 2, y0: by0 - 2, x1: bx0 + xW + 2, y1: by0 + xH + 2 };
            if (insideVis(box) && !overlayTaken.some((b) => coOverlaps(b, box))) {
              placed = { x: cand.x + t.dx * inv, y: cand.y + t.dy * inv, anchor: t.anchor, box };
              break;
            }
          }
          if (!placed) continue;
          seenXfer.add(norm);
          overlayTaken.push(placed.box);
          xParts.push(`<text class="cg-map-xfer-label" x="${placed.x.toFixed(1)}" y="${placed.y.toFixed(1)}" text-anchor="${placed.anchor}" style="font-size:${(xFontPx * inv).toFixed(2)}px;stroke-width:${(2.8 * inv).toFixed(2)}px">${escHtml(shortName)}</text>`);
        }
        xferLabelsMarkup = xParts.join("");
      }

      // 7b. 경로 위 이동 수단 · 차편 배지 (표준: map-route-badge-day-scroll-and-stay-zoom-exclude — showMoves 활성 시에만 출력)
      let routeBadgesMarkup = "";
      if ((focusedData || (!isPlayback && state.showMoves)) && allRenderParts.length) {
        const badgeFontPx = 10 * fScale;
        const badgeH = Math.round(badgeFontPx + 8);
        const minLen = focusedData ? 18 : 30;
        const liveActiveStepIdx = liveTransit && liveTransit.liveLabel ? liveTransit.stepIdx : -1;
        const orderedParts = [...allRenderParts]
          .filter((p) => {
            if (!p.label || !p.leg) return false;
            if (focusedData && p.stepIdx === liveActiveStepIdx) return false;
            if (p.dimCls) return false;
            return p.leg.total * pxScale >= (p.isMain ? minLen : minLen + 10);
          })
          .sort((a, b) => Number(b.isMain) - Number(a.isMain) || b.leg.total - a.leg.total);
        const badges = [];
        for (const p of orderedParts) {
          const bw = Math.round(estimateAdminLabelWidth(p.label, badgeFontPx, false) + 14);
          const tryFracs = focusedData ? [0.5, 0.35, 0.65, 0.25, 0.75] : [0.5];
          const tryOffsets = focusedData ? [[0, 0], [0, -16], [0, 16], [18, -14], [-18, 14]] : [[0, 0]];
          let placed = null;
          for (const f of tryFracs) {
            const pt = pointOnLeg(p.leg, f);
            const [mxPx, myPx] = toPx(pt.x, pt.y);
            for (const [dx, dy] of tryOffsets) {
              const cx = mxPx + dx;
              const cy = myPx + dy;
              const box = { x0: cx - bw / 2 - 3, y0: cy - badgeH / 2 - 3, x1: cx + bw / 2 + 3, y1: cy + badgeH / 2 + 3 };
              if (insideVis(box) && !overlayTaken.some((b) => coOverlaps(b, box))) {
                placed = { x: pt.x + dx * inv, y: pt.y + dy * inv, box };
                break;
              }
            }
            if (placed) break;
          }
          if (!placed) continue;
          overlayTaken.push(placed.box);
          badges.push(`
            <g class="cg-map-route-badge${focusedData ? " cg-map-step-badge" : ""}${p.dimCls}" data-open-move-leg="${p.legIdx}" transform="translate(${placed.x.toFixed(1)} ${placed.y.toFixed(1)}) scale(${inv.toFixed(4)})" role="button" tabindex="0" aria-label="${escHtml(p.label)} 상세 보기">
              <rect x="${(-bw / 2).toFixed(1)}" y="${(-badgeH / 2).toFixed(1)}" width="${bw}" height="${badgeH}" rx="${(badgeH / 2).toFixed(1)}" fill="var(--bg)" stroke="${p.color}" stroke-width="1.5"/>
              <circle cx="${(-bw / 2 + 8).toFixed(1)}" cy="0" r="3" fill="${p.color}"/>
              <text x="3" y="0" dy="0.35em" text-anchor="middle" fill="var(--fg)" font-weight="700" style="font-size:${badgeFontPx.toFixed(1)}px">${escHtml(p.label)}</text>
            </g>
          `);
        }
        routeBadgesMarkup = badges.join("");
      }

      // 7c. 음영 지하철 노선의 호선 배지 (충돌 없는 위치에만 배치)
      let subwayBadgesMarkup = "";
      if (subwayBadgeCandidates.length) {
        const sbFontPx = 9 * fScale;
        const sbH = Math.round(sbFontPx + 6);
        const sbParts = [];
        for (const sb of subwayBadgeCandidates) {
          const [bxPx, byPx] = toPx(sb.x, sb.y);
          const sbW = Math.max(sbH, Math.round(estimateAdminLabelWidth(sb.label, sbFontPx, false) + 10));
          const box = { x0: bxPx - sbW / 2 - 2, y0: byPx - sbH / 2 - 2, x1: bxPx + sbW / 2 + 2, y1: byPx + sbH / 2 + 2 };
          if (!insideVis(box) || overlayTaken.some((b) => coOverlaps(b, box))) continue;
          overlayTaken.push(box);
          const bCol = sb.color || "#64748b";
          sbParts.push(`
            <g class="cg-map-subway-badge" data-subway-badge="${escHtml(sb.id)}" transform="translate(${sb.x.toFixed(1)} ${sb.y.toFixed(1)}) scale(${inv.toFixed(4)})">
              <rect x="${(-sbW / 2).toFixed(1)}" y="${(-sbH / 2).toFixed(1)}" width="${sbW}" height="${sbH}" rx="${(sbH / 2).toFixed(1)}" fill="var(--bg)" stroke="${bCol}" stroke-width="1.4" opacity="0.92"/>
              <text x="0" y="0" dy="0.35em" text-anchor="middle" fill="${bCol}" font-weight="700" style="font-size:${sbFontPx.toFixed(1)}px">${escHtml(sb.label)}</text>
            </g>
          `);
        }
        subwayBadgesMarkup = sbParts.join("");
      }

      svg.setAttribute("viewBox", `${fr.vx.toFixed(1)} ${fr.vy.toFixed(1)} ${fr.vw.toFixed(1)} ${fr.vh.toFixed(1)}`);
      svg.innerHTML = `
        <g class="cg-map-layer-seam" aria-hidden="true">${seamMarkup}</g>
        <g class="cg-map-layer-foreign" aria-hidden="true">${foreignMarkup}${neighborFillsMarkup}${neighborEdgesMarkup}</g>
        <g class="cg-map-layer-areas">${provFills}</g>
        <g class="cg-map-layer-edges">
          ${subEdgesMarkup}
          ${provEdges ? `<path class="cg-map-edge" d="${provEdges}"/>` : ""}
        </g>
        <g class="cg-map-layer-roads">${roadsMarkup}</g>
        <g class="cg-map-layer-subway">${subwayOverlayMarkup}${subwayBadgesMarkup}</g>
        <g class="cg-map-layer-labels">${adminLabelsMarkup}</g>
        <g class="cg-map-layer-route">${extraOverlayLines}${routeCases}${routeLines}${xferNodesMarkup}${xferLabelsMarkup}${moverMarkup}</g>
        <g class="cg-map-layer-badges">${routeBadgesMarkup}</g>
        <g class="cg-map-layer-stops">${pinsMarkup}</g>
        <g class="cg-map-layer-myloc">${myLocMarkup}</g>
        <g class="cg-map-layer-livehud">${liveHudMarkup}</g>
      `;
    }

    function renderTitlebar() {
      if (!ROUTE_STOPS.length) {
        titlebarEl.hidden = true;
        return;
      }
      titlebarEl.hidden = !state.showTitlebar;
      if (state.focusedMove) {
        const fd = buildFocusedMoveData(state.focusedMove);
        if (fd) {
          const Transit = window.SiteModules && window.SiteModules.MapTransit;
          const tot = Transit && Transit.formatMinutes ? Transit.formatMinutes(fd.totalMin) : `${fd.totalMin}분`;
          tbPrevBtn.disabled = fd.legIdx <= 0;
          tbNextBtn.disabled = fd.legIdx >= ROUTE_STOPS.length - 2;
          tbMainEl.innerHTML = `<strong>${escHtml(fd.fromStop.name)} → ${escHtml(fd.toStop.name)}</strong> <span class="cg-map-tb-meta">${escHtml(tot)} · ${fd.steps.length}구간</span>`;
          return;
        }
      }
      const idx = state.selectedId ? ROUTE_STOPS.findIndex((s) => s.id === state.selectedId) : -1;
      const stop = idx >= 0 ? ROUTE_STOPS[idx] : null;
      if (!stop) {
        tbPrevBtn.disabled = true;
        tbNextBtn.disabled = ROUTE_STOPS.length === 0;
        // 표준(map-title-move-more-and-existing-transit-edit): 선택·재생 일정이 없으면 현재 스케줄(플랜) 제목 출력
        tbMainEl.innerHTML = `<strong>${escHtml(byosMeta.title || "일정")}</strong><span class="cg-map-tb-meta">${ROUTE_STOPS.length}곳</span>`;
        return;
      }
      tbPrevBtn.disabled = idx <= 0;
      tbNextBtn.disabled = idx >= ROUTE_STOPS.length - 1;
      tbMainEl.innerHTML = `<strong>${escHtml(stop.name)}</strong><span class="cg-map-tb-meta">${escHtml(stop.time || "")}${stop.region ? ` · ${escHtml(stop.region)}` : ""} (${idx + 1}/${ROUTE_STOPS.length})</span>`;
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

    // 표준(timeline-area-label-full-short-duration): 최소 2단계(시·군·구) 필수 · 인접 동일 구간 3단계 승격
    function shortAreaName(stop) {
      if (stop.area && String(stop.area).trim()) return String(stop.area).trim();
      const r = (stop.region || "").trim();
      const m = r.match(/(?:경남|경북|전남|전북|충남|충북|강원|경기|제주|서울|부산|대구|인천|광주|대전|울산|세종)\s+([가-힣]+?(?:시|군|구))/);
      if (m) return m[1];
      const mDirect = r.match(/([가-힣]+?(?:시|군|구))/);
      if (mDirect) return mDirect[1];
      const parts = r.split(/\s+/).filter(Boolean);
      if (parts.length > 1) return parts[parts.length - 1].slice(0, 6);
      return r.slice(0, 6) || (stop.name || "").slice(0, 4);
    }

    function subAreaName(stop) {
      const r = (stop.region || "").trim();
      const m3 = r.match(/([가-힣]+?(?:읍|면|동|리|가))/);
      if (m3) return m3[1];
      const parts = r.split(/\s+/).filter(Boolean);
      if (parts.length >= 3) return parts[parts.length - 1].slice(0, 6);
      return (stop.name || "").replace(/\s+/g, "").slice(0, 5) || shortAreaName(stop);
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
      // 플랫 엔트리 목록 생성 (일차별 경유지 · 이전 일차 숙소/마지막 일정에서 넘어오는 아침 이동 포함)
      const entries = [];
      visibleDays.forEach((dayInfo) => {
        dayInfo.stops.forEach((stopIdx, pos) => {
          const s = ROUTE_STOPS[stopIdx];
          if (!s) return;
          entries.push({
            key: `${dayInfo.day}:${s.id}`,
            day: dayInfo.day,
            dayInfo,
            stop: s,
            stopIdx,
            pos,
            isLastInDay: pos === dayInfo.stops.length - 1,
            prevStop: stopIdx > 0 ? ROUTE_STOPS[stopIdx - 1] : null,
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
          // 표준(plans PlanTimeline · header-trail-toggle-moves): 앞 일정(전날 숙소 포함)에서 여기까지 오는 이동은 showMoves가 켜져 있을 때만 표시
          if (state.showMoves && item.prevStop) {
            rows.push({ type: "move", fromStop: item.prevStop, toStop: item.stop, item, top });
            top += TL_MOVE_H;
          }
          rows.push({ type: "entry", item, top });
          top += TL_ENTRY_H;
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
        if (last && prevTrunk && prevTrunk.item.group === p.item.group) {
          last.y2 = p.y;
          last.stops.push(p.item.stop);
        } else {
          spans.push({ area: p.item.area, x: p.x, y1: p.y, y2: p.y, stops: [p.item.stop] });
        }
        prevTrunk = r === "split" ? null : p;
      });

      // 표준(timeline-area-label-full-short-duration): 인접 구간이 같은 2단계 지역이면 3단계(동·읍·면/세부 지명)로 자동 승격 (숙소 제외)
      spans.forEach((sp, i) => {
        const prev = i > 0 ? spans[i - 1] : null;
        const next = i < spans.length - 1 ? spans[i + 1] : null;
        if ((prev && prev.area === sp.area) || (next && next.area === sp.area)) {
          const rep = sp.stops.find((st) => !st.stay) || sp.stops[0];
          const sub = rep ? subAreaName(rep) : "";
          if (sub && sub !== sp.area) {
            sp.displayArea = (sp.y2 - sp.y1) >= 72 ? `${sp.area}·${sub}` : sub;
          }
        }
      });

      const areaLabelsSvg = spans.map((sp) => {
        const x = sp.x <= laneX(0) ? sp.x + TL_AREA_DX : sp.x - TL_AREA_DX;
        const y = (sp.y1 + sp.y2) / 2;
        return `<text class="tl-area-label" x="${x}" y="${y}" transform="rotate(90 ${x} ${y})">${escHtml(sp.displayArea || sp.area)}</text>`;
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
          const s = r.fromStop;
          const n = r.toStop;
          const dist = (meters(s.lat, s.lng, n.lat, n.lng) / 1000).toFixed(1);
          const mv = n.move;
          const Transit = window.SiteModules && window.SiteModules.MapTransit;
          const minText = mv && mv.min
            ? (Transit && Transit.formatDurationHHMM ? Transit.formatDurationHHMM(mv.min) : (Transit && Transit.formatMinutes ? Transit.formatMinutes(mv.min) : `${mv.min}분`))
            : `${dist}km`;
          const isCrossDay = s.day !== n.day;
          const byMarkup = mv && mv.by
            ? `${mv.mode ? `<span class="tl-move-ico">${icon(mv.mode, "ico-sm")}</span>` : ""}<span>${escHtml(mv.by)}</span>`
            : `${escHtml(s.name)} → ${escHtml(n.name)}`;
          const isFocused = Boolean(state.focusedMove && state.focusedMove.fromId === s.id && state.focusedMove.toId === n.id);
          const crossTag = isCrossDay ? `[${s.day}일차 ${s.name} → ${n.day}일차 ${n.name}] ` : "";
          const tip = mv && mv.by
            ? `${crossTag}${mv.by}${mv.detail ? ` · ${mv.detail}` : ""} (클릭하여 지도에서 구간 선택 · … 버튼으로 상세 서랍 열기)`
            : `${crossTag}${s.name} → ${n.name} (클릭하여 교통편 선택)`;
          return `
            <div class="tl-row tl-move-row${mv && mv.by ? " is-saved" : ""}${isFocused ? " is-focused" : ""}${isCrossDay ? " is-cross-day" : ""}" data-move-to="${n.id}" data-move-from="${s.id}" style="top:${r.top}px;height:${TL_MOVE_H}px;padding-left:${gutter}px">
              <button type="button" class="tl-move-btn" data-select-move="${n.id}" data-move-from="${s.id}" aria-pressed="${isFocused}" title="${escHtml(tip)}">
                <span class="tl-time tl-move-dist">${minText}</span>
                <span class="tl-move-dash" aria-hidden="true"></span>
                <span class="tl-move-by">${byMarkup}</span>
              </button>
              ${isFocused ? `<button type="button" class="tl-ico-btn tl-move-more" data-open-move-detail="${n.id}" data-move-from="${s.id}" title="${mv && mv.by ? "이동 상세 서랍 열기" : "교통편 선택 서랍 열기"}" aria-label="${escHtml(s.name)}에서 ${escHtml(n.name)} ${mv && mv.by ? "이동 상세" : "교통편 선택"} 서랍 열기">${icon("more", "ico-sm")}</button>` : ""}
            </div>
          `;
        }
        const s = r.item.stop;
        const active = s.id === state.selectedId;
        const moreOpen = state.openMoreMenuId === s.id;
        const shortTime = (s.time || "").replace(/^\d+일차\s*/, "");
        const stayBadge = s.stay ? `<span class="tl-stay-tag" data-open-stay="${s.id}" title="${escHtml(s.stay.name)} 숙소 상세 열기">숙소</span>` : "";
        const hasPlanB = Array.isArray(s.alternatives) && s.alternatives.length > 0;
        const planBBadge = hasPlanB ? `<span class="tl-planb-badge" data-open-planb="${s.id}" title="대안 시나리오(Plan B) 비교">Plan B</span>` : "";
        const phone = (s.details && s.details.phone) || (s.stay && s.stay.phone) || "";
        return `
          <div class="tl-row tl-entry-row${active ? " is-on" : ""}${moreOpen ? " is-more-open" : ""}${s.stay ? " is-stay" : ""}" data-stop-id="${s.id}" data-day="${r.item.day}" style="top:${r.top}px;height:${TL_ENTRY_H}px;padding-left:${gutter}px">
            <button type="button" class="tl-entry-btn" data-select-stop="${s.id}" aria-pressed="${active}" title="${escHtml(s.stay ? `${s.stay.name} · 눌러서 지도에서 보기` : `${s.name} · ${s.note || s.region || ""}`)}">
              <span class="tl-time">${shortTime}</span>
              <span class="tl-dash" aria-hidden="true"></span>
              <span class="tl-title-wrap">
                <span class="tl-title">${escHtml(s.name)}${stayBadge}${planBBadge}</span>
                <span class="tl-memo-line">${escHtml(s.stay ? s.stay.name : (s.region || ""))}</span>
              </span>
            </button>
            <div class="tl-actions">
              ${moreOpen ? `
                <div class="tl-more-menu" role="group" aria-label="${escHtml(s.name)} 빠른 메뉴">
                  <a class="tl-ico-btn" href="${externalMapUrl(s, byosMeta.country)}" target="_blank" rel="noopener noreferrer" title="${escHtml(s.name)} 지도 앱으로 열기" aria-label="${escHtml(s.name)} 지도 앱으로 열기">${icon("pin")}</a>
                  <button type="button" class="tl-ico-btn" data-open-entry-detail="${s.id}" title="${escHtml(s.name)} 상세 정보 · 편집" aria-label="${escHtml(s.name)} 상세 정보">${icon("info")}</button>
                  <button type="button" class="tl-ico-btn tl-planb-btn" data-open-planb="${s.id}" title="대안 시나리오 (Plan B)" aria-label="${escHtml(s.name)} 대안 시나리오">B</button>
                  ${phone ? `<a class="tl-ico-btn" href="tel:${escHtml(phone.replace(/[^0-9+]/g, ""))}" title="전화 걸기 (${escHtml(phone)})" aria-label="전화 걸기">${icon("phone")}</a>` : ""}
                </div>
              ` : ""}
              <button type="button" class="tl-ico-btn tl-more-btn${moreOpen ? " is-on" : ""}" data-more-stop="${s.id}" aria-expanded="${moreOpen}" title="빠른 메뉴" aria-label="${escHtml(s.name)} 빠른 메뉴">${icon("more")}</button>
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

    function updateLeafletSimFrame(focusedData, liveTransit) {
      if (!leafletMap || !window.L) return;
      const L = window.L;
      const cc = byosMeta.country || "kr";
      const subLoaded = liveTransit && liveTransit.enhanced === "subway"
        ? Boolean(getCachedSubwayRegionMap(cc, liveTransit.activeSubwayRegion || ""))
        : false;
      const busStep = liveTransit && liveTransit.enhanced === "bus" ? liveTransit.step : null;
      const routeKey = [
        state.focusedMove ? `${state.focusedMove.fromId}>${state.focusedMove.toId}` : "all",
        liveTransit ? `${liveTransit.stepIdx}:${liveTransit.enhanced || "walk"}:${liveTransit.isTransferStop ? 1 : 0}` : "idle",
        subLoaded ? "sub1" : "sub0",
        busStep && busStep.fullRouteLeg ? `bus${busStep.fullRouteLeg.pts.length}` : "bus0"
      ].join("|");
      if (routeKey !== lastLeafletRouteKey) {
        drawLeafletRoute();
        return;
      }
      renderLegend(focusedData, liveTransit);
      syncSimBar(focusedData, liveTransit);

      if (leafletSimLayer) {
        leafletSimLayer.clearLayers();
      } else {
        leafletSimLayer = L.layerGroup().addTo(leafletMap);
      }

      const isPlayback = state.playing || state.progress > 0;
      if (!isPlayback && !liveTransit) return;

      // 걷기 구간 진행 궤적 (교통망 확장 없음 · 보행 애니메이션)
      if (liveTransit && liveTransit.step && liveTransit.step.kind === "walk" && liveTransit.step.leg && liveTransit.step.leg.pts.length >= 2) {
        const pts = liveTransit.step.leg.pts;
        const curPt = pointOnLeg(liveTransit.step.leg, liveTransit.stepFrac);
        const trail = [];
        for (let i = 0; i <= curPt.idx && i < pts.length; i++) trail.push([pts[i].lat, pts[i].lng]);
        trail.push([curPt.lat, curPt.lng]);
        if (trail.length >= 2) {
          L.polyline(trail, { color: "#0f172a", weight: 5, dashArray: "4 6", opacity: 0.95, interactive: false }).addTo(leafletSimLayer);
        }
      }

      let moverLatLng = null;
      let mColor = "#2563eb";
      if (liveTransit && liveTransit.pt && typeof liveTransit.pt.lat === "number") {
        moverLatLng = [liveTransit.pt.lat, liveTransit.pt.lng];
        mColor = liveTransit.step && liveTransit.step.kind === "walk" ? "#0f172a" : ((liveTransit.step && liveTransit.step.color) || "#2563eb");
      } else if (isPlayback && routeLegs.length) {
        const clamped = Math.max(0, Math.min(routeLegs.length, state.progress || 0));
        const curLegIdx = Math.max(0, Math.min(routeLegs.length - 1, Math.floor(clamped)));
        const curLegFrac = Math.max(0, Math.min(1, clamped - curLegIdx));
        const activeLeg = clamped >= routeLegs.length ? routeLegs[routeLegs.length - 1] : routeLegs[curLegIdx];
        const pt = pointOnLeg(activeLeg, clamped >= routeLegs.length ? 1 : curLegFrac);
        if (pt && typeof pt.lat === "number") moverLatLng = [pt.lat, pt.lng];
      }

      // 버스/지하철 탑승 구간 정거장 통과점 실시간 강조 (위성지도)
      if (liveTransit && liveTransit.step && (liveTransit.enhanced === "bus" || liveTransit.enhanced === "subway") && !liveTransit.isTransferStop) {
        const st = liveTransit.step;
        const rStops = Array.isArray(st.stopMarkers) ? st.stopMarkers : [];
        const fracs = Array.isArray(st.stopProgressFracs) ? st.stopProgressFracs : [];
        const passIdx = typeof liveTransit.passingStopIdx === "number" ? liveTransit.passingStopIdx : -1;
        for (let si = 0; si < rStops.length; si++) {
          const sp = rStops[si];
          if (typeof sp.lat !== "number" || typeof sp.lng !== "number") continue;
          const f = fracs[si] != null ? fracs[si] : (si / Math.max(1, rStops.length - 1));
          const isPassing = si === passIdx || Math.abs(f - liveTransit.stepFrac) <= 0.04;
          const isPassed = !isPassing && f < liveTransit.stepFrac;
          if (isPassing) {
            L.circleMarker([sp.lat, sp.lng], {
              radius: 9,
              color: st.color,
              weight: 2,
              fillColor: st.color,
              fillOpacity: 0.16,
              interactive: false
            }).addTo(leafletSimLayer);
          }
          L.circleMarker([sp.lat, sp.lng], {
            radius: isPassing ? 5.5 : 4,
            color: isPassed ? "#ffffff" : st.color,
            weight: 2,
            fillColor: isPassed ? st.color : "#ffffff",
            fillOpacity: 1,
            className: `cg-leaflet-stop${isPassing ? " is-passing" : isPassed ? " is-passed" : " is-upcoming"}`,
            interactive: false
          }).addTo(leafletSimLayer);
        }
      }

      if (moverLatLng) {
        const pulseR = state.playing ? (10 + 3.5 * Math.abs(Math.sin(performance.now() / 280))) : 11;
        L.circleMarker(moverLatLng, {
          radius: pulseR,
          color: mColor,
          weight: 2.5,
          fillColor: mColor,
          fillOpacity: 0.16,
          interactive: false
        }).addTo(leafletSimLayer);
        L.circleMarker(moverLatLng, {
          radius: 6.5,
          color: "#ffffff",
          weight: 2.5,
          fillColor: mColor,
          fillOpacity: 1,
          className: "cg-leaflet-mover",
          interactive: false
        }).addTo(leafletSimLayer);
      }

      if (liveTransit && liveTransit.liveLabel && moverLatLng) {
        const hColor = (liveTransit.step && liveTransit.step.color) || "#2563eb";
        const hudIcon = L.divIcon({
          className: "cg-map-live-hud-l",
          html: `<span style="--hud-color:${hColor}"><i></i>${escHtml(liveTransit.liveLabel)}</span>`,
          iconSize: [0, 0],
          iconAnchor: [0, 0]
        });
        L.marker(moverLatLng, { icon: hudIcon, interactive: false, keyboard: false }).addTo(leafletSimLayer);
      }
    }

    function drawLeafletRoute() {
      if (!leafletMap || !window.L) return;
      const L = window.L;
      if (leafletRouteLayer) {
        leafletRouteLayer.clearLayers();
      } else {
        leafletRouteLayer = L.layerGroup().addTo(leafletMap);
      }
      if (!leafletSimLayer) {
        leafletSimLayer = L.layerGroup().addTo(leafletMap);
      } else {
        leafletSimLayer.clearLayers();
      }
      const focusedData = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
      const liveTransit = resolveLiveTransit(focusedData);
      const cc = byosMeta.country || "kr";
      const rmapForKey = liveTransit && liveTransit.enhanced === "subway"
        ? getCachedSubwayRegionMap(cc, liveTransit.activeSubwayRegion || "")
        : null;
      const busStepForKey = liveTransit && liveTransit.enhanced === "bus" ? liveTransit.step : null;
      lastLeafletRouteKey = [
        state.focusedMove ? `${state.focusedMove.fromId}>${state.focusedMove.toId}` : "all",
        liveTransit ? `${liveTransit.stepIdx}:${liveTransit.enhanced || "walk"}:${liveTransit.isTransferStop ? 1 : 0}` : "idle",
        rmapForKey ? "sub1" : "sub0",
        busStepForKey && busStepForKey.fullRouteLeg ? `bus${busStepForKey.fullRouteLeg.pts.length}` : "bus0"
      ].join("|");

      renderLegend(focusedData, liveTransit);
      syncSimBar(focusedData, liveTransit);

      // 지하철 탑승~하차(및 환승 스탑) 시 타일 배경 음영 처리 + 권역 전체 곡선 노선도 표시
      const isSubwayLive = !!(liveTransit && liveTransit.enhanced === "subway");
      if (apiEl) apiEl.classList.toggle("is-subway-live", isSubwayLive);
      if (leafletTileLayer && typeof leafletTileLayer.getContainer === "function") {
        const tc = leafletTileLayer.getContainer();
        if (tc) tc.classList.toggle("cg-map-tile-subway-dim", isSubwayLive);
      }
      if (isSubwayLive && rmapForKey && Array.isArray(rmapForKey.lines)) {
        const activeIds = new Set(
          Array.isArray(liveTransit.activeSubwayLineIds) && liveTransit.activeSubwayLineIds.length
            ? liveTransit.activeSubwayLineIds
            : (liveTransit.activeSubwayLineId ? [liveTransit.activeSubwayLineId] : [])
        );
        for (const ln of rmapForKey.lines) {
          const isUsed = activeIds.has(ln.id);
          const polys = Array.isArray(ln.trackPolylines) && ln.trackPolylines.length ? ln.trackPolylines : (ln.polylines || []);
          for (const poly of polys) {
            const lls = poly.map((p) => [p.lat, p.lng]);
            if (lls.length < 2) continue;
            L.polyline(lls, {
              color: "#ffffff",
              weight: isUsed ? 6.5 : 5.2,
              opacity: isUsed ? 0.88 : 0.68,
              interactive: false
            }).addTo(leafletRouteLayer);
            L.polyline(lls, {
              color: ln.color,
              weight: isUsed ? 4.8 : 3.0,
              opacity: isUsed ? 0.96 : 0.42,
              className: isUsed ? "cg-leaflet-subway-active" : "cg-leaflet-subway-dim",
              interactive: false
            }).addTo(leafletRouteLayer);
          }
        }
      }

      if (focusedData) {
        focusedData.steps.forEach((st, idx) => {
          const isLiveThis = !!(liveTransit && liveTransit.stepIdx === idx);
          if (st.kind === "transfer") {
            const pt0 = st.leg && st.leg.pts && st.leg.pts[0];
            if (pt0 && typeof pt0.lat === "number") {
              L.circleMarker([pt0.lat, pt0.lng], {
                radius: isLiveThis ? 11 : 8,
                color: st.fromColor || st.color,
                weight: 3.5,
                fillColor: "#ffffff",
                fillOpacity: 1,
                interactive: false
              }).addTo(leafletRouteLayer);
              L.circleMarker([pt0.lat, pt0.lng], {
                radius: isLiveThis ? 5.5 : 4,
                color: st.toColor || "#0f172a",
                weight: 2.5,
                fillColor: "#ffffff",
                fillOpacity: 1,
                interactive: false
              }).addTo(leafletRouteLayer);
            }
            return;
          }
          const dim = !!(liveTransit && liveTransit.enhanced === "subway" && !isLiveThis && !(liveTransit.isTransferStop && (st.lineId === liveTransit.step.fromLineId || st.lineId === liveTransit.step.toLineId)));
          // 표준: 시내버스 전체 노선(점선) · 정류장은 실제 시내버스 탑승~하차 구간에서만 출력
          if (st.kind === "bus" && isLiveThis && liveTransit && liveTransit.enhanced === "bus" && st.fullRouteLeg) {
            const fullLL = st.fullRouteLeg.pts.map((p) => [p.lat, p.lng]);
            if (fullLL.length >= 2) {
              L.polyline(fullLL, { color: "#ffffff", weight: 5.8, opacity: 0.82, interactive: false }).addTo(leafletRouteLayer);
              L.polyline(fullLL, { color: st.color, weight: 3.8, dashArray: "8 5", opacity: 0.92, className: "cg-leaflet-bus-full", interactive: false }).addTo(leafletRouteLayer);
            }
            const stopsToMark = Array.isArray(st.fullRouteStopMarkers) && st.fullRouteStopMarkers.length
              ? st.fullRouteStopMarkers
              : (Array.isArray(st.stopMarkers) ? st.stopMarkers : []);
            for (const sp of stopsToMark) {
              if (typeof sp.lat !== "number" || typeof sp.lng !== "number") continue;
              L.circleMarker([sp.lat, sp.lng], {
                radius: 3.2,
                color: st.color,
                weight: 1.8,
                fillColor: "#ffffff",
                fillOpacity: 1,
                interactive: false
              }).addTo(leafletRouteLayer);
            }
          }
          const latlngs = st.leg.pts.map((p) => [p.lat, p.lng]);
          if (latlngs.length < 2) return;
          const dash = st.kind === "walk" ? "2 6" : st.kind === "taxi" ? "8 4" : st.kind === "plane" ? "8 6" : undefined;
          L.polyline(latlngs, { color: "#ffffff", weight: 7, opacity: dim ? 0.3 : 0.92, interactive: false }).addTo(leafletRouteLayer);
          L.polyline(latlngs, { color: st.color, weight: isLiveThis ? 5.6 : 4.2, dashArray: dash, opacity: dim ? 0.3 : 0.98, interactive: false }).addTo(leafletRouteLayer);
          if (st.label && !dim && !(isLiveThis && liveTransit && liveTransit.liveLabel)) {
            const mid = latlngs[Math.floor(latlngs.length / 2)];
            const badgeIcon = L.divIcon({
              className: "cg-map-route-badge-l",
              html: `<span style="--badge-color:${st.color}"><i></i>${escHtml(st.label)}</span>`,
              iconSize: [0, 0],
              iconAnchor: [0, 0]
            });
            L.marker(mid, { icon: badgeIcon, interactive: true, keyboard: false })
              .on("click", () => jumpToFocusedStep(idx))
              .addTo(leafletRouteLayer);
          }
        });
      } else {
        routeLegs.forEach((leg, idx) => {
          const parts = buildLegRenderParts(idx);
          parts.forEach((part) => {
            const latlngs = part.leg.pts.map((p) => [p.lat, p.lng]);
            if (latlngs.length < 2) return;
            L.polyline(latlngs, { color: "#ffffff", weight: part.isMain ? 6.5 : 5.5, opacity: 0.9, interactive: false }).addTo(leafletRouteLayer);
            L.polyline(latlngs, {
              color: part.color,
              weight: part.isMain ? 4 : 3.2,
              dashArray: part.dash || undefined,
              opacity: 0.96,
              interactive: false
            }).addTo(leafletRouteLayer);
            if (state.showMoves && part.label) {
              const mid = latlngs[Math.floor(latlngs.length / 2)];
              const badgeIcon = L.divIcon({
                className: "cg-map-route-badge-l",
                html: `<span style="--badge-color:${part.color}"><i></i>${escHtml(part.label)}</span>`,
                iconSize: [0, 0],
                iconAnchor: [0, 0]
              });
              L.marker(mid, { icon: badgeIcon, interactive: true, keyboard: false })
                .on("click", () => {
                  const a = ROUTE_STOPS[idx];
                  const b = ROUTE_STOPS[idx + 1];
                  if (a && b && b.move && b.move.by) focusMoveOnMap(a, b, null, false);
                  else if (a && b) openTransportPopover(b.id, "to");
                  else if (a) openTransportPopover(a.id);
                })
                .addTo(leafletRouteLayer);
            }
          });
        });
      }

      updateLeafletSimFrame(focusedData, liveTransit);
      syncLeafletMyLoc();
    }

    function syncLeafletMyLoc() {
      if (!leafletMap || !window.L) return;
      const L = window.L;
      if (leafletMyLocLayer) {
        leafletMyLocLayer.clearLayers();
      } else {
        leafletMyLocLayer = L.layerGroup().addTo(leafletMap);
      }
      if (!state.myLoc) return;
      const { lat, lng, accuracy } = state.myLoc;
      if (accuracy && accuracy > 10) {
        L.circle([lat, lng], {
          radius: Math.min(accuracy, 2000),
          color: "#2563eb",
          fillColor: "#3b82f6",
          fillOpacity: 0.14,
          weight: 1,
          interactive: false
        }).addTo(leafletMyLocLayer);
      }
      L.circleMarker([lat, lng], {
        radius: 7,
        color: "#ffffff",
        weight: 2.5,
        fillColor: "#2563eb",
        fillOpacity: 1
      }).bindTooltip("내 위치", { direction: "top" }).addTo(leafletMyLocLayer);
    }

    function syncLocateBtn() {
      if (!locateBtn) return;
      const on = !!state.myLoc;
      locateBtn.disabled = !!state.locating;
      locateBtn.setAttribute("aria-pressed", String(on));
      locateBtn.classList.toggle("is-on", on);
      const label = state.locating ? "내 위치 확인 중..." : on ? "내 위치 끄기" : "내 위치 보기";
      locateBtn.title = label;
      locateBtn.setAttribute("aria-label", label);
    }

    function stopMyLocationWatch() {
      if (myLocWatchId != null && navigator.geolocation && typeof navigator.geolocation.clearWatch === "function") {
        try { navigator.geolocation.clearWatch(myLocWatchId); } catch (_) { /* ignore */ }
      }
      myLocWatchId = null;
    }

    function toggleMyLocation() {
      if (state.locating && myLocWatchId == null) return;
      if (state.myLoc || myLocWatchId != null) {
        stopMyLocationWatch();
        state.locating = false;
        state.myLoc = null;
        state.followMyLoc = false;
        syncLocateBtn();
        syncLeafletMyLoc();
        if (state.layer === "admin") renderSvg();
        else drawLeafletRoute();
        flashByosMsg("실시간 위치 추적을 껐습니다");
        return;
      }
      if (!navigator.geolocation) {
        flashByosMsg("이 브라우저는 위치 정보를 지원하지 않습니다");
        return;
      }
      state.locating = true;
      state.followMyLoc = true;
      syncLocateBtn();
      let firstFix = true;

      const onPos = (pos) => {
        if (destroyed) return;
        state.locating = false;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = pos.coords.accuracy || 0;
        state.myLoc = { lat, lng, accuracy };
        syncLocateBtn();
        if (state.layer === "satellite" && leafletMap) {
          drawLeafletRoute();
          if (firstFix || state.followMyLoc) {
            leafletMap.setView([lat, lng], Math.max(leafletMap.getZoom(), 14), { animate: !firstFix });
          }
        } else {
          if (firstFix || state.followMyLoc) {
            const [mx, my] = project(lng, lat);
            state.zoom = Math.max(state.zoom, 2.4);
            state.panX = SVG_W / 2 - mx;
            state.panY = SVG_H / 2 - my;
          }
          renderSvg();
        }
        if (firstFix) {
          firstFix = false;
          flashByosMsg("실시간 위치 추적을 시작했습니다");
        }
      };

      const onErr = (err) => {
        if (destroyed) return;
        stopMyLocationWatch();
        state.locating = false;
        state.followMyLoc = false;
        syncLocateBtn();
        flashByosMsg(
          err && err.code === 1
            ? "위치 권한이 거부되었습니다. 브라우저 설정에서 허용해 주세요."
            : "현재 위치를 가져오지 못했습니다."
        );
      };

      const geoOpts = { enableHighAccuracy: true, timeout: 10000, maximumAge: 5000 };
      if (typeof navigator.geolocation.watchPosition === "function") {
        myLocWatchId = navigator.geolocation.watchPosition(onPos, onErr, geoOpts);
      } else {
        navigator.geolocation.getCurrentPosition(onPos, onErr, geoOpts);
      }
    }

    function syncLeafletMarkers(recenter = false) {
      if (!leafletMap || !window.L) return;
      const L = window.L;
      leafletMarkers.forEach((mk) => mk.remove());
      leafletMarkers.clear();
      const focusedData = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
      const pinList = focusedData
        ? [
            { ...focusedData.fromStop, labelBadge: "출발", cls: " is-start" },
            { ...focusedData.toStop, labelBadge: "도착", cls: " is-end" }
          ]
        : ROUTE_STOPS.map((s) => ({ ...s, labelBadge: String(s.order), cls: "" }));
      pinList.forEach((s) => {
        const divIcon = L.divIcon({
          className: `cg-map-pin-icon${s.cls}`,
          html: `<span>${s.labelBadge}</span>`,
          iconSize: [26, 26],
          iconAnchor: [13, 13]
        });
        const mk = L.marker([s.lat, s.lng], { icon: divIcon }).addTo(leafletMap)
          .bindPopup(`<strong>${s.labelBadge}. ${s.name}</strong><br>${s.note || ""}`);
        mk.on("click", () => selectStop(s.id));
        leafletMarkers.set(s.id, mk);
      });
      drawLeafletRoute();
      if (recenter) {
        const view = currentGeoView();
        leafletMap.setView([view.lat, view.lng], view.leafletZoom, { animate: false });
      }
    }

    let pinPulseTimer = null;
    let pinPulseSeq = 0;

    function triggerPinPulse(stopId) {
      if (pinPulseTimer) { clearTimeout(pinPulseTimer); pinPulseTimer = null; }
      pinPulseSeq += 1;
      state.highlightPin = { id: stopId, seq: pinPulseSeq };
      // Leaflet 마커 2회 확장 펄스 클래스 부여
      if (state.layer === "satellite" && leafletMarkers.has(stopId)) {
        const mk = leafletMarkers.get(stopId);
        const el = mk && mk.getElement ? mk.getElement() : null;
        if (el) {
          el.classList.remove("is-pulsing");
          void el.offsetWidth;
          el.classList.add("is-pulsing");
        }
      }
      pinPulseTimer = setTimeout(() => {
        if (state.highlightPin && state.highlightPin.seq === pinPulseSeq) {
          state.highlightPin = null;
          if (state.layer === "admin") renderSvg();
        }
        if (leafletMarkers.has(stopId)) {
          const mk = leafletMarkers.get(stopId);
          const el = mk && mk.getElement ? mk.getElement() : null;
          if (el) el.classList.remove("is-pulsing");
        }
      }, 1500);
    }

    function selectStop(id, opts = {}) {
      // 표준(map-entry-select-day-all-toggle-pulse):
      // 1) 이동 집중(상세 경로) 표시 중 다른 일정을 선택하면 먼저 전체 경로로 자동 복귀
      if (state.focusedMove) {
        state.focusedMove = null;
        state.focusedStepIdx = -1;
        syncFocusPill();
        if (state.layer === "satellite") syncLeafletMarkers(false);
      }
      const prevStopObj = ROUTE_STOPS.find((s) => s.id === state.selectedId);
      const isRepeat = state.selectedId === id;
      state.selectedId = id;
      // 2) 최초 선택 시 해당 날짜 전체 경로('day'), 동일 위치 반복 선택 시 'day' ↔ 'all' 토글
      state.focusBounds = isRepeat ? (state.focusBounds === "day" ? "all" : "day") : "day";
      const stop = ROUTE_STOPS.find((s) => s.id === id);
      triggerPinPulse(id);
      renderNotes();

      // 표준(map-route-badge-day-scroll-and-stay-zoom-exclude):
      // 지도 < / > 또는 재생으로 다른 날로 전환되면 타임라인의 해당 일자 줄로 자동 스크롤
      if (opts.scrollOnDayChange && stop && (!prevStopObj || prevStopObj.day !== stop.day)) {
        const dayRow = notesList.querySelector(`.tl-date-row[data-day-group="${stop.day}"]`);
        if (dayRow && typeof dayRow.scrollIntoView === "function") {
          dayRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      }

      // 표준(map-route-badge-day-scroll-and-stay-zoom-exclude):
      // 당일 경로 확대 시 숙소 출·도착 경로를 제외해 관광 일정이 의미 있게 확대되도록 함(숙소 자체 선택은 예외)
      let targetStops;
      if (state.focusBounds === "day" && stop) {
        const dayStops = ROUTE_STOPS.filter((s) => s.day === stop.day);
        const nonStay = stop.stay ? dayStops : dayStops.filter((s) => !s.stay);
        targetStops = nonStay.length >= 2 ? nonStay : dayStops;
      } else {
        targetStops = ROUTE_STOPS;
      }
      const pts = (targetStops.length ? targetStops : (stop ? [stop] : []))
        .map((s) => ({ lat: s.lat, lng: s.lng }));

      if (state.layer === "admin") {
        if (pts.length >= 2) {
          const cam = computeCameraForLatLngs(pts, { marginX: 0.72, marginY: 0.64, yBiasPx: 18 });
          if (cam) {
            state.zoom = cam.zoom;
            state.panX = cam.panX;
            state.panY = cam.panY;
          }
        } else if (stop) {
          const [tx, ty] = project(stop.lng, stop.lat);
          state.panX = SVG_W / 2 - tx;
          state.panY = SVG_H / 2 - ty;
        }
        renderSvg();
      } else if (leafletMap && window.L) {
        if (pts.length >= 2) {
          const bounds = window.L.latLngBounds(pts.map((p) => [p.lat, p.lng]));
          leafletMap.flyToBounds(bounds, { padding: [52, 52], maxZoom: 15, duration: 0.55 });
        } else if (stop) {
          leafletMap.panTo([stop.lat, stop.lng], { animate: true });
        }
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
        setMapLoading(true, "위성지도를 불러오는 중...");
        try {
          const L = await loadLeaflet();
          if (destroyed) return;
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
            leafletTileLayer = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", {
              maxZoom: 18
            }).addTo(leafletMap);
            syncLeafletMarkers(false);
            setLocked(state.locked);
            let satDone = false;
            const finishSatLoad = () => {
              if (satDone) return;
              satDone = true;
              setMapLoading(false);
            };
            leafletTileLayer.once("load", finishSatLoad);
            setTimeout(finishSatLoad, 2000);
          } else {
            syncLeafletMarkers(false);
            leafletMap.invalidateSize({ animate: false });
            leafletMap.setView([view.lat, view.lng], view.leafletZoom, { animate: false });
            setMapLoading(false);
          }
        } catch (err) {
          console.warn("[MapDemo] 위성지도 불러오기 실패:", err);
          const Header = window.SiteModules && window.SiteModules.Header;
          if (Header && Header.toast) Header.toast("위성지도를 불러오지 못했습니다 — 통신 상태를 확인하세요");
          state.layer = "admin";
          svg.hidden = false;
          apiEl.hidden = true;
          setMapLoading(false);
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
      if (state.focusedMove) return { start: 0, end: 1 };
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
      const desiredIcon = state.playing ? "pause" : "play";
      playBtn.setAttribute("aria-pressed", String(state.playing));
      if (playBtn.dataset.iconState !== desiredIcon) {
        playBtn.dataset.iconState = desiredIcon;
        playBtn.innerHTML = icon(desiredIcon);
      }
      playBtn.title = state.playing ? "재생 중지" : "경로 재생";
      playBtn.setAttribute("aria-label", playBtn.title);
      if (simPlayBtn && simPlayBtn.dataset.iconState !== desiredIcon) {
        simPlayBtn.dataset.iconState = desiredIcon;
        simPlayBtn.innerHTML = icon(desiredIcon, "ico-sm");
        simPlayBtn.title = state.playing ? "일시정지" : "구간 시뮬레이션 재생";
        simPlayBtn.setAttribute("aria-label", simPlayBtn.title);
        simPlayBtn.setAttribute("aria-pressed", String(state.playing));
      }
      if (!state.playing) {
        if (!destroyed) {
          if (state.layer === "satellite" && leafletMap) drawLeafletRoute();
          else renderSvg();
        }
        return;
      }

      const range = playRange();
      const initFocusedData = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
      // 표준(map-play-single-segment-step): 플레이 버튼은 한 번에 1구간(다음 1개 거점 또는 세부 이동 구간)씩만 진행하고 정지한다
      let playTargetEnd = range.end;
      if (initFocusedData && initFocusedData.steps.length) {
        if (restart || state.progress < range.start || state.progress >= range.end - 0.001) {
          state.progress = range.start;
          lastSimStepIdx = -1;
        }
        let stepIdx = initFocusedData.steps.findIndex((s) => state.progress < s.simFrac1 - 0.002);
        if (stepIdx < 0) {
          state.progress = range.start;
          lastSimStepIdx = -1;
          stepIdx = 0;
        }
        playTargetEnd = Math.min(range.end, initFocusedData.steps[stepIdx].simFrac1);
      } else {
        const selIdx = ROUTE_STOPS.findIndex((s) => s.id === state.selectedId);
        let baseIdx = selIdx >= range.start && selIdx < range.end ? selIdx : range.start;
        if (restart) baseIdx = range.start;
        // 이미 현재 구간 진행 중간에 일시정지했다면 그 자리에서 이어가고, 아니면 현재 선택 거점에서 시작
        if (restart || state.progress < baseIdx || state.progress >= Math.min(range.end, baseIdx + 1) - 0.001) {
          state.progress = baseIdx;
        }
        playTargetEnd = Math.min(range.end, Math.floor(state.progress + 0.0001) + 1);
      }
      lastTs = null;
      const renderActiveFrame = (focusedData) => {
        if (state.layer === "satellite" && leafletMap && window.L) {
          const lt = resolveLiveTransit(focusedData);
          updateLeafletSimFrame(focusedData, lt);
        } else {
          renderSvg();
        }
      };
      const step = (now) => {
        if (!state.playing || destroyed) return;
        const dt = lastTs === null ? 0 : Math.max(0, Math.min(0.1, (now - lastTs) / 1000));
        lastTs = now;
        const curRange = playRange();
        const focusedData = state.focusedMove ? buildFocusedMoveData(state.focusedMove) : null;
        if (!isScrubbingSim) {
          const speed = focusedData && focusedData.totalSimSec > 0
            ? (1 / focusedData.totalSimSec)
            : (state.focusedMove ? 0.08 : 0.65);
          state.progress = Math.max(curRange.start, state.progress + dt * speed);
        }
        const stopBoundary = Math.min(curRange.end, playTargetEnd);
        if (state.progress >= stopBoundary - 1e-5) {
          // 표준(map-play-single-segment-step): 1구간 도착 시 자동 정지
          state.progress = stopBoundary;
          if (!state.focusedMove) {
            const prevStopObj = ROUTE_STOPS.find((s) => s.id === state.selectedId);
            const arrivedIdx = Math.min(ROUTE_STOPS.length - 1, Math.round(stopBoundary));
            const arrivedStop = ROUTE_STOPS[arrivedIdx];
            if (arrivedStop) {
              state.selectedId = arrivedStop.id;
              if (state.layer === "satellite" && leafletMap) {
                leafletMap.panTo([arrivedStop.lat, arrivedStop.lng], { animate: true });
              }
              if (prevStopObj && prevStopObj.day !== arrivedStop.day) {
                const dayRow = notesList.querySelector(`.tl-date-row[data-day-group="${arrivedStop.day}"]`);
                if (dayRow && typeof dayRow.scrollIntoView === "function") {
                  dayRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
                }
              }
            }
            renderNotes();
          } else if (stopBoundary >= curRange.end - 1e-5) {
            lastSimStepIdx = -1;
          }
          setPlaying(false);
          return;
        }
        if (focusedData && focusedData.steps.length) {
          let curIdx = focusedData.steps.findIndex((s) => state.progress <= s.simFrac1 + 1e-6);
          if (curIdx < 0) curIdx = focusedData.steps.length - 1;
          if (curIdx !== lastSimStepIdx) {
            lastSimStepIdx = curIdx;
            state.focusedStepIdx = curIdx;
            if (state.layer === "satellite" && leafletMap && window.L) {
              flyLeafletToStep(focusedData.steps[curIdx], focusedData, 0.55);
            } else {
              simCameraTarget = computeStepCamera(focusedData.steps[curIdx], focusedData);
            }
          }
          if (state.layer === "admin" && simCameraTarget && !dragStart && !pinchStart) {
            const lerp = Math.min(1, dt * 6.5);
            state.zoom += (simCameraTarget.zoom - state.zoom) * lerp;
            state.panX += (simCameraTarget.panX - state.panX) * lerp;
            state.panY += (simCameraTarget.panY - state.panY) * lerp;
          }
        } else if (!state.focusedMove) {
          const stopIdx = Math.min(ROUTE_STOPS.length - 1, Math.floor(state.progress + 0.0001));
          const stop = ROUTE_STOPS[stopIdx];
          if (stop && stop.id !== state.selectedId) {
            state.selectedId = stop.id;
            renderNotes();
            if (state.layer === "satellite" && leafletMap) {
              leafletMap.panTo([stop.lat, stop.lng], { animate: true });
            }
          }
        }
        renderActiveFrame(focusedData);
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
      const badge = e.target.closest("[data-open-move-leg]");
      if (badge) {
        const legIdx = Number(badge.dataset.openMoveLeg);
        const fromSt = ROUTE_STOPS[legIdx];
        const toSt = ROUTE_STOPS[legIdx + 1];
        // 표준: 지도에서 교통 인터페이스를 누르면 선택(집중)된 상태가 되고, 상세 서랍은 「상세」 버튼을 눌렀을 때 연다
        if (fromSt && toSt && toSt.move && toSt.move.by) focusMoveOnMap(fromSt, toSt, null, false);
        else if (fromSt && toSt) {
          setFocusedMove({ legIdx: Math.max(0, legIdx), fromId: fromSt.id, toId: toSt.id, draftMove: null }, true);
          openTransportPopover(fromSt.id);
        } else if (fromSt) openTransportPopover(fromSt.id);
        return;
      }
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
      simCameraTarget = null;
      state.followMyLoc = false;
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

    // 리모컨 버튼 (표준 순서: 잠금 · 크게보기 · hr · 초기화 · 내 위치 · 레이어 · 설정 · hr · 재생)
    lockBtn.addEventListener("click", () => setLocked(!state.locked));
    container.querySelector("#map-unlock-quick").addEventListener("click", () => setLocked(false));
    if (locateBtn) locateBtn.addEventListener("click", toggleMyLocation);

    fullBtn.addEventListener("click", () => {
      state.fullscreen = !state.fullscreen;
      card.classList.toggle("is-fullscreen", state.fullscreen);
      fullBtn.setAttribute("aria-pressed", String(state.fullscreen));
      fullBtn.innerHTML = icon(state.fullscreen ? "minimize" : "maximize");
      fullBtn.title = state.fullscreen ? "원래 크기로" : "크게보기";
      fullBtn.setAttribute("aria-label", fullBtn.title);
      applyLayout();
    });

    if (focusDetailBtn) {
      focusDetailBtn.addEventListener("click", () => {
        if (!state.focusedMove) return;
        const fromSt = ROUTE_STOPS.find((s) => s.id === state.focusedMove.fromId) || ROUTE_STOPS[state.focusedMove.legIdx];
        const toSt = ROUTE_STOPS.find((s) => s.id === state.focusedMove.toId) || ROUTE_STOPS[state.focusedMove.legIdx + 1];
        if (fromSt && toSt && toSt.move && toSt.move.by) openMoveDetailSheet(fromSt, toSt);
      });
    }
    if (focusExitBtn) focusExitBtn.addEventListener("click", exitFocusedMove);

    container.querySelector("#map-btn-reset").addEventListener("click", () => {
      state.focusedMove = null;
      state.focusedStepIdx = -1;
      lastSimStepIdx = -1;
      simCameraTarget = null;
      syncFocusPill();
      renderTitlebar();
      renderLegend(null, null);
      state.zoom = 1;
      state.panX = 0;
      state.panY = 0;
      state.progress = 0;
      state.openSettings = false;
      syncPopUI();
      setPlaying(false);
      if (state.layer === "satellite" && leafletMap) {
        syncLeafletMarkers(true);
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
      // 표준: 위성지도·행정구역도 어느 레이어든 현재 레이어를 유지한 채 바로 재생한다
      setPlaying(true, false);
    });

    tbPrevBtn.addEventListener("click", () => {
      if (state.focusedMove) {
        const nextIdx = state.focusedMove.legIdx - 1;
        if (nextIdx >= 0 && ROUTE_STOPS[nextIdx] && ROUTE_STOPS[nextIdx + 1]) {
          setFocusedMove({ legIdx: nextIdx, fromId: ROUTE_STOPS[nextIdx].id, toId: ROUTE_STOPS[nextIdx + 1].id, draftMove: null }, true);
        }
        return;
      }
      const idx = ROUTE_STOPS.findIndex((s) => s.id === state.selectedId);
      if (idx > 0) selectStop(ROUTE_STOPS[idx - 1].id, { scrollOnDayChange: true });
    });
    tbNextBtn.addEventListener("click", () => {
      if (state.focusedMove) {
        const nextIdx = state.focusedMove.legIdx + 1;
        if (nextIdx >= 0 && nextIdx < ROUTE_STOPS.length - 1 && ROUTE_STOPS[nextIdx] && ROUTE_STOPS[nextIdx + 1]) {
          setFocusedMove({ legIdx: nextIdx, fromId: ROUTE_STOPS[nextIdx].id, toId: ROUTE_STOPS[nextIdx + 1].id, draftMove: null }, true);
        }
        return;
      }
      const idx = ROUTE_STOPS.findIndex((s) => s.id === state.selectedId);
      if (idx >= 0 && idx < ROUTE_STOPS.length - 1) selectStop(ROUTE_STOPS[idx + 1].id, { scrollOnDayChange: true });
    });

    if (simPlayBtn) {
      simPlayBtn.addEventListener("click", () => {
        if (state.playing) setPlaying(false);
        else setPlaying(true, false);
      });
    }
    if (simPrevBtn) {
      simPrevBtn.addEventListener("click", stepFocusedPrev);
    }
    if (simNextBtn) {
      simNextBtn.addEventListener("click", stepFocusedNext);
    }
    if (simTrackEl) {
      simTrackEl.addEventListener("click", (e) => {
        const seg = e.target.closest("[data-sim-step]");
        if (!seg) return;
        jumpToFocusedStep(Number(seg.dataset.simStep));
      });
    }
    if (simRangeEl) {
      const startScrub = () => { isScrubbingSim = true; };
      const endScrub = () => {
        if (!isScrubbingSim) return;
        isScrubbingSim = false;
        if (state.playing) lastTs = performance.now();
      };
      endScrubHandler = endScrub;
      simRangeEl.addEventListener("pointerdown", startScrub);
      simRangeEl.addEventListener("mousedown", startScrub);
      simRangeEl.addEventListener("touchstart", startScrub, { passive: true });
      simRangeEl.addEventListener("change", endScrub);
      window.addEventListener("pointerup", endScrub);
      window.addEventListener("pointercancel", endScrub);
      window.addEventListener("mouseup", endScrub);
      window.addEventListener("touchend", endScrub);
      simRangeEl.addEventListener("input", () => {
        if (!state.focusedMove) return;
        // 재생 중이든 일시정지 중이든 드래그한 value를 즉시 애니메이션 위치·카메라·레이어에 반영한다
        state.progress = Math.max(0.0005, Math.min(0.9995, Number(simRangeEl.value) / 1000));
        if (state.playing) lastTs = performance.now();
        const fd = buildFocusedMoveData(state.focusedMove);
        if (fd && fd.steps.length) {
          let curIdx = fd.steps.findIndex((s) => state.progress <= s.simFrac1 + 1e-6);
          if (curIdx < 0) curIdx = fd.steps.length - 1;
          if (curIdx !== lastSimStepIdx) {
            lastSimStepIdx = curIdx;
            state.focusedStepIdx = curIdx;
            if (state.layer === "satellite" && leafletMap && window.L) {
              flyLeafletToStep(fd.steps[curIdx], fd, 0.25);
            } else {
              const cam = computeStepCamera(fd.steps[curIdx], fd);
              if (cam) {
                simCameraTarget = cam;
                state.zoom = cam.zoom;
                state.panX = cam.panX;
                state.panY = cam.panY;
              }
            }
          }
        }
        if (state.layer === "satellite" && leafletMap) {
          const lt = resolveLiveTransit(fd);
          updateLeafletSimFrame(fd, lt);
        } else {
          renderSvg();
        }
      });
    }

    legendEl.addEventListener("click", (e) => {
      const stepBtn = e.target.closest("[data-legend-step]");
      if (stepBtn && state.focusedMove) {
        jumpToFocusedStep(Number(stepBtn.dataset.legendStep));
        return;
      }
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
            <a class="cg-bs-icon-btn" href="${externalMapUrl(stop, byosMeta.country)}" target="_blank" rel="noopener noreferrer" title="지도 앱으로 열기" aria-label="숙소를 지도 앱으로 열기">${icon("pin")}</a>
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

    // ---------- 대안 시나리오 서랍 (표준: byos-plan-details-and-alternatives · Plan B, C, D…) ----------
    let scenarioSheetEl = null;
    let scenarioSheetBackdrop = null;

    function closeScenarioSheet() {
      if (scenarioSheetEl) { scenarioSheetEl.remove(); scenarioSheetEl = null; }
      if (scenarioSheetBackdrop) { scenarioSheetBackdrop.remove(); scenarioSheetBackdrop = null; }
    }

    function openScenarioSheet(stop) {
      if (!stop) return;
      closeScenarioSheet();
      closeEntryDetailSheet();
      closeTransportPopover();

      const backdrop = document.createElement("div");
      backdrop.className = "cg-bs-backdrop";
      backdrop.addEventListener("click", closeScenarioSheet);

      const sheet = document.createElement("div");
      sheet.className = "cg-bs-sheet cg-sc-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-label", `${stop.name} 대안 시나리오`);

      function renderScenarios() {
        const alts = Array.isArray(stop.alternatives) ? stop.alternatives : [];
        const altRows = alts.map((alt, i) => {
          const letter = String.fromCharCode(66 + i);
          return `
            <li class="cg-sc-item">
              <div class="cg-sc-main">
                <span class="cg-sc-tag">Plan ${letter}</span>
                <strong>${escHtml(alt.name || "이름 없음")}</strong>
                ${alt.place || alt.memo ? `<span class="cg-sc-sub">${escHtml(alt.place || alt.memo)}</span>` : ""}
              </div>
              ${!state.isReadOnlyShare ? `
                <div class="cg-sc-btns">
                  <button type="button" class="pill-btn" data-sc-promote="${i}">Plan A로 확정</button>
                  <button type="button" class="pill-btn is-danger" data-sc-del="${i}">삭제</button>
                </div>
              ` : ""}
            </li>
          `;
        }).join("");

        sheet.innerHTML = `
          <div class="cg-bs-head">
            <h3 class="cg-bs-title">대안 시나리오 · ${escHtml(stop.name)}</h3>
            <button type="button" class="cg-bs-circle-btn" data-sc-close title="닫기" aria-label="닫기">${icon("x")}</button>
          </div>
          <div class="cg-bs-body">
            <ul class="cg-sc-list">
              <li class="cg-sc-item is-current">
                <div class="cg-sc-main">
                  <span class="cg-sc-tag is-a">Plan A</span>
                  <strong>${escHtml(stop.name)}</strong>
                  ${stop.region ? `<span class="cg-sc-sub">${escHtml(stop.region)}</span>` : ""}
                </div>
              </li>
              ${altRows || `<li class="cg-sc-empty">등록된 대안 후보지(Plan B)가 없습니다.</li>`}
            </ul>
            ${!state.isReadOnlyShare ? `
              <form class="cg-sc-add-form" data-sc-add-form>
                <input type="text" name="name" placeholder="새 대안 후보지 이름" required>
                <input type="text" name="place" placeholder="주소 · 메모 (선택)">
                <button type="submit" class="pill-btn is-primary">Plan ${String.fromCharCode(66 + alts.length)} 추가</button>
              </form>
            ` : ""}
          </div>
        `;
      }

      renderScenarios();

      sheet.addEventListener("click", (e) => {
        if (e.target.closest("[data-sc-close]")) { closeScenarioSheet(); return; }
        const delBtn = e.target.closest("[data-sc-del]");
        if (delBtn && Array.isArray(stop.alternatives)) {
          stop.alternatives.splice(Number(delBtn.dataset.scDel), 1);
          byosMeta.rev = (byosMeta.rev || 1) + 1;
          persistCurrentPlan();
          renderNotes();
          renderScenarios();
          return;
        }
        const promBtn = e.target.closest("[data-sc-promote]");
        if (promBtn && Array.isArray(stop.alternatives)) {
          const idx = Number(promBtn.dataset.scPromote);
          const picked = stop.alternatives[idx];
          if (picked) {
            const prevA = { id: `alt-${Date.now()}`, name: stop.name, place: stop.region || "", memo: stop.note || "", lat: stop.lat, lng: stop.lng };
            stop.name = picked.name || stop.name;
            if (picked.place) stop.region = picked.place;
            if (picked.memo !== undefined) stop.note = picked.memo;
            if (typeof picked.lat === "number" && typeof picked.lng === "number") {
              stop.lat = picked.lat;
              stop.lng = picked.lng;
            }
            stop.alternatives.splice(idx, 1, prevA);
            const pStop = projectedStops.find((ps) => ps.id === stop.id);
            if (pStop) pStop.name = stop.name;
            byosMeta.rev = (byosMeta.rev || 1) + 1;
            persistCurrentPlan();
            renderNotes();
            if (state.layer === "admin") renderSvg();
            else syncLeafletMarkers(false);
            renderScenarios();
            flashByosMsg(`Plan A 확정: ${stop.name}`);
          }
        }
      });

      sheet.addEventListener("submit", (e) => {
        const form = e.target.closest("[data-sc-add-form]");
        if (!form) return;
        e.preventDefault();
        const fd = new FormData(form);
        const name = String(fd.get("name") || "").trim();
        const place = String(fd.get("place") || "").trim();
        if (!name) return;
        if (!Array.isArray(stop.alternatives)) stop.alternatives = [];
        stop.alternatives.push({ id: `alt-${Date.now()}`, name, place, lat: stop.lat, lng: stop.lng });
        byosMeta.rev = (byosMeta.rev || 1) + 1;
        persistCurrentPlan();
        renderNotes();
        renderScenarios();
      });

      document.body.append(backdrop, sheet);
      scenarioSheetBackdrop = backdrop;
      scenarioSheetEl = sheet;
    }

    // ---------- 일정 상세 · 편집 통합 하단 서랍 (표준: timeline-bottomsheet-unified-edit-and-transit) ----------
    let entrySheetEl = null;
    let entrySheetBackdrop = null;

    function closeEntryDetailSheet() {
      if (entrySheetEl) { entrySheetEl.remove(); entrySheetEl = null; }
      if (entrySheetBackdrop) { entrySheetBackdrop.remove(); entrySheetBackdrop = null; }
    }

    function openEntryDetailSheet(stop) {
      if (!stop) return;
      if (stop.stay && !state.editMode) {
        openStaySheet(stop);
        return;
      }
      closeEntryDetailSheet();
      closeStaySheet();
      closeMoveDetailSheet();
      closeTransportPopover();

      const stopIdx = ROUTE_STOPS.findIndex((s) => s.id === stop.id);
      const prevStop = stopIdx > 0 ? ROUTE_STOPS[stopIdx - 1] : null;
      const nextStop = stopIdx >= 0 && stopIdx < ROUTE_STOPS.length - 1 ? ROUTE_STOPS[stopIdx + 1] : null;
      // 표준(map-title-move-more-and-existing-transit-edit): 이미 교통편이 입력된 방향은 ↑/↓ 교통편 버튼 숨김
      const hasUpMove = Boolean(stop.move && stop.move.by);
      const hasDownMove = Boolean(nextStop && nextStop.move && nextStop.move.by);
      const showUpBtn = !state.isReadOnlyShare && Boolean(prevStop) && !hasUpMove;
      const showDownBtn = !state.isReadOnlyShare && Boolean(nextStop) && !hasDownMove;

      const backdrop = document.createElement("div");
      backdrop.className = "cg-bs-backdrop";
      backdrop.addEventListener("click", closeEntryDetailSheet);

      const sheet = document.createElement("div");
      sheet.className = "cg-bs-sheet cg-entry-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-label", `${stop.name} 상세 정보`);

      let editing = false;

      function renderSheet() {
        const d = stop.details || {};
        const shortTime = (stop.time || "").replace(/^\d+일차\s*/, "");
        if (editing) {
          sheet.innerHTML = `
            <div class="cg-bs-head">
              <h3 class="cg-bs-title">일정 편집</h3>
              <div class="cg-entry-head-actions">
                <button type="button" class="pill-btn is-primary" data-entry-save>적용</button>
                <button type="button" class="pill-btn" data-entry-cancel>취소</button>
              </div>
            </div>
            <form class="cg-bs-body cg-entry-form" data-entry-edit-form>
              <label class="cg-ef-field"><span>제목 *</span><input type="text" name="name" value="${escHtml(stop.name)}" required></label>
              <label class="cg-ef-field"><span>주소 · 지역</span><input type="text" name="region" value="${escHtml(stop.region || "")}" placeholder="예: 경남 거제시 일운면"></label>
              <label class="cg-ef-field"><span>시각</span><input type="text" name="time" value="${escHtml(shortTime)}" placeholder="09:00"></label>
              <label class="cg-ef-field"><span>전화번호</span><input type="tel" name="phone" value="${escHtml(d.phone || "")}" placeholder="055-000-0000"></label>
              <label class="cg-ef-field"><span>운영시간</span><input type="text" name="hours" value="${escHtml(d.hours || "")}" placeholder="09:00 ~ 18:00"></label>
              <label class="cg-ef-field"><span>휴무일</span><input type="text" name="closed" value="${escHtml(d.closed || "")}" placeholder="매주 월요일"></label>
              <label class="cg-ef-field"><span>메모</span><textarea name="note" rows="3" placeholder="추천 여부 · 메뉴명 · 방문 팁 등">${escHtml(stop.note || "")}</textarea></label>
            </form>
          `;
        } else {
          const rowsHtml = [
            d.phone ? `<div class="cg-ed-item"><dt>전화번호</dt><dd><a href="tel:${escHtml(d.phone.replace(/[^0-9+]/g, ""))}">${escHtml(d.phone)}</a></dd></div>` : "",
            d.hours ? `<div class="cg-ed-item"><dt>운영시간</dt><dd>${escHtml(d.hours)}</dd></div>` : "",
            d.closed ? `<div class="cg-ed-item"><dt>휴무일</dt><dd>${escHtml(d.closed)}</dd></div>` : "",
            stop.note ? `<div class="cg-ed-item"><dt>메모</dt><dd>${escHtml(stop.note)}</dd></div>` : "",
            `<div class="cg-ed-item"><dt>일시</dt><dd>${escHtml(stop.time || `${stop.day}일차`)}</dd></div>`,
            stop.region ? `<div class="cg-ed-item"><dt>주소 · 지역</dt><dd>${escHtml(stop.region)}</dd></div>` : ""
          ].filter(Boolean).join("");

          sheet.innerHTML = `
            <div class="cg-bs-head">
              <h3 class="cg-bs-title">${escHtml(stop.name)}</h3>
              <div class="cg-entry-head-actions">
                ${showUpBtn ? `<button type="button" class="pill-btn cg-entry-tr-btn" data-entry-tr="to" title="이전 일정에서 여기로 오는 교통편 추가">↑ 교통편</button>` : ""}
                ${showDownBtn ? `<button type="button" class="pill-btn cg-entry-tr-btn" data-entry-tr="from" title="여기서 다음 일정으로 가는 교통편 추가">↓ 교통편</button>` : ""}
                <a class="cg-bs-circle-btn" href="${externalMapUrl(stop, byosMeta.country)}" target="_blank" rel="noopener noreferrer" title="외부 지도 앱으로 열기" aria-label="외부 지도 앱으로 열기">${icon("pin")}</a>
                ${!state.isReadOnlyShare ? `<button type="button" class="cg-bs-circle-btn" data-entry-edit title="일정 편집" aria-label="일정 편집">${icon("edit")}</button>` : ""}
                <button type="button" class="cg-bs-circle-btn" data-entry-close title="닫기" aria-label="닫기">${icon("x")}</button>
              </div>
            </div>
            <div class="cg-bs-body">
              <dl class="cg-ed-list">${rowsHtml}</dl>
            </div>
          `;
        }
      }

      renderSheet();

      sheet.addEventListener("click", (e) => {
        if (e.target.closest("[data-entry-close]")) { closeEntryDetailSheet(); return; }
        if (e.target.closest("[data-entry-edit]")) { editing = true; renderSheet(); return; }
        if (e.target.closest("[data-entry-cancel]")) { editing = false; renderSheet(); return; }
        const trBtn = e.target.closest("[data-entry-tr]");
        if (trBtn) {
          const dir = trBtn.dataset.entryTr;
          closeEntryDetailSheet();
          openTransportPopover(stop.id, dir);
          return;
        }
        if (e.target.closest("[data-entry-save]")) {
          const form = sheet.querySelector("[data-entry-edit-form]");
          if (form) {
            const fd = new FormData(form);
            const name = String(fd.get("name") || "").trim();
            const region = String(fd.get("region") || "").trim();
            const time = String(fd.get("time") || "").trim();
            const note = String(fd.get("note") || "").trim();
            const phone = String(fd.get("phone") || "").trim();
            const hours = String(fd.get("hours") || "").trim();
            const closed = String(fd.get("closed") || "").trim();
            if (name) {
              stop.name = name;
              const pStop = projectedStops.find((ps) => ps.id === stop.id);
              if (pStop) pStop.name = name;
            }
            stop.region = region;
            if (time) stop.time = `${stop.day}일차 ${time}`;
            stop.note = note;
            stop.details = { ...(stop.details || {}), phone, hours, closed };
            byosMeta.rev = (byosMeta.rev || 1) + 1;
            persistCurrentPlan();
            renderNotes();
            if (state.layer === "admin") renderSvg();
            else syncLeafletMarkers(false);
          }
          editing = false;
          renderSheet();
        }
      });

      document.body.append(backdrop, sheet);
      entrySheetBackdrop = backdrop;
      entrySheetEl = sheet;
    }

    // ---------- 교통편 선택 · 추천 아래 서랍 (표준: transit-sheet-6modes-and-walk-osrm) ----------
    let transportPopEl = null;
    let transportPopBackdrop = null;
    let transportPopStopId = null;
    let transportSearchSeq = 0;

    function closeTransportPopover() {
      transportSearchSeq++;
      if (transportPopEl) { transportPopEl.remove(); transportPopEl = null; }
      if (transportPopBackdrop) { transportPopBackdrop.remove(); transportPopBackdrop = null; }
      transportPopStopId = null;
    }

    function renderTransitInfoBlock(info, opts) {
      if (!info) return "";
      const compact = !!(opts && opts.compact);
      const editable = !(opts && opts.readOnly);
      const cc = byosMeta.country || "kr";
      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      const modeNames = (Transit && Transit.ACCESS_MODE_LABELS) || { subway: "지하철", bus: "시내버스", taxi: "택시", walk: "도보" };
      const fmtMin = (m) => (Transit && Transit.formatMinutes ? Transit.formatMinutes(m) : `${m}분`);

      const renderStopLine = (roleLabel, st) => {
        if (!st || !st.name) return "";
        const hasPt = typeof st.lat === "number" && typeof st.lng === "number";
        const mapHref = hasPt ? externalMapUrl({ name: st.name, lat: st.lat, lng: st.lng, country: cc }, cc) : "";
        const metaParts = [st.region, st.accessNote].filter(Boolean).join(" · ");
        return `
          <div class="cg-tr-stop-row">
            <span class="cg-tr-stop-badge">${escHtml(roleLabel)}</span>
            <div class="cg-tr-stop-main">
              <strong>${escHtml(st.name)}</strong>
              ${metaParts ? `<span>${escHtml(metaParts)}</span>` : ""}
            </div>
            ${mapHref ? `<a class="cg-tr-pin-link" href="${escHtml(mapHref)}" target="_blank" rel="noopener" title="${escHtml(st.name)} 지도 앱에서 열기">${icon("pin", "ico-sm")}<span>지도</span></a>` : ""}
          </div>
        `;
      };

      const renderAccessLeg = (leg) => {
        if (!leg || !Array.isArray(leg.options) || !leg.options.length) return "";
        const cur = pickAccessOpt(leg);
        const title = leg.role === "access" ? "승차지 연계" : "도착지 연계";
        return `
          <div class="cg-tr-access-box" data-access-role="${escHtml(leg.role)}">
            <div class="cg-tr-access-head">
              <span class="cg-tr-access-tag">${title}</span>
              <span class="cg-tr-access-route">${escHtml(leg.fromName)} → ${escHtml(leg.toName)} (${Number(leg.distanceKm || 0).toFixed(1)}km)</span>
            </div>
            <div class="cg-tr-access-chips" role="radiogroup" aria-label="${title} 수단 선택">
              ${leg.options.map((opt) => {
                const on = opt.mode === leg.selectedMode;
                const mName = modeNames[opt.mode] || opt.mode;
                const dotColor = accessModeColor(opt.mode, opt.lineColor);
                return `
                  <button type="button" role="radio" aria-checked="${on}" class="cg-tr-access-chip${on ? " is-on" : ""}" data-tr-access-role="${escHtml(leg.role)}" data-tr-access-mode="${escHtml(opt.mode)}"${editable ? "" : " disabled"}>
                    <span class="cg-tr-access-dot" style="background:${dotColor}"></span>
                    <span>${escHtml(mName)}${opt.recommended ? "(추천)" : ""} · ${escHtml(fmtMin(opt.min))}${opt.fare ? ` · ${Number(opt.fare).toLocaleString()}원` : ""}</span>
                  </button>
                `;
              }).join("")}
            </div>
            ${cur ? `<p class="cg-tr-access-note"><strong>${escHtml(cur.label)}</strong>${cur.note ? ` · ${escHtml(cur.note)}` : ""}${cur.headwayText ? ` · ${escHtml(cur.headwayText)}` : ""}</p>` : ""}
          </div>
        `;
      };

      const metaRows = [];
      if (info.serviceKind || info.lineName) {
        const gradesStr = Array.isArray(info.grades) && info.grades.length ? ` (${info.grades.join(" · ")})` : "";
        metaRows.push(`<dt>이용 수단</dt><dd>${escHtml(info.serviceKind || "")}${info.lineName ? ` · ${escHtml(info.lineName)}` : ""}${escHtml(gradesStr)}</dd>`);
      }
      if (info.headwayText) {
        metaRows.push(`<dt>배차 · 횟수</dt><dd><strong>${escHtml(info.headwayText)}</strong>${info.serviceHours ? `<br><span class="cg-tr-sub">${escHtml(info.serviceHours)}</span>` : ""}</dd>`);
      } else if (info.serviceHours) {
        metaRows.push(`<dt>운행 시간</dt><dd>${escHtml(info.serviceHours)}</dd>`);
      }
      if (info.durationText || info.fareText) {
        metaRows.push(`<dt>소요 · 요금</dt><dd>${[info.durationText, info.fareText].filter(Boolean).map(escHtml).join(" · ")}</dd>`);
      }

      const selDep = info.selectedDeparture;
      const isSameDep = (a, b) => !!(a && b && a.dep === b.dep && String(a.label || "") === String(b.label || ""));
      const nextList = Array.isArray(info.nextDepartures) ? info.nextDepartures : [];
      const allDeps = Array.isArray(info.departures) ? info.departures : [];
      const nextHtml = nextList.length
        ? `
          <div class="cg-tr-next-block">
            <div class="cg-tr-next-head">
              <span>${info.refTime ? `${escHtml(info.refTime)} 기준 ` : ""}${info.nextDay ? "익일 첫차" : "다음 출발"}${info.isReverseRef ? " (왕복 참고)" : ""}${editable ? " · 눌러서 차편 지정" : ""}</span>
            </div>
            <div class="cg-tr-dep-chips">
              ${nextList.map((d, idx) => {
                const active = isSameDep(d, selDep);
                return `
                  <button type="button" class="cg-tr-dep-chip${active ? " is-selected" : ""}" data-tr-dep-idx="${idx}" aria-pressed="${active}"${editable ? "" : " disabled"}>
                    <strong>${escHtml(d.dep)}${d.arr ? ` → ${escHtml(d.arr)}` : ""}</strong>
                    <span>${[d.label, d.fare ? `${Number(d.fare).toLocaleString()}원` : "", d.note].filter(Boolean).map(escHtml).join(" · ")}</span>
                  </button>
                `;
              }).join("")}
            </div>
          </div>
        `
        : "";

      const fullTtHtml = allDeps.length > 0
        ? `
          <details class="cg-tr-tt-details"${!compact && allDeps.length <= 12 ? " open" : ""}>
            <summary>전체 시간표 보기 (${allDeps.length}편${info.isReverseRef ? " · 왕복 참고" : ""})</summary>
            <ul class="cg-tr-tt-list">
              ${allDeps.map((d, idx) => {
                const active = isSameDep(d, selDep);
                return `
                  <li class="${active ? "is-selected" : ""}">
                    <button type="button" class="cg-tr-tt-btn" data-tr-tt-idx="${idx}"${editable ? "" : " disabled"}>
                      <span class="cg-tr-tt-time">${escHtml(d.dep)}${d.arr ? ` → ${escHtml(d.arr)}` : ""}</span>
                      <span class="cg-tr-tt-meta">${[d.label, d.fare ? `${Number(d.fare).toLocaleString()}원` : "", d.note].filter(Boolean).map(escHtml).join(" · ")}</span>
                    </button>
                  </li>
                `;
              }).join("")}
            </ul>
          </details>
        `
        : "";

      const vehicleInputHtml = editable
        ? `
          <label class="cg-tr-vehicle-row">
            <span>경로 표시 수단</span>
            <input type="text" class="cg-tr-vehicle-input" data-tr-vehicle-input value="${escHtml(info.vehicleLabel || "")}" maxlength="32" placeholder="버스 번호 · KTX 차편 · 항공편">
          </label>
        `
        : "";

      const extLinks = [];
      if (info.lookupUrl) {
        extLinks.push(`<a class="cg-tr-ext-link" href="${escHtml(info.lookupUrl)}" target="_blank" rel="noopener">${escHtml(info.lookupLabel || "실시간 시간표 · 예매 확인")} ↗</a>`);
      }
      if (info.routeUrl && info.routeUrl !== info.lookupUrl) {
        extLinks.push(`<a class="cg-tr-ext-link" href="${escHtml(info.routeUrl)}" target="_blank" rel="noopener">지도 길찾기 ↗</a>`);
      }

      return `
        <div class="cg-tr-detail-card${compact ? " is-compact" : ""}">
          ${renderAccessLeg(info.accessFrom)}
          ${(info.board || info.alight) ? `<div class="cg-tr-stops">${renderStopLine("승차", info.board)}${renderStopLine("하차", info.alight)}</div>` : ""}
          ${renderAccessLeg(info.accessTo)}
          ${metaRows.length ? `<dl class="cg-tr-kv">${metaRows.join("")}</dl>` : ""}
          ${vehicleInputHtml}
          ${nextHtml}
          ${fullTtHtml}
          ${info.guidance ? `<p class="cg-tr-guidance">${escHtml(info.guidance)}</p>` : ""}
          ${extLinks.length ? `<div class="cg-tr-ext-links">${extLinks.join("")}</div>` : ""}
        </div>
      `;
    }

    let moveSheetEl = null;
    let moveSheetBackdrop = null;

    function closeMoveDetailSheet() {
      if (moveSheetEl) { moveSheetEl.remove(); moveSheetEl = null; }
      if (moveSheetBackdrop) { moveSheetBackdrop.remove(); moveSheetBackdrop = null; }
    }

    function openMoveDetailSheet(fromStop, toStop) {
      if (!fromStop || !toStop || !toStop.move) return;
      closeTransportPopover();
      closeStaySheet();
      closeShareSheet();
      closeMoveDetailSheet();

      // 이동 상세 서랍을 열면 해당 이동만 시작~끝으로 즉시 집중 · 자동 확대 맞춤
      const fromIdx = Math.max(0, ROUTE_STOPS.findIndex((s) => s.id === fromStop.id));
      setFocusedMove({ legIdx: fromIdx, fromId: fromStop.id, toId: toStop.id, draftMove: null }, true);

      const Transit = window.SiteModules && window.SiteModules.MapTransit;

      const backdrop = document.createElement("div");
      backdrop.className = "cg-bs-backdrop";
      backdrop.addEventListener("click", closeMoveDetailSheet);

      const sheet = document.createElement("section");
      sheet.className = "cg-bs-sheet cg-tr-sheet";
      sheet.id = "map-move-detail-sheet";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-modal", "true");
      sheet.setAttribute("aria-label", `${fromStop.name}에서 ${toStop.name} 교통편 상세`);

      let extraOpen = false;

      function renderStepsMarkup(mv) {
        const steps = Transit && Transit.buildMoveSteps
          ? Transit.buildMoveSteps(fromStop, toStop, mv)
          : [{
              kind: (mv && mv.mode) || "bus",
              transport: (mv && mv.by) || "이동",
              destName: toStop.name,
              timeText: mv && mv.min ? `${mv.min}분` : "",
              color: "#2563eb",
              destLat: toStop.lat,
              destLng: toStop.lng
            }];
        return steps.map((st, idx) => {
          const hasCoords = typeof st.destLat === "number" && typeof st.destLng === "number";
          const mapHref = hasCoords
            ? externalMapUrl({ name: st.destName, lat: st.destLat, lng: st.destLng }, byosMeta.country)
            : (typeof toStop.lat === "number" && typeof toStop.lng === "number"
              ? externalMapUrl({ name: st.destName || toStop.name, lat: toStop.lat, lng: toStop.lng }, byosMeta.country)
              : "");
          return `
            <li class="cg-tr-step-row" data-step-idx="${idx}" data-step-kind="${escHtml(st.kind || "bus")}">
              <span class="cg-tr-step-mode">
                <i class="cg-tr-step-dot" style="background:${escHtml(st.color || "#64748b")}" aria-hidden="true"></i>
                <span>${escHtml(st.transport || "")}</span>
              </span>
              <span class="cg-tr-step-dest">${escHtml(st.destName || "")}</span>
              <span class="cg-tr-step-time">${escHtml(st.timeText || "")}</span>
              ${mapHref
                ? `<a class="cg-tr-step-map" href="${escHtml(mapHref)}" target="_blank" rel="noopener noreferrer" title="${escHtml(st.destName)} 지도 앱에서 열기" aria-label="${escHtml(st.destName)} 지도 앱에서 열기">${icon("pin", "ico-sm")}</a>`
                : `<span class="cg-tr-step-map is-empty" aria-hidden="true"></span>`}
            </li>
          `;
        }).join("");
      }

      function renderSheetContent() {
        const mv = toStop.move;
        const hhmm = mv && mv.min && Transit && Transit.formatDurationHHMM
          ? Transit.formatDurationHHMM(mv.min)
          : (mv && mv.min ? `${String(Math.floor(mv.min / 60)).padStart(2, "0")}:${String(mv.min % 60).padStart(2, "0")}` : "");
        sheet.innerHTML = `
          <div class="cg-bs-head cg-tr-sheet-head">
            <h3 class="cg-tr-sheet-title">
              <span class="cg-tr-sheet-route">${escHtml(fromStop.name)} - ${escHtml(toStop.name)}</span>
              ${hhmm ? `<span class="cg-tr-sheet-dur">${escHtml(hhmm)}</span>` : ""}
            </h3>
            <div class="cg-tr-sheet-actions">
              <button type="button" class="cg-bs-circle-btn" data-move-focus title="이 이동을 중심으로 지도 정렬" aria-label="이 이동을 중심으로 지도 정렬">${icon("map")}</button>
              <button type="button" class="cg-bs-circle-btn" data-move-close aria-label="닫기" title="닫기">${icon("x")}</button>
            </div>
          </div>
          <div class="cg-bs-body">
            <div class="cg-tr-steps-wrap">
              <div class="cg-tr-steps-head" aria-hidden="true">
                <span>교통수단</span>
                <span>도착지</span>
                <span>시간</span>
                <span></span>
              </div>
              <ul class="cg-tr-steps-list" data-move-steps aria-label="구간별 이동 상세">
                ${renderStepsMarkup(mv)}
              </ul>
            </div>
            ${mv && mv.info
              ? `<details class="cg-tr-extra-details"${extraOpen ? " open" : ""}>
                  <summary>연계 전환 · 시간표 · 차편</summary>
                  <div class="cg-tr-extra-body">
                    ${renderTransitInfoBlock(mv.info, { compact: false, readOnly: state.isReadOnlyShare })}
                  </div>
                </details>`
              : (mv && mv.detail ? `<p class="cg-tr-guidance">${escHtml(mv.detail)}</p>` : "")}
            <div class="cg-tr-sheet-footer">
              ${!state.isReadOnlyShare ? `<button type="button" class="pill-btn is-primary" data-move-change>교통편 다시 고르기</button>` : ""}
              ${!state.isReadOnlyShare ? `<button type="button" class="pill-btn is-danger" data-move-delete>삭제</button>` : ""}
              <button type="button" class="pill-btn" data-move-close>닫기</button>
            </div>
          </div>
        `;
        const extraEl = sheet.querySelector(".cg-tr-extra-details");
        if (extraEl) {
          extraEl.addEventListener("toggle", () => { extraOpen = extraEl.open; });
        }
      }

      function commitMoveChange(nextMove, rerenderBody = true) {
        toStop.move = nextMove;
        byosMeta.rev = (byosMeta.rev || 1) + 1;
        persistCurrentPlan();
        renderNotes();
        if (state.layer === "admin") renderSvg();
        else drawLeafletRoute();
        if (rerenderBody) renderSheetContent();
      }

      renderSheetContent();

      sheet.addEventListener("click", (e) => {
        if (e.target.closest("[data-move-close]")) {
          closeMoveDetailSheet();
          return;
        }
        if (e.target.closest("[data-move-focus]")) {
          closeMoveDetailSheet();
          focusMoveOnMap(fromStop, toStop);
          return;
        }
        if (e.target.closest("[data-move-change]")) {
          closeMoveDetailSheet();
          // 표준(transit-sheet-6modes-and-walk-osrm): 방향이 이미 결정되었으므로 2단계 생략하고 6종 세로 서랍 진입
          openTransportPopover(toStop.id, "to");
          return;
        }
        if (e.target.closest("[data-move-delete]")) {
          if (typeof window.confirm === "function" && !window.confirm(`${fromStop.name} → ${toStop.name} 이동 교통편을 삭제할까요?`)) {
            return;
          }
          closeMoveDetailSheet();
          toStop.move = null;
          byosMeta.rev = (byosMeta.rev || 1) + 1;
          persistCurrentPlan();
          exitFocusedMove();
          renderNotes();
          if (state.layer === "admin") renderSvg();
          else drawLeafletRoute();
          flashByosMsg("이동 교통편 삭제됨");
          return;
        }
        const accBtn = e.target.closest("[data-tr-access-mode]");
        if (accBtn && !accBtn.disabled && Transit && Transit.recalcMoveWithAccess) {
          extraOpen = true;
          const updated = Transit.recalcMoveWithAccess(toStop.move, accBtn.dataset.trAccessRole, accBtn.dataset.trAccessMode);
          commitMoveChange(updated, true);
          return;
        }
        const depBtn = e.target.closest("[data-tr-dep-idx]");
        if (depBtn && !depBtn.disabled && Transit && Transit.applyDepartureToMove && toStop.move && toStop.move.info) {
          const dep = (toStop.move.info.nextDepartures || [])[Number(depBtn.dataset.trDepIdx)];
          if (dep) {
            extraOpen = true;
            commitMoveChange(Transit.applyDepartureToMove(toStop.move, dep), true);
          }
          return;
        }
        const ttBtn = e.target.closest("[data-tr-tt-idx]");
        if (ttBtn && !ttBtn.disabled && Transit && Transit.applyDepartureToMove && toStop.move && toStop.move.info) {
          const dep = (toStop.move.info.departures || [])[Number(ttBtn.dataset.trTtIdx)];
          if (dep) {
            extraOpen = true;
            commitMoveChange(Transit.applyDepartureToMove(toStop.move, dep), true);
          }
        }
      });

      sheet.addEventListener("input", (e) => {
        const inp = e.target.closest("[data-tr-vehicle-input]");
        if (!inp || !toStop.move || !toStop.move.info) return;
        toStop.move = { ...toStop.move, info: { ...toStop.move.info, vehicleLabel: inp.value.trim() } };
        byosMeta.rev = (byosMeta.rev || 1) + 1;
        persistCurrentPlan();
        const stepsList = sheet.querySelector("[data-move-steps]");
        if (stepsList) stepsList.innerHTML = renderStepsMarkup(toStop.move);
        if (state.layer === "admin") renderSvg();
        else drawLeafletRoute();
      });

      document.body.append(backdrop, sheet);
      moveSheetBackdrop = backdrop;
      moveSheetEl = sheet;
    }

    function legRoadKmBetween(idxA, idxB) {
      const legIdx = Math.min(idxA, idxB);
      const leg = routeLegs[legIdx];
      if (!leg || !leg.pts || leg.pts.length < 2) return 0;
      let totalM = 0;
      for (let i = 1; i < leg.pts.length; i++) {
        totalM += meters(leg.pts[i - 1].lat, leg.pts[i - 1].lng, leg.pts[i].lat, leg.pts[i].lng);
      }
      return totalM / 1000;
    }

    function openTransportPopover(stopId, initialDir = null) {
      if (state.isReadOnlyShare) return;
      const stopIdx = ROUTE_STOPS.findIndex((s) => s.id === stopId);
      if (stopIdx < 0) return;
      closeTransportPopover();
      closeStaySheet();
      closeEntryDetailSheet();

      const Transit = window.SiteModules && window.SiteModules.MapTransit;
      const stop = ROUTE_STOPS[stopIdx];
      const prevStop = stopIdx > 0 ? ROUTE_STOPS[stopIdx - 1] : null;
      const nextStop = stopIdx < ROUTE_STOPS.length - 1 ? ROUTE_STOPS[stopIdx + 1] : null;
      const modes = (Transit && Transit.MODES) || [
        { id: "walk", label: "도보", icon: "steps" },
        { id: "car", label: "자차", icon: "car" },
        { id: "bus", label: "대중교통", icon: "bus" },
        { id: "train", label: "KTX · 기차", icon: "train" },
        { id: "plane", label: "비행기", icon: "plane" },
        { id: "ship", label: "선박", icon: "ship" }
      ];
      const fromLabel = `${stop.name}에서...`;
      const toLabel = Transit && Transit.withRo ? Transit.withRo(stop.name) : `${stop.name}으로...`;

      const lockedDir = (initialDir === "to" && prevStop) ? "to" : (initialDir === "from" && nextStop) ? "from" : null;
      const popState = {
        mode: null,       // "walk" | "car" | "bus" | "train" | "plane" | "ship"
        dir: lockedDir,   // "to" | "from"
        loading: false,
        options: [],
        selectedOptId: null
      };

      const backdrop = document.createElement("div");
      backdrop.className = "cg-bs-backdrop";
      backdrop.addEventListener("click", closeTransportPopover);

      const pop = document.createElement("div");
      pop.className = "cg-bs-sheet cg-tr-sheet";
      pop.id = "map-transport-popover";
      pop.setAttribute("role", "dialog");
      pop.setAttribute("aria-modal", "true");
      pop.setAttribute("aria-label", `${stop.name} 교통편 선택`);
      const dirSubtitle = lockedDir === "to" && prevStop
        ? `${prevStop.name} → ${stop.name}`
        : lockedDir === "from" && nextStop
          ? `${stop.name} → ${nextStop.name}`
          : stop.name;
      pop.innerHTML = `
        <div class="cg-bs-head">
          <h3 class="cg-bs-title">교통편 선택 · <span class="cg-tr-sub">${escHtml(dirSubtitle)}</span></h3>
          <button type="button" class="cg-bs-circle-btn" data-tr-close title="닫기" aria-label="닫기">${icon("x")}</button>
        </div>
        <div class="cg-bs-body">
          <div class="cg-tr-modes cg-tr-modes-col" role="group" aria-label="교통수단 6종">
            ${modes.map((m) => `
              <button type="button" class="cg-tr-mode-btn" data-tr-mode="${m.id}" title="${m.label}" aria-label="${m.label}" aria-pressed="false">
                ${icon(m.icon)}
                <span>${m.label}</span>
              </button>
            `).join("")}
          </div>
          <div class="cg-tr-expand" id="tr-pop-dir-expand"${lockedDir ? " hidden" : ""}>
            <div class="cg-tr-expand-inner">
              <div class="cg-tr-dirs" role="group" aria-label="이동 방향 선택">
                <button type="button" class="cg-tr-dir-btn" data-tr-dir="to" ${prevStop ? "" : "disabled"} aria-pressed="${lockedDir === "to"}">
                  <strong>${prevStop ? `${escHtml(prevStop.name)} → ${escHtml(stop.name)}` : escHtml(toLabel)}</strong>
                  <span>${prevStop ? escHtml(toLabel) : "이전 일정 없음"}</span>
                </button>
                <button type="button" class="cg-tr-dir-btn" data-tr-dir="from" ${nextStop ? "" : "disabled"} aria-pressed="${lockedDir === "from"}">
                  <strong>${nextStop ? `${escHtml(stop.name)} → ${escHtml(nextStop.name)}` : escHtml(fromLabel)}</strong>
                  <span>${nextStop ? escHtml(fromLabel) : "다음 일정 없음"}</span>
                </button>
              </div>
            </div>
          </div>
          <div class="cg-tr-expand" id="tr-pop-res-expand">
            <div class="cg-tr-expand-inner">
              <div class="cg-tr-results" id="tr-pop-results"></div>
              <div class="cg-tr-actions">
                <button type="button" class="pill-btn is-primary" id="tr-pop-save" disabled>저장</button>
                <button type="button" class="pill-btn" id="tr-pop-cancel">취소</button>
              </div>
            </div>
          </div>
        </div>
      `;

      const dirExpand = pop.querySelector("#tr-pop-dir-expand");
      const resExpand = pop.querySelector("#tr-pop-res-expand");
      const resBox = pop.querySelector("#tr-pop-results");
      const saveBtn = pop.querySelector("#tr-pop-save");
      const cancelBtn = pop.querySelector("#tr-pop-cancel");

      function syncPopoverFocusPreview() {
        if (!popState.mode || !popState.dir) return;
        const fromSt = popState.dir === "from" ? stop : prevStop;
        const toSt = popState.dir === "from" ? nextStop : stop;
        if (!fromSt || !toSt) return;
        const picked = popState.options.find((o) => o.id === popState.selectedOptId);
        const draftMove = picked
          ? {
              mode: popState.mode,
              min: picked.min,
              by: picked.summary,
              detail: picked.detail,
              info: picked.info
            }
          : null;
        const lIdx = Math.max(0, ROUTE_STOPS.findIndex((s) => s.id === fromSt.id));
        setFocusedMove({ legIdx: lIdx, fromId: fromSt.id, toId: toSt.id, draftMove }, true);
      }

      function syncPop() {
        pop.querySelectorAll("[data-tr-mode]").forEach((b) => {
          b.setAttribute("aria-pressed", String(b.dataset.trMode === popState.mode));
        });
        pop.querySelectorAll("[data-tr-dir]").forEach((b) => {
          b.setAttribute("aria-pressed", String(b.dataset.trDir === popState.dir));
        });
        if (!lockedDir) dirExpand.classList.toggle("is-open", !!popState.mode);
        resExpand.classList.toggle("is-open", !!popState.mode && !!popState.dir);

        if (popState.loading) {
          resBox.innerHTML = `<div class="cg-tr-loading">이동 과정을 검색하는 중...</div>`;
          saveBtn.disabled = true;
        } else if (popState.dir) {
          if (!popState.options.length) {
            resBox.innerHTML = `<div class="cg-tr-empty">추천 이동 과정을 찾지 못했습니다.</div>`;
            saveBtn.disabled = true;
          } else {
            resBox.innerHTML = popState.options.map((opt) => {
              const on = opt.id === popState.selectedOptId;
              const minStr = Transit && Transit.formatMinutes ? Transit.formatMinutes(opt.min) : `${opt.min}분`;
              const detailHtml = on && opt.info
                ? `<div class="cg-tr-opt-panel" id="tr-pop-selected-detail">${renderTransitInfoBlock(opt.info, { compact: true })}</div>`
                : "";
              return `
                <div class="cg-tr-opt-item${on ? " is-selected" : ""}">
                  <button type="button" class="cg-tr-opt${on ? " is-selected" : ""}" data-tr-opt="${escHtml(opt.id)}" aria-pressed="${on}">
                    <span class="cg-tr-opt-top">
                      <strong class="cg-tr-opt-title">${escHtml(opt.title)}</strong>
                      <em class="cg-tr-opt-min">${escHtml(minStr)}</em>
                    </span>
                    <span class="cg-tr-opt-detail">${escHtml(opt.detail)}</span>
                  </button>
                  ${detailHtml}
                </div>
              `;
            }).join("");
            saveBtn.disabled = !popState.selectedOptId;
          }
        }
      }

      async function runSearch() {
        if (!popState.mode || !popState.dir) return;
        const fromStop = popState.dir === "from" ? stop : prevStop;
        const toStop = popState.dir === "from" ? nextStop : stop;
        if (!fromStop || !toStop) return;
        const seq = ++transportSearchSeq;
        popState.loading = true;
        popState.options = [];
        popState.selectedOptId = null;
        syncPop();

        const roadKm = popState.dir === "from"
          ? legRoadKmBetween(stopIdx, stopIdx + 1)
          : legRoadKmBetween(stopIdx - 1, stopIdx);
        let recs = [];
        try {
          if (Transit && typeof Transit.recommendRoutes === "function") {
            recs = await Transit.recommendRoutes({
              mode: popState.mode,
              from: fromStop,
              to: toStop,
              roadKm,
              country: byosMeta.country
            });
          }
        } catch (err) {
          console.warn("[MapDemo] 교통편 추천 검색 실패:", err);
        }
        if (destroyed || seq !== transportSearchSeq || !transportPopEl) return;
        popState.loading = false;
        popState.options = recs;
        popState.selectedOptId = recs[0] ? recs[0].id : null;
        syncPop();
        syncPopoverFocusPreview();
      }

      function mutateSelectedOption(fn) {
        const idx = popState.options.findIndex((o) => o.id === popState.selectedOptId);
        if (idx < 0) return;
        popState.options[idx] = fn(popState.options[idx]);
      }

      pop.addEventListener("click", (e) => {
        if (e.target.closest("[data-tr-close]") || e.target.closest("#tr-pop-cancel")) {
          closeTransportPopover();
          if (state.focusedMove && state.focusedMove.draftMove) {
            const toSt = ROUTE_STOPS.find((s) => s.id === state.focusedMove.toId);
            if (toSt && toSt.move && toSt.move.by) {
              state.focusedMove = { ...state.focusedMove, draftMove: null };
              if (state.layer === "admin") renderSvg();
              else drawLeafletRoute();
            } else {
              setFocusedMove(null, false);
            }
          }
          return;
        }
        const modeBtn = e.target.closest("[data-tr-mode]");
        if (modeBtn) {
          popState.mode = modeBtn.dataset.trMode;
          if (popState.dir) {
            runSearch();
          } else {
            syncPop();
          }
          return;
        }
        const dirBtn = e.target.closest("[data-tr-dir]");
        if (dirBtn && !dirBtn.disabled) {
          popState.dir = dirBtn.dataset.trDir;
          runSearch();
          return;
        }
        const optBtn = e.target.closest("[data-tr-opt]");
        if (optBtn) {
          popState.selectedOptId = optBtn.dataset.trOpt;
          syncPop();
          syncPopoverFocusPreview();
          return;
        }
        const accBtn = e.target.closest("[data-tr-access-mode]");
        if (accBtn && !accBtn.disabled && Transit && Transit.recalcMoveWithAccess) {
          mutateSelectedOption((o) => Transit.recalcMoveWithAccess(o, accBtn.dataset.trAccessRole, accBtn.dataset.trAccessMode));
          syncPop();
          syncPopoverFocusPreview();
          return;
        }
        const depBtn = e.target.closest("[data-tr-dep-idx]");
        if (depBtn && !depBtn.disabled && Transit && Transit.applyDepartureToMove) {
          const cur = popState.options.find((o) => o.id === popState.selectedOptId);
          const dep = cur && cur.info && (cur.info.nextDepartures || [])[Number(depBtn.dataset.trDepIdx)];
          if (dep) {
            mutateSelectedOption((o) => Transit.applyDepartureToMove(o, dep));
            syncPop();
            syncPopoverFocusPreview();
          }
          return;
        }
        const ttBtn = e.target.closest("[data-tr-tt-idx]");
        if (ttBtn && !ttBtn.disabled && Transit && Transit.applyDepartureToMove) {
          const cur = popState.options.find((o) => o.id === popState.selectedOptId);
          const dep = cur && cur.info && (cur.info.departures || [])[Number(ttBtn.dataset.trTtIdx)];
          if (dep) {
            mutateSelectedOption((o) => Transit.applyDepartureToMove(o, dep));
            syncPop();
            syncPopoverFocusPreview();
          }
          return;
        }
        if (e.target.closest("#tr-pop-save") && !saveBtn.disabled) {
          const picked = popState.options.find((o) => o.id === popState.selectedOptId);
          const fromSt = popState.dir === "from" ? stop : prevStop;
          const targetStop = popState.dir === "from" ? nextStop : stop;
          if (picked && targetStop) {
            targetStop.move = {
              mode: popState.mode,
              min: picked.min,
              by: picked.summary,
              detail: picked.detail,
              info: picked.info ? JSON.parse(JSON.stringify(picked.info)) : undefined
            };
            byosMeta.rev = (byosMeta.rev || 1) + 1;
            persistCurrentPlan();
            closeTransportPopover();
            if (fromSt) {
              focusMoveOnMap(fromSt, targetStop, null, false);
            } else {
              renderNotes();
              if (state.layer === "admin") renderSvg();
              else syncLeafletMarkers(false);
            }
            flashByosMsg(`교통편 저장: ${picked.summary}`);
          }
        }
      });

      pop.addEventListener("input", (e) => {
        const inp = e.target.closest("[data-tr-vehicle-input]");
        if (!inp) return;
        mutateSelectedOption((o) => (o && o.info ? { ...o, info: { ...o.info, vehicleLabel: inp.value.trim() } } : o));
        syncPopoverFocusPreview();
      });

      document.body.append(backdrop, pop);
      transportPopBackdrop = backdrop;
      transportPopEl = pop;
      transportPopStopId = stopId;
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
        closeTransportPopover();
        renderNotes();
        return;
      }
      const moreBtn = e.target.closest("[data-more-stop]");
      if (moreBtn) {
        const stopId = moreBtn.dataset.moreStop;
        state.openMoreMenuId = state.openMoreMenuId === stopId ? null : stopId;
        renderNotes();
        return;
      }
      const stayTag = e.target.closest("[data-open-stay]");
      if (stayTag) {
        e.stopPropagation();
        const stop = ROUTE_STOPS.find((st) => st.id === stayTag.dataset.openStay);
        if (stop && stop.stay) {
          selectStop(stop.id);
          openStaySheet(stop);
        }
        return;
      }
      const planBBtn = e.target.closest("[data-open-planb]");
      if (planBBtn) {
        e.stopPropagation();
        const stop = ROUTE_STOPS.find((st) => st.id === planBBtn.dataset.openPlanb);
        state.openMoreMenuId = null;
        renderNotes();
        if (stop) openScenarioSheet(stop);
        return;
      }
      const entryDetailBtn = e.target.closest("[data-open-entry-detail]");
      if (entryDetailBtn) {
        const stop = ROUTE_STOPS.find((st) => st.id === entryDetailBtn.dataset.openEntryDetail);
        state.openMoreMenuId = null;
        renderNotes();
        if (stop) openEntryDetailSheet(stop);
        return;
      }
      const detailBtn = e.target.closest("[data-open-move-detail]");
      if (detailBtn) {
        const toId = detailBtn.dataset.openMoveDetail;
        const fromId = detailBtn.dataset.moveFrom;
        const fromStop = ROUTE_STOPS.find((st) => st.id === fromId);
        const toStop = ROUTE_STOPS.find((st) => st.id === toId);
        if (fromStop && toStop && toStop.move && toStop.move.by) {
          openMoveDetailSheet(fromStop, toStop);
        } else if (toStop) {
          openTransportPopover(toStop.id, "to");
        }
        return;
      }
      const moveBtn = e.target.closest("[data-select-move]");
      if (moveBtn) {
        const toId = moveBtn.dataset.selectMove;
        const fromId = moveBtn.dataset.moveFrom;
        const fromStop = ROUTE_STOPS.find((st) => st.id === fromId);
        const toStop = ROUTE_STOPS.find((st) => st.id === toId);
        // 표준: 교통 행을 누르면 선택(집중)된 상태가 되고, 오른쪽 …(i-more) 버튼으로 상세/교통편 서랍을 연다
        if (fromStop && toStop) {
          focusMoveOnMap(fromStop, toStop, null, false);
        } else if (fromStop) {
          selectStop(fromStop.id);
        }
        return;
      }
      const btn = e.target.closest("[data-select-stop]");
      if (btn) {
        const stopId = btn.dataset.selectStop;
        const stop = ROUTE_STOPS.find((st) => st.id === stopId);
        // 표준(timeline-more-menu-details-and-plan-b · map-entry-select-day-all-toggle-pulse):
        // 일반 일정 줄 클릭은 선택(지도 강조 · day↔all 토글 · 2회 펄스)만 수행 (숙소 줄은 숙소 하단 서랍 표시)
        state.openMoreMenuId = null;
        selectStop(stopId);
        if (stop && stop.stay && !state.editMode) {
          openStaySheet(stop);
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
        persistCurrentPlan();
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
          ...(s.move && (s.move.min != null || s.move.by) ? {
            move: {
              ...(s.move.min != null ? { min: s.move.min } : {}),
              ...(s.move.by ? { by: s.move.by } : {}),
              ...(s.move.mode ? { mode: s.move.mode } : {}),
              ...(s.move.detail ? { detail: s.move.detail } : {}),
              ...(s.move.info ? { info: JSON.parse(JSON.stringify(s.move.info)) } : {})
            }
          } : {}),
          ...(s.details && Object.keys(s.details).length ? { details: { ...s.details } } : {}),
          ...(Array.isArray(s.alternatives) && s.alternatives.length ? { alternatives: s.alternatives.map((a) => ({ ...a })) } : {}),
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
      legendEl.dataset.legendMode = "";
      renderLegend(null, null);
      syncHeaderFilterUI();
    }

    // ---------- 로컬 BYOS JSON 영속 저장소 (localStorage 즉시 동기화 + IndexedDB ShByos 어댑터) ----------
    function readStoredPlansMap() {
      try {
        const raw = window.localStorage.getItem(LOCAL_PLANS_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
      } catch (_) {
        return {};
      }
    }

    function writeStoredPlansMap(map) {
      try {
        window.localStorage.setItem(LOCAL_PLANS_KEY, JSON.stringify(map));
      } catch (err) {
        console.warn("[MapDemo] 로컬 BYOS JSON 저장 실패:", err);
      }
    }

    function saveActivePlanId(id) {
      try {
        if (id) window.localStorage.setItem(ACTIVE_PLAN_KEY, String(id));
        else window.localStorage.removeItem(ACTIVE_PLAN_KEY);
      } catch (_) { /* ignore */ }
    }

    // ---------- 이벤트 기반 BYOS 클라우드 동기화 · 토큰 만료 안내 · 목록 새로고침 (표준: byos-event-sync-and-list-refresh) ----------
    const dirtyPlanIds = new Set();
    let byosSyncState = "idle"; // "idle" | "syncing" | "need-auth" | "error"
    let cloudPushTimer = null;
    let lastAuthWarnAt = 0;

    function notifyTokenExpiredIfNeeded() {
      const now = Date.now();
      if (now - lastAuthWarnAt < 20000) return;
      lastAuthWarnAt = now;
      flashByosMsg("이 기기에 저장됨 · Drive 연결이 만료되어 목록의 새로고침으로 동기화해 주세요");
    }

    function updateSidebarRefreshAction() {
      const Nav = window.SiteModules && window.SiteModules.Navigation;
      if (!Nav || typeof Nav.setSidebarCustomActions !== "function") return;
      const Auth = window.SiteModules && window.SiteModules.Auth;
      const driveState = Auth && typeof Auth.getDriveAuthState === "function" ? Auth.getDriveAuthState() : "signed-out";
      const isNeedAuth = byosSyncState === "need-auth" || driveState === "need-auth";
      const hasDirty = dirtyPlanIds.size > 0;
      const badge = (isNeedAuth || byosSyncState === "error") ? "alert" : (hasDirty ? "accent" : "");
      const title = byosSyncState === "syncing"
        ? "BYOS 동기화 중..."
        : isNeedAuth
          ? "Drive 연결 만료 · 클릭하여 재인증 후 동기화"
          : hasDirty
            ? `미동기화 일정 ${dirtyPlanIds.size}건 · 클릭하여 지금 동기화`
            : "BYOS 최신 목록 · 업링크 새로고침";
      Nav.setSidebarCustomActions([
        {
          id: "byos-refresh",
          icon: "refresh-cw",
          label: "BYOS 동기화 새로고침",
          title,
          spinning: byosSyncState === "syncing",
          disabled: byosSyncState === "syncing",
          badge,
          onClick: () => { void syncByosPlans({ interactive: true }); }
        }
      ]);
    }

    async function syncByosPlans(opts = {}) {
      if (byosSyncState === "syncing") return;
      const interactive = Boolean(opts.interactive);
      const Auth = window.SiteModules && window.SiteModules.Auth;
      const ShByos = window.ShByos;
      byosSyncState = "syncing";
      updateSidebarRefreshAction();

      let syncedCount = 0;
      let pulledCount = 0;
      let uplinkUpdated = 0;
      try {
        // 1) 업링크 연동 문서 최신 rev 확인
        if (byosMeta.importedFrom && byosMeta.importedFrom.ref) {
          const uRes = await checkCurrentUplinkUpdate(false, false);
          if (uRes && uRes.status === "update-available") uplinkUpdated++;
        }

        // 2) Google Drive 양방향 동기화 (유효 토큰 또는 interactive 1클릭 재인증)
        let token = Auth && typeof Auth.getDriveAccessToken === "function" ? Auth.getDriveAccessToken() : null;
        if (!token && interactive && Auth && typeof Auth.getDriveAuthState === "function" && Auth.getDriveAuthState() === "need-auth") {
          try {
            token = await Auth.reauthDriveToken();
          } catch (_) {
            byosSyncState = "need-auth";
            updateSidebarRefreshAction();
            return;
          }
        }
        if (token && ShByos && typeof ShByos.createGoogleDriveAdapter === "function") {
          const adapter = ShByos.createGoogleDriveAdapter({ getAccessToken: () => token });
          const localMap = readStoredPlansMap();

          // 2a) 원격 목록 조회 후 더 최신 rev가 있으면 로컬로 받아오기
          const remoteItems = await adapter.list("plan");
          for (const item of remoteItems) {
            const loc = localMap[item.id];
            const locRev = (loc && loc.meta && loc.meta.rev) || 0;
            const remRev = item.rev || 1;
            if (!loc || (remRev > locRev && !dirtyPlanIds.has(item.id))) {
              try {
                const loaded = await adapter.load(item.fileId || item.path);
                if (loaded && loaded.doc) {
                  localMap[item.id] = loaded.doc;
                  if (typeof ShByos.createLocalAdapter === "function") {
                    await ShByos.createLocalAdapter().save(`plans/${item.id}.plan.json`, loaded.doc).catch(() => {});
                  }
                  pulledCount++;
                  if (item.id === byosMeta.id) {
                    applyByosPlanDoc(loaded.doc, "");
                  }
                }
              } catch (_) { /* ignore individual load error */ }
            }
          }
          if (pulledCount > 0) writeStoredPlansMap(localMap);

          // 2b) 로컬 dirty 문서 업로드
          for (const pid of [...dirtyPlanIds]) {
            const doc = localMap[pid];
            if (!doc) { dirtyPlanIds.delete(pid); continue; }
            await adapter.save(`plans/${doc.id}.plan.json`, doc);
            dirtyPlanIds.delete(pid);
            syncedCount++;
          }
          // 앱 사이트 설정도 함께 동기화
          const Settings = window.SiteModules && window.SiteModules.Settings;
          if (Settings && typeof Settings.syncByosSettings === "function") {
            await Settings.syncByosSettings({ interactive: false });
          }
        } else if (Auth && typeof Auth.getDriveAuthState === "function" && Auth.getDriveAuthState() === "need-auth") {
          byosSyncState = "need-auth";
          if (!interactive && dirtyPlanIds.size > 0) notifyTokenExpiredIfNeeded();
          updateSidebarRefreshAction();
          return;
        }

        byosSyncState = "idle";
        if (interactive) {
          const parts = [];
          if (pulledCount) parts.push(`원격 ${pulledCount}건 수신`);
          if (syncedCount) parts.push(`로컬 ${syncedCount}건 업로드`);
          if (uplinkUpdated) parts.push(`업링크 업데이트 ${uplinkUpdated}건`);
          flashByosMsg(parts.length ? `BYOS 동기화 완료 (${parts.join(" · ")})` : "BYOS 최신 상태입니다");
        }
      } catch (err) {
        if (err && (err.status === 401 || /401/.test(String(err.message || "")))) {
          if (Auth && typeof Auth.clearDriveToken === "function") Auth.clearDriveToken();
          byosSyncState = "need-auth";
          notifyTokenExpiredIfNeeded();
        } else {
          byosSyncState = "error";
          if (interactive) flashByosMsg(`동기화 실패: ${err.message || err}`);
        }
      } finally {
        updateSidebarRefreshAction();
      }
    }

    function scheduleCloudPlanPush() {
      const Auth = window.SiteModules && window.SiteModules.Auth;
      if (!Auth || typeof Auth.getDriveAuthState !== "function") return;
      const st = Auth.getDriveAuthState();
      if (st === "need-auth") {
        byosSyncState = "need-auth";
        updateSidebarRefreshAction();
        notifyTokenExpiredIfNeeded();
        return;
      }
      if (st !== "ready") {
        updateSidebarRefreshAction();
        return;
      }
      if (cloudPushTimer) clearTimeout(cloudPushTimer);
      cloudPushTimer = setTimeout(() => {
        cloudPushTimer = null;
        void syncByosPlans({ interactive: false });
      }, 1200);
    }

    function persistCurrentPlan() {
      if (state.isReadOnlyShare || !ROUTE_STOPS.length) return null;
      const doc = toByosPlanDoc();
      const map = readStoredPlansMap();
      map[doc.id] = doc;
      writeStoredPlansMap(map);
      saveActivePlanId(doc.id);
      dirtyPlanIds.add(doc.id);
      const curItem = savedPlansList.find((p) => p.id === doc.id);
      if (curItem) {
        curItem.doc = doc;
        curItem.title = byosMeta.title;
        curItem.count = ROUTE_STOPS.length;
        curItem.importedFrom = byosMeta.importedFrom ? { ...byosMeta.importedFrom } : null;
      }
      if (window.ShByos && typeof window.ShByos.createLocalAdapter === "function") {
        window.ShByos.createLocalAdapter().save(`plans/${doc.id}.plan.json`, doc).catch(() => {});
      }
      scheduleCloudPlanPush();
      return doc;
    }

    function removeStoredPlan(planId) {
      if (!planId) return;
      const map = readStoredPlansMap();
      if (planId in map) {
        delete map[planId];
        writeStoredPlansMap(map);
      }
      try {
        if (window.localStorage.getItem(ACTIVE_PLAN_KEY) === planId) {
          window.localStorage.removeItem(ACTIVE_PLAN_KEY);
        }
      } catch (_) { /* ignore */ }
      if (window.ShByos && typeof window.ShByos.createLocalAdapter === "function") {
        window.ShByos.createLocalAdapter().remove(`plans/${planId}.plan.json`).catch(() => {});
      }
    }

    function renderByosBanner(customLabel) {
      if (!byosBannerEl || !byosBannerTextEl) return;
      const isLiveShare = state.shareRefType === "url" || state.shareRefType === "gd" || state.shareRefType === "od" || state.shareRefType === "gh";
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
          ...(e.move ? { move: { ...e.move } } : {}),
          ...(e.details && typeof e.details === "object" ? { details: { ...e.details } } : {}),
          ...(Array.isArray(e.alternatives) && e.alternatives.length ? { alternatives: e.alternatives.map((a) => ({ ...a })) } : {}),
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
      state.focusedMove = null;
      syncFocusPill();
      state.selectedId = ROUTE_STOPS[0].id;
      state.editingKey = null;
      state.confirmDelete = false;
      state.progress = 0;
      setPlaying(false);
      closeTransportPopover();
      closeStaySheet();
      rebuildDayControlsAndLegend();
      renderByosBanner(bannerLabel);
      renderNotes();
      rebuildGeoTopos();
      if (state.layer === "admin") renderSvg();
      else syncLeafletMarkers(true);
      hydrateGeoForPlan(docCountry, ROUTE_STOPS);
    }

    function restoreDemoPlan(clearSaved = false) {
      if (clearSaved) removeStoredPlan("geoje-3day-demo");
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
      const existingDemo = savedPlansList.find((p) => p.id === "geoje-3day-demo");
      if (existingDemo) {
        existingDemo.doc = null;
        existingDemo.count = 5;
      } else {
        savedPlansList.unshift({
          id: "geoje-3day-demo",
          cc: "kr",
          title: "부울경 3일 여행 (BYOS 견본)",
          range: "26/12 · 3일",
          count: 7,
          hidden: false,
          doc: null
        });
      }
      saveActivePlanId("geoje-3day-demo");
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
      state.focusedMove = null;
      syncFocusPill();
      state.selectedId = ROUTE_STOPS[0].id;
      state.editingKey = null;
      state.progress = 0;
      setPlaying(false);
      closeTransportPopover();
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
      removeStoredPlan(byosMeta.id);
      const idx = savedPlansList.findIndex((p) => p.id === byosMeta.id);
      if (idx >= 0) savedPlansList.splice(idx, 1);
      ROUTE_STOPS.splice(0, ROUTE_STOPS.length);
      ROUTE_DAYS.splice(0, ROUTE_DAYS.length);
      projectedStops = [];
      routeLegs = [];
      state.selectedDay = 0;
      state.focusedMove = null;
      syncFocusPill();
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
      closeTransportPopover();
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
          persistCurrentPlan();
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
        persistCurrentPlan();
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
      byosResetBtn.addEventListener("click", () => restoreDemoPlan(true));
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
        count: 7,
        hidden: false,
        doc: null // 기본 예시
      },
      ...(SamplePlans && typeof SamplePlans.buildAllCountryPlans === "function"
        ? SamplePlans.buildAllCountryPlans(sampleSeed)
        : [])
    ];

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

    function setShowMoves(next) {
      state.showMoves = !!next;
      const Header = window.SiteModules && window.SiteModules.Header;
      if (Header && typeof Header.updateAction === "function") {
        Header.updateAction("trail", {
          pressed: state.showMoves,
          label: state.showMoves ? "이동 수단 숨기기" : "이동 수단 보기"
        });
      }
      renderNotes();
      if (state.layer === "admin") renderSvg();
      else drawLeafletRoute();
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
      // 표준(체크리스트): 지도 사이드바 헤더에 「일정 목록(N)」을 표시하고, 본문에는 다른 내용 없이 일정 제목 목록만 출력한다
      if (window.SiteModules.Navigation && typeof window.SiteModules.Navigation.setSidebarCustomTitle === "function") {
        window.SiteModules.Navigation.setSidebarCustomTitle(`일정 목록(${savedPlansList.length})`);
      }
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

      sidebarPaneEl.innerHTML = `<ul class="map-side-plans">${plansHtml}</ul>`;
      updateSidebarRefreshAction();
    }

    if (window.SiteModules.Navigation && typeof window.SiteModules.Navigation.setSidebarCustomPane === "function") {
      window.SiteModules.Navigation.setSidebarCustomPane({
        id: "tab-map-plans",
        title: `일정 목록(${savedPlansList.length})`,
        render: (pane) => {
          sidebarPaneEl = pane;
          pane.addEventListener("click", (e) => {
            const planBtn = e.target.closest("[data-side-plan]");
            if (planBtn) {
              const target = savedPlansList.find((p) => p.id === planBtn.dataset.sidePlan);
              if (target) {
                state.isReadOnlyShare = false;
                state.shareRef = null;
                state.shareRefType = null;
                saveActivePlanId(target.id);
                if (target.doc) applyByosPlanDoc(target.doc, target.importedFrom || target.isSample ? "" : `불러온 BYOS 일정: ${target.title}`);
                else restoreDemoPlan(false);
              }
              return;
            }
          });
          renderSidebarPlans();
        }
      });
    }

    // 다루는 내용이 일정일 때: 상단 헤더에 발자취 토글(i-trail) · 편집(i-edit) · 공유(i-share) 제공 (표준: header-trail-toggle-moves)
    if (window.SiteModules.Header) {
      if (typeof window.SiteModules.Header.setActions === "function") {
        window.SiteModules.Header.setActions([
          {
            id: "trail",
            icon: "trail",
            label: state.showMoves ? "이동 수단 숨기기" : "이동 수단 보기",
            pressed: state.showMoves,
            onClick: () => {
              setShowMoves(!state.showMoves);
              if (window.SiteModules.Header.toast) {
                window.SiteModules.Header.toast(state.showMoves ? "이동 수단 표시" : "이동 수단 숨김");
              }
            }
          },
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
        if (transportPopEl) {
          closeTransportPopover();
        } else if (scenarioSheetEl) {
          closeScenarioSheet();
        } else if (entrySheetEl) {
          closeEntryDetailSheet();
        } else if (moveSheetEl) {
          closeMoveDetailSheet();
        } else if (shareSheetEl) {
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

    // 일정 축척(≥ 36 px/deg · 경도 폭 ≤ 24° · 위도 폭 ≤ 20°)에서 화면에 드러나는 이웃 나라의 1단계 행정구역을 동적으로 받는다 (rules/map.md map-neighbor-admin-dynamic)
    function scheduleVisibleNeighbors(wLng, sLat, eLng, nLat, pxPerDeg) {
      if (destroyed || state.layer !== "admin" || !worldFeaturesCache || !worldFeaturesCache.length) return;
      if (typeof navigator !== "undefined" && navigator.connection && navigator.connection.saveData) return;
      const spanLng = eLng - wLng;
      const spanLat = nLat - sLat;
      if (pxPerDeg < NEIGHBOR_MIN_PX_PER_DEG || spanLng > NEIGHBOR_MAX_LNG_DEG || spanLat > NEIGHBOR_MAX_LAT_DEG) return;
      if (neighborFetchTimer) clearTimeout(neighborFetchTimer);
      neighborFetchTimer = setTimeout(async () => {
        if (destroyed || state.layer !== "admin" || !worldFeaturesCache) return;
        const cat = catalogResolved || await getCatalog().catch(() => null);
        if (destroyed || !cat || !cat.countries) return;
        const primaryCC = (geoData.primaryCC || "kr").toLowerCase();
        const padLng = spanLng * 0.15;
        const padLat = spanLat * 0.15;
        const vw = wLng - padLng, vs = sLat - padLat, ve = eLng + padLng, vn = nLat + padLat;
        const now = Date.now();
        const cands = [];
        for (const f of worldFeaturesCache) {
          const p = f.properties || {};
          const cc = p.code;
          const fb = p.bbox;
          if (!cc || !fb || cc === primaryCC) continue;
          if (neighborRawCache.has(cc) || neighborInFlight.has(cc)) continue;
          const failAt = neighborFailed.get(cc);
          if (failAt && now - failAt < NEIGHBOR_RETRY_MS) continue;
          const entry = cat.countries[cc] && cat.countries[cc].admin;
          if (!entry || entry.status !== "ready") continue;
          const area = featureOverlapArea(f, vw, vs, ve, vn);
          if (area <= 0) continue;
          cands.push({ cc, area });
        }
        if (!cands.length) return;
        cands.sort((a, b) => b.area - a.area);
        const picked = cands.slice(0, NEIGHBOR_MAX_PER_VIEW).map((x) => x.cc);
        picked.forEach((cc) => neighborInFlight.add(cc));
        const res = await Promise.allSettled(picked.map((cc) => loadAdminGeo(cc, 1, undefined, { maxDetailGz: NEIGHBOR_MAX_DETAIL_GZ })));
        let added = 0;
        res.forEach((r, idx) => {
          const cc = picked[idx];
          neighborInFlight.delete(cc);
          if (r.status === "fulfilled" && r.value && r.value.features && r.value.features.length) {
            neighborFailed.delete(cc);
            neighborRawCache.set(cc, r.value.features);
            if (!destroyed && cc !== geoData.primaryCC) {
              geoData.neighborTopos.set(cc, { features: r.value.features, topo: buildEdges(r.value.features) });
              added++;
            }
          } else {
            neighborFailed.set(cc, Date.now());
          }
        });
        if (!destroyed && added > 0) {
          rebuildSeamMasks();
          if (state.layer === "admin") renderSvg();
        }
      }, 180);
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
      neighborFailed.clear();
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

    // 지도 아래 다운로드 진행률(Wi-Fi 자동/수동) · 확인 묻기(그 외 연결) 표준 바
    const prefetchBarEl = container.querySelector("#map-prefetch-bar");
    let prefetchDismissed = false;
    let prefetchSpec = { countries: ["kr"], points: ROUTE_STOPS.slice(), global: true };
    let prefetchLastState = null;
    const geoDl = { running: false, done: 0, total: 0 };
    const fmtPrefetchBytes = (n) => (!n || n < 1024 * 1024) ? `${Math.max(1, Math.round((n || 0) / 1024))}KB` : `${(n / (1024 * 1024)).toFixed(1)}MB`;

    function getPrefetchPromptText(reason, gz) {
      const sizeTxt = fmtPrefetchBytes(gz);
      if (reason === "metered") return `모바일 데이터 연결 중입니다. 지도 · 교통 자료(약 ${sizeTxt})를 다운받을까요?`;
      if (reason === "unknown-wifi" || reason === "unknown") return `Wi-Fi 연결을 확인할 수 없습니다. 지도 · 교통 자료(약 ${sizeTxt})를 다운받을까요?`;
      if (reason === "save-data") return `데이터 절약 모드입니다. 지도 · 교통 자료(약 ${sizeTxt})를 다운받을까요?`;
      return `지도 · 교통 자료(약 ${sizeTxt})를 다운받을까요?`;
    }

    function renderPrefetchBar() {
      if (!prefetchBarEl || destroyed) return;
      const ts = prefetchLastState;
      const tRunning = !!(ts && ts.running);
      const running = tRunning || geoDl.running;
      if (running) {
        const done = (tRunning && ts.progress ? ts.progress.done : 0) + (geoDl.running ? geoDl.done : 0);
        const total = (tRunning && ts.progress ? ts.progress.total : 0) + (geoDl.running ? geoDl.total : 0);
        const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
        prefetchBarEl.hidden = false;
        prefetchBarEl.dataset.state = "downloading";
        prefetchBarEl.innerHTML = `
          <span class="cg-map-prefetch-meter" aria-hidden="true"><i style="width:${pct}%"></i></span>
          <span class="cg-map-prefetch-text">지도 · 교통 자료 받는 중 ${done} / ${total || 1} (${pct}%)</span>
          ${tRunning ? `<span class="cg-map-prefetch-actions"><button type="button" class="cg-map-prefetch-btn" id="map-prefetch-stop">멈추기</button></span>` : ""}
        `;
        const stopBtn = prefetchBarEl.querySelector("#map-prefetch-stop");
        if (stopBtn) {
          stopBtn.addEventListener("click", () => {
            const TransitMod = window.SiteModules && window.SiteModules.MapTransit;
            if (TransitMod && typeof TransitMod.stopTransitDownload === "function") TransitMod.stopTransitDownload();
          });
        }
        return;
      }
      if (ts && !ts.auto && ts.offer && ts.pending && ts.pending.files > 0 && !prefetchDismissed) {
        prefetchBarEl.hidden = false;
        prefetchBarEl.dataset.state = "prompt";
        prefetchBarEl.innerHTML = `
          <span class="cg-map-prefetch-text"></span>
          <span class="cg-map-prefetch-actions">
            <button type="button" class="cg-map-prefetch-btn is-primary" id="map-prefetch-accept">받기</button>
            <button type="button" class="cg-map-prefetch-btn" id="map-prefetch-dismiss">나중에</button>
          </span>
        `;
        const textEl = prefetchBarEl.querySelector(".cg-map-prefetch-text");
        if (textEl) textEl.textContent = getPrefetchPromptText(ts.reason, ts.pending.gz);
        const okBtn = prefetchBarEl.querySelector("#map-prefetch-accept");
        const noBtn = prefetchBarEl.querySelector("#map-prefetch-dismiss");
        if (okBtn) {
          okBtn.addEventListener("click", () => {
            const TransitMod = window.SiteModules && window.SiteModules.MapTransit;
            if (TransitMod && typeof TransitMod.downloadTransitNow === "function") {
              TransitMod.downloadTransitNow(prefetchSpec).catch(() => {});
            }
          });
        }
        if (noBtn) {
          noBtn.addEventListener("click", () => {
            prefetchDismissed = true;
            renderPrefetchBar();
          });
        }
        return;
      }
      prefetchBarEl.hidden = true;
      prefetchBarEl.dataset.state = "";
      prefetchBarEl.innerHTML = "";
    }

    async function refreshPrefetchBarState() {
      const TransitMod = window.SiteModules && window.SiteModules.MapTransit;
      if (!TransitMod || typeof TransitMod.getTransitPrefetchState !== "function") {
        renderPrefetchBar();
        return;
      }
      const prefMode = Settings && Settings.get ? Settings.get("mapPrefetch") : "wifi";
      try {
        prefetchLastState = await TransitMod.getTransitPrefetchState(Object.assign({}, prefetchSpec, { mode: prefMode }));
      } catch (_) { /* ignore */ }
      renderPrefetchBar();
    }

    const onTransitPrefetchEvent = (ev) => {
      if (destroyed) return;
      const d = ev && ev.detail;
      if (d && (d.type === "start" || d.type === "progress")) {
        prefetchLastState = Object.assign({}, prefetchLastState || { auto: true, offer: false }, {
          running: true,
          progress: { done: d.done || 0, total: d.total || 0 }
        });
        renderPrefetchBar();
      } else {
        refreshPrefetchBarState();
      }
    };
    window.addEventListener("cg-transit-change", onTransitPrefetchEvent);

    const onConnPrefetchChange = () => {
      if (destroyed) return;
      const TransitMod = window.SiteModules && window.SiteModules.MapTransit;
      const prefMode = Settings && Settings.get ? Settings.get("mapPrefetch") : "wifi";
      if (TransitMod && typeof TransitMod.prefetchTransit === "function") {
        prefetchDismissed = false;
        TransitMod.prefetchTransit(Object.assign({}, prefetchSpec, { mode: prefMode })).catch(() => {});
      }
      refreshPrefetchBarState();
    };
    const netConn = typeof navigator !== "undefined" ? navigator.connection : null;
    if (netConn && typeof netConn.addEventListener === "function") {
      netConn.addEventListener("change", onConnPrefetchChange);
    }
    window.addEventListener("online", onConnPrefetchChange);
    window.addEventListener("offline", refreshPrefetchBarState);

    // 비동기로 현재 일정 국가의 실제 행정경계(1단계 + 겹치는 2단계 + 세계지도 이웃 땅)와 1°×1° 큰길 로드
    async function hydrateGeoForPlan(cc, stops) {
      const seq = ++geoLoadSeq;
      const targetCC = (cc || "kr").toLowerCase();
      const targetStops = (stops || ROUTE_STOPS).slice();
      prefetchSpec = { countries: [targetCC], points: targetStops, global: true };
      prefetchDismissed = false;

      // 설정 「지도 미리 받기」 정책에 따라 Wi-Fi면 자동 프리패치(지도 아래 진행률 표시), 그 외엔 다운받을지 묻기 바 표시
      const TransitMod = window.SiteModules && window.SiteModules.MapTransit;
      if (TransitMod && typeof TransitMod.prefetchTransit === "function") {
        const prefMode = Settings && Settings.get ? Settings.get("mapPrefetch") : "wifi";
        TransitMod.prefetchTransit(Object.assign({}, prefetchSpec, { mode: prefMode })).catch(() => {});
        refreshPrefetchBarState();
      }

      // 다른 나라로 전환할 때 기존 나라의 잔상을 지우고 캐시된 세계지도 자세한 판을 즉시 투영한다
      const needsOverlay = state.layer === "admin" && (!state.hasRealGeo || targetCC !== lastHydratedCC);
      if (needsOverlay) setMapLoading(true, "지도를 불러오는 중...");
      geoData.primaryCC = targetCC;
      if (targetCC !== lastHydratedCC) {
        geoData.provinces = targetCC === "kr" ? FALLBACK_FEATURES : [];
        geoData.subs = [];
        geoData.foreign = worldFeaturesCache
          ? worldFeaturesCache.filter((f) => (f.properties && f.properties.code) !== targetCC)
          : [];
        rebuildGeoTopos();
        if (state.layer === "admin") renderSvg();
      }

      let roadGuardTimer = null;
      try {
        try {
          const primaryReq = loadAdminGeo(targetCC, 1).catch(() => null);
          const worldReq = worldFeaturesCache
            ? Promise.resolve({ features: worldFeaturesCache })
            : loadWorldDetail().catch(() => null);

          const [primary1, world] = await Promise.all([primaryReq, worldReq]);
          if (destroyed || seq !== geoLoadSeq) return;

          if (world && world.features && !worldFeaturesCache) {
            worldFeaturesCache = world.features;
          }

          const hasPrimary = !!(primary1 && primary1.features && primary1.features.length);
          if (hasPrimary) {
            geoData.provinces = primary1.features;
            neighborRawCache.set(targetCC, primary1.features);
            state.hasRealGeo = true;
          } else if (targetCC === "kr") {
            geoData.provinces = FALLBACK_FEATURES;
          } else {
            geoData.provinces = [];
          }

          if (worldFeaturesCache) {
            geoData.foreign = worldFeaturesCache.filter((f) => {
              const code = f.properties && f.properties.code;
              return !hasPrimary || code !== targetCC;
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

        // 큰길 타일 로드 및 A* 경로 계산 (초기 도로 로딩이 지연되면 최대 2.5초 후 로딩 덮개를 먼저 걷어냄)
        if (needsOverlay && seq === geoLoadSeq) {
          roadGuardTimer = setTimeout(() => {
            roadGuardTimer = null;
            if (!destroyed && seq === geoLoadSeq && state.layer === "admin") setMapLoading(false);
          }, 2500);
        }
        try {
          const b = proj.bounds;
          const prefMode = Settings && Settings.get ? Settings.get("mapPrefetch") : "wifi";
          const isAutoRoad = !prefetchLastState || prefetchLastState.auto !== false || prefMode === "always";
          await loadRoadCells([b.minLng - 0.4, b.minLat - 0.4, b.maxLng + 0.4, b.maxLat + 0.4], isAutoRoad ? (done, total) => {
            if (destroyed || seq !== geoLoadSeq) return;
            geoDl.running = done < total;
            geoDl.done = done;
            geoDl.total = total;
            renderPrefetchBar();
          } : null);
          geoDl.running = false;
          renderPrefetchBar();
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
      } finally {
        if (roadGuardTimer) {
          clearTimeout(roadGuardTimer);
          roadGuardTimer = null;
        }
        if (!destroyed && seq === geoLoadSeq && state.layer === "admin") {
          setMapLoading(false);
        }
      }
    }

    // 저장된 로컬 BYOS JSON 복원 (새로고침 시 저장한 교통편 · 연계 이동 · 편집 내역 유지)
    const storedPlansMap = readStoredPlansMap();
    for (const [pid, pdoc] of Object.entries(storedPlansMap)) {
      if (!pdoc || !pdoc.data || !Array.isArray(pdoc.data.entries)) continue;
      const exist = savedPlansList.find((p) => p.id === pid);
      if (exist) {
        exist.doc = pdoc;
        if (pdoc.meta && pdoc.meta.title) exist.title = pdoc.meta.title;
        exist.count = pdoc.data.entries.length;
        if (pdoc.meta && pdoc.meta.importedFrom) exist.importedFrom = pdoc.meta.importedFrom;
      } else {
        savedPlansList.push({
          id: pid,
          cc: (pdoc.meta && pdoc.meta.country) || "kr",
          title: (pdoc.meta && pdoc.meta.title) || pid,
          range: `${pdoc.data.entries.length}곳`,
          count: pdoc.data.entries.length,
          hidden: false,
          importedFrom: (pdoc.meta && pdoc.meta.importedFrom) || null,
          doc: pdoc
        });
      }
    }
    const hasIncomingShareParam = /[?&]s=/.test(window.location.hash || "");
    let restoredOnBoot = false;
    if (!hasIncomingShareParam) {
      let activeId = null;
      try { activeId = window.localStorage.getItem(ACTIVE_PLAN_KEY); } catch (_) { /* ignore */ }
      const bootDoc = (activeId && storedPlansMap[activeId]) || storedPlansMap["geoje-3day-demo"] || null;
      if (bootDoc && bootDoc.data && Array.isArray(bootDoc.data.entries) && bootDoc.data.entries.length) {
        try {
          // 예전 5곳 부울경 견본 저장본에 통영 2번째(통영 케이블카) · 창원 2번째(진해루) 경유지를 자동 보강(기존 이동 저장 유지)
          if (bootDoc.id === "geoje-3day-demo") {
            const ents = bootDoc.data.entries;
            let upgraded = false;
            const hasCable = ents.some((e) => e && e.id === "tongyeong-cablecar");
            const mktIdx = ents.findIndex((e) => e && e.id === "tongyeong-market");
            if (!hasCable && mktIdx >= 0) {
              const mktDate = ents[mktIdx].date || "2026-12-22";
              ents.splice(mktIdx + 1, 0, {
                id: "tongyeong-cablecar",
                date: mktDate,
                time: "14:30",
                name: "통영 케이블카",
                place: "경남 통영시",
                area: "통영",
                country: "kr",
                lat: 34.8253,
                lng: 128.4264,
                memo: "2일차 오후. 미륵산 한려수도 조망 케이블카로 이동합니다."
              });
              upgraded = true;
            }
            const hasJinhae = ents.some((e) => e && e.id === "jinhaeru");
            const poolIdx = ents.findIndex((e) => e && e.id === "changwon-pool");
            if (!hasJinhae && poolIdx >= 0) {
              const poolDate = ents[poolIdx].date || "2026-12-23";
              ents.splice(poolIdx + 1, 0, {
                id: "jinhaeru",
                date: poolDate,
                time: "14:00",
                name: "진해루",
                place: "경남 창원시 진해구",
                area: "창원",
                country: "kr",
                lat: 35.1462,
                lng: 128.6908,
                memo: "3일차 오후. 진해만 해변공원 진해루에서 부울경 일정을 마무리합니다."
              });
              upgraded = true;
            }
            if (upgraded) {
              storedPlansMap["geoje-3day-demo"] = bootDoc;
              writeStoredPlansMap(storedPlansMap);
            }
          }
          applyByosPlanDoc(bootDoc);
          restoredOnBoot = true;
        } catch (err) {
          console.warn("[MapDemo] 저장된 BYOS 일정 복원 실패 — 기본 예시로 시작:", err);
        }
      }
    }

    if (!restoredOnBoot) {
      hydrateGeoForPlan("kr", ROUTE_STOPS);
    }
    if (initialLayer === "satellite") {
      setLayer("satellite");
    }

    if (typeof window.SiteModules.registerPageCleanup === "function") {
      window.SiteModules.registerPageCleanup(() => {
        destroyed = true;
        if (loadingHideTimer) { clearTimeout(loadingHideTimer); loadingHideTimer = null; }
        closeTransportPopover();
        closeMoveDetailSheet();
        closeShareSheet();
        closeStaySheet();
        setPlaying(false);
        stopMyLocationWatch();
        if (roadFetchTimer) { clearTimeout(roadFetchTimer); roadFetchTimer = null; }
        if (neighborFetchTimer) { clearTimeout(neighborFetchTimer); neighborFetchTimer = null; }
        window.removeEventListener("keydown", onKeyDown);
        window.removeEventListener("online", onOnline);
        window.removeEventListener("online", onConnPrefetchChange);
        window.removeEventListener("offline", refreshPrefetchBarState);
        window.removeEventListener("cg-transit-change", onTransitPrefetchEvent);
        if (netConn && typeof netConn.removeEventListener === "function") {
          netConn.removeEventListener("change", onConnPrefetchChange);
        }
        window.removeEventListener("resize", onWindowResize);
        if (endScrubHandler) {
          window.removeEventListener("pointerup", endScrubHandler);
          window.removeEventListener("pointercancel", endScrubHandler);
          window.removeEventListener("mouseup", endScrubHandler);
          window.removeEventListener("touchend", endScrubHandler);
          endScrubHandler = null;
        }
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
