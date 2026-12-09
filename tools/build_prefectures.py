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
        # 라벨 위치: 가장 큰 섬의 무게중심
        A = cx = cy = 0.0
        for i in range(len(big)):
            x0, y0 = big[i]
            x1, y1 = big[(i + 1) % len(big)]
            c = x0 * y1 - x1 * y0
            A += c
            cx += (x0 + x1) * c
            cy += (y0 + y1) * c
        A /= 2
        lx, ly = (cx / (6 * A), cy / (6 * A)) if A else big[0]
        d = ''.join('M' + 'L'.join(f'{x:.1f},{y:.1f}' for x, y in r) + 'Z' for r in rings)
        out.append({'iso': iso, 'ko': ko, 'd': d, 'lx': round(lx, 1), 'ly': round(ly, 1)})
    out.sort(key=lambda p: int(p['iso'][3:]))
    body = json.dumps(out, ensure_ascii=False, separators=(',', ':'))
    with open(dst, 'w', encoding='utf-8') as fh:
        fh.write('/* 일본 47개 현 경계 — 출처: Natural Earth (퍼블릭 도메인), tools/build_prefectures.py로 생성 */\n')
        fh.write('(function(r){const D=' + body + ';if(typeof module==="object"&&module.exports)module.exports=D;r.JTP_PREFS=D;})(typeof globalThis!=="undefined"?globalThis:this);\n')
    print(len(out), 'prefectures', sum(len(p['d']) for p in out), 'chars')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
