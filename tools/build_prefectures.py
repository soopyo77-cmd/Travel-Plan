"""Natural Earth(퍼블릭 도메인) 일본 현 경계 GeoJSON → prefectures.js

사용법: python3 -I tools/build_prefectures.py <jp.geojson> prefectures.js
- 좌표를 페이지 지도 좌표로 투영 (map.js의 P, 오키나와는 인셋 POK)
- 본토에서 먼 섬(오가사와라·아마미 이남 등)과 아주 작은 섬은 제외
- Douglas-Peucker로 단순화
"""
import json
import math
import sys

TOL = 0.12          # 단순화 허용 오차 (지도 좌표 단위)
MIN_AREA = 2.0      # 이보다 작은 섬은 버림 (가장 큰 섬은 항상 유지)


def P(lon, lat):
    return ((lon - 128) * 50, (46 - lat) * 62)


def POK(lon, lat):
    return (150 + (lon - 127.68) * 80, 150 + (26.21 - lat) * 99)


def keep_ring(iso, ring):
    lons = [p[0] for p in ring]
    lats = [p[1] for p in ring]
    lat_c = sum(lats) / len(lats)
    lon_c = sum(lons) / len(lons)
    if iso == 'JP-47':  # 오키나와: 본섬 주변만 인셋에
        return 26.0 <= lat_c <= 27.0 and 127.5 <= lon_c <= 128.4
    if lat_c < 30.2:    # 아마미 등 먼 남쪽 섬
        return False
    if iso == 'JP-13' and lat_c < 34.6:  # 도쿄도 남쪽 섬들
        return False
    return True


def area(r):
    return abs(sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r)))) / 2


def dp(pts, tol):
    if len(pts) < 3:
        return pts
    keep = [False] * len(pts)
    keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        a, b = stack.pop()
        ax, ay = pts[a]
        bx, by = pts[b]
        dx, dy = bx - ax, by - ay
        L = math.hypot(dx, dy) or 1e-9
        best, idx = -1, -1
        for i in range(a + 1, b):
            px, py = pts[i]
            d = abs(dy * px - dx * py + bx * ay - by * ax) / L
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(pts, keep) if k]


def seg_dist2(px, py, a, b):
    ax, ay = a
    bx, by = b
    dx, dy = bx - ax, by - ay
    t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    qx, qy = ax + t * dx, ay + t * dy
    return (px - qx) ** 2 + (py - qy) ** 2


def signed_dist(px, py, ring):
    """다각형 경계까지 거리 (안쪽이면 +, 바깥이면 -)"""
    inside = False
    best = float('inf')
    n = len(ring)
    for i in range(n):
        a, b = ring[i], ring[i - 1]
        if (a[1] > py) != (b[1] > py) and px < (b[0] - a[0]) * (py - a[1]) / (b[1] - a[1]) + a[0]:
            inside = not inside
        best = min(best, seg_dist2(px, py, a, b))
    return (1 if inside else -1) * math.sqrt(best)


def polylabel(ring, precision=0.3):
    """Mapbox polylabel 방식: 다각형 안에서 경계와 가장 먼 점 (x, y, 거리)"""
    import heapq
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    minx, miny, maxx, maxy = min(xs), min(ys), max(xs), max(ys)
    size = min(maxx - minx, maxy - miny)
    if size == 0:
        return minx, miny, 0
    h = size / 2
    heap = []

    def push(x, y, h):
        d = signed_dist(x, y, ring)
        heapq.heappush(heap, (-(d + h * math.sqrt(2)), d, x, y, h))

    x = minx
    while x < maxx:
        y = miny
        while y < maxy:
            push(x + h, y + h, h)
            y += size
        x += size
    # 시작 후보: 무게중심과 bbox 중심
    best = (signed_dist((minx + maxx) / 2, (miny + maxy) / 2, ring), (minx + maxx) / 2, (miny + maxy) / 2)
    cx = sum(xs) / len(xs)
    cy = sum(ys) / len(ys)
    dc = signed_dist(cx, cy, ring)
    if dc > best[0]:
        best = (dc, cx, cy)
    while heap:
        _, d, x, y, h = heapq.heappop(heap)
        if d > best[0]:
            best = (d, x, y)
        if d + h * math.sqrt(2) - best[0] <= precision:
            continue
        h /= 2
        for ox in (-h, h):
            for oy in (-h, h):
                push(x + ox, y + oy, h)
    return best[1], best[2], max(best[0], 0)


def main(src, dst):
    gj = json.load(open(src, encoding='utf-8'))
    out = []
    for f in gj['features']:
        iso = f['properties']['iso']
        ko = f['properties']['name_ko'] or f['properties']['name']
        g = f['geometry']
        polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
        proj = POK if iso == 'JP-47' else P
        rings = []
        for poly in polys:
            ring = poly[0]  # 바깥 테두리만 (호수 구멍은 무시)
            if not keep_ring(iso, ring):
                continue
            pr = [proj(lon, lat) for lon, lat in ring]
            if pr[0] == pr[-1]:
                pr = pr[:-1]
            # 닫힌 고리는 시작점에서 가장 먼 점으로 둘로 나눠 단순화
            k = max(range(len(pr)), key=lambda i: (pr[i][0] - pr[0][0]) ** 2 + (pr[i][1] - pr[0][1]) ** 2)
            pr = dp(pr[:k + 1], TOL)[:-1] + dp(pr[k:] + [pr[0]], TOL)[:-1]
            if len(pr) >= 3:
                rings.append(pr)
        if not rings:
            raise SystemExit(f'{iso}: 남은 테두리가 없음')
        rings.sort(key=area, reverse=True)
        rings = [rings[0]] + [r for r in rings[1:] if area(r) >= MIN_AREA]
        big = rings[0]
        # 라벨 위치: 가장 큰 섬 안에서 경계와 가장 먼 점 (지역 '한가운데')
        lx, ly, lr = polylabel(big)
        d = ''.join('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in r) + 'Z' for r in rings)
        out.append({'iso': iso, 'ko': ko, 'd': d, 'lx': round(lx, 1), 'ly': round(ly, 1), 'lr': round(lr, 1)})
    out.sort(key=lambda p: int(p['iso'][3:]))
    body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    with open(dst, 'w', encoding='utf-8') as fh:
        fh.write('/* 일본 47개 현 경계 — 출처: Natural Earth (퍼블릭 도메인), tools/build_prefectures.py로 생성 */\n')
        fh.write('(function(r){const D=' + body + ';if(typeof module==="object"&&module.exports)module.exports=D;r.JTP_PREFS=D;})(typeof globalThis!=="undefined"?globalThis:this);\n')
    print(len(out), 'prefectures', sum(len(p['d']) for p in out), 'chars')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
