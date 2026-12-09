"""Stream the Lichess puzzle DB (CC0) and keep a curated, rating-balanced sample."""
# Usage: pip install zstandard; python3 scripts/sample-puzzles.py public/puzzles.json
import csv, io, json, random, sys, urllib.request
import zstandard

URL = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'
OUT = sys.argv[1]
random.seed(20261209)

def band_size(r):
    if r < 1400: return 60
    if r < 2000: return 120
    if r < 2600: return 200
    return 220

KEEP_THEMES = None  # keep all themes; filtered client-side
res = {}      # band -> list
seen = {}     # band -> count
calc, calc_seen = [], 0
CALC_N = 500
n = 0
req = urllib.request.Request(URL, headers={'User-Agent': 'opening-trainer-puzzle-sampler'})
with urllib.request.urlopen(req) as resp:
    reader = zstandard.ZstdDecompressor().stream_reader(resp)
    text = io.TextIOWrapper(reader, encoding='utf-8')
    for row in csv.DictReader(text):
        n += 1
        if n % 500000 == 0: print(n, file=sys.stderr, flush=True)
        try:
            r = int(row['Rating']); rd = int(row['RatingDeviation']); pop = int(row['Popularity']); plays = int(row['NbPlays'])
        except ValueError:
            continue
        if r < 800 or rd > 90 or pop < 88: continue
        if plays < (1000 if r < 2300 else 300): continue
        moves = row['Moves'].split()
        if any(len(m) == 5 and m[4] != 'q' for m in moves): continue  # no under-promotions
        item = [row['PuzzleId'], row['FEN'], row['Moves'], r, row['Themes']]
        b = min(r // 100, 31)
        k = band_size(r)
        c = seen.get(b, 0) + 1; seen[b] = c
        lst = res.setdefault(b, [])
        if len(lst) < k: lst.append(item)
        else:
            j = random.randrange(c)
            if j < k: lst[j] = item
        # long calculation puzzles: the solver plays >= 4 moves
        if r >= 1800 and len(moves) >= 8:
            calc_seen += 1
            if len(calc) < CALC_N: calc.append(item)
            else:
                j = random.randrange(calc_seen)
                if j < CALC_N: calc[j] = item

ids = set()
out = []
for b in sorted(res):
    for it in res[b]:
        if it[0] not in ids: ids.add(it[0]); out.append(it)
for it in calc:
    if it[0] not in ids: ids.add(it[0]); out.append(it)
out.sort(key=lambda x: x[3])
json.dump({'source': 'Lichess puzzle database (CC0), database.lichess.org', 'puzzles': out}, open(OUT, 'w'), separators=(',', ':'))
print('rows', n, 'kept', len(out), {b * 100: len(v) for b, v in sorted(res.items())}, 'calc', len(calc), file=sys.stderr)
