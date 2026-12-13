"""Auto-showcase Short for a new release's top hero record (spec 009 step 3; spec kept in the private Dawn canon).

    python3 -m ingest.showcase_auto --dry-run     # read the request, plan + accuracy check, no render/upload
    python3 -m ingest.showcase_auto               # render + upload (daily ingest, LIVE only)

The Worker owns the choice (worker/lib/xpick.ts autoShowcaseTarget: the newest announced release's top
hero, with an AI summary and a thumb, release not yet showcased) and writes it to R2
showcase/auto-request.json. This job renders that record in the showcase/lib.py style — PDF page stills,
slow zoom, Kokoro narration, ambient bed, 9:16 — uploads showcase/<archive>/<ID>.mp4, then
showcase/<archive>/<ID>.auto.json ({"text": ...}) LAST; the Worker cron posts it once through the
same showcase stream as POST /__tick?showcase= (no ADMIN_TOKEN needed in Actions).

A hand-made showcase always wins: showcase/<ID>.py in the repo, or an already uploaded
showcase/<archive>/<ID>.mp4, means this job does nothing for that record.

Accuracy guard (Hector's order, 2026-11-24): the narration and the post text are built only from the
record's own AI summary/sections, and every capitalised name in them must occur in the record's own
text (title + summary + sections + page text). A name the source does not contain (e.g. "Skinwalker"
for DOW-UAP-D172, which says only "the Utah ranch") stops the render: nothing is uploaded.
"""
import argparse, json, os, re, subprocess, sys, tempfile
from . import d1, r2

REQUEST = "showcase/auto-request.json"
REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOWCASE_DIR = os.path.join(REPO, "showcase")
CDN = "https://assets.realufo.org/"
END_SAY = "Read the whole file at real U F O dot org."
MAX_BEATS = 4  # hook + up to 3 page beats, then the end card
TEXT_MAX = 240

# Capitalised words that are grammar, not names (sentence starts, our own end card).
STOP = set("""A An And As At But By During For From He Her His However In Into It Its Many More Most No Not Of On One
Or Our Over Read She Some Such That The Their Then There These They This Those Through To Two Under Until We When
Where Which While Who With Within Yet""".split())

_NAME = re.compile(r"\b[A-Z][a-z]+(?:[ -][A-Z][a-z]+)*")
_norm = lambda s: re.sub(r"\s+", " ", (s or "")).lower()


def unsupported_names(narration: str, source: str) -> list[str]:
    """Capitalised names (places, people, programmes) in the narration that the source text never uses.
    A multi-word name passes if the whole name, or each of its words, occurs in the source."""
    src = _norm(source)
    bad = []
    for m in _NAME.finditer(narration or ""):
        name = m.group(0)
        words = [w for w in re.split(r"[ -]", name) if w not in STOP]
        if not words or _norm(name) in src:
            continue
        if any(not re.search(r"\b" + re.escape(w.lower()) + r"\b", src) for w in words):
            bad.append(name)
    return bad


def sentences(text: str) -> list[str]:
    # ". " + capital ends a sentence, except after an initial or a short abbreviation ("U.S.", "Dr.")
    out = []
    for p in re.split(r"(?<=[.!?])\s+(?=[A-Z\"“])", (text or "").strip()):
        if out and re.search(r"\b(?:[A-Z]|No|Dr|Mr|Mrs|Ms|St|Lt|Col|Gen|Capt|Sgt)\.$", out[-1]):
            out[-1] += " " + p
        elif p.strip():
            out.append(p.strip())
    return out


def first_sentence(text: str, cap: int = TEXT_MAX) -> str:
    s = (sentences(text) or [""])[0]
    if len(s) <= cap:
        return s
    cut = s[:cap - 1].rsplit(" ", 1)[0].rstrip(",;:")
    return cut + "…"


def wrap(text: str, width: int = 30, lines: int = 2) -> list[str]:
    out, cur = [], ""
    for w in text.split():
        if cur and len(cur) + 1 + len(w) > width:
            out.append(cur)
            cur = w
            if len(out) == lines:
                break
        else:
            cur = f"{cur} {w}".strip()
    else:
        if cur:
            out.append(cur)
    if len(out) == lines and len(" ".join(out)) < len(text.strip()):
        out[-1] = out[-1].rstrip(",;:.") + "…"
    return out[:lines]


def clean_title(rid: str, title: str | None, n: int = 40) -> str:
    t = title or ""
    if t.startswith(rid) and t[len(rid):len(rid) + 1] in (",", "_", " ", ":"):
        t = t[len(rid):]
    t = re.sub(r"\s+", " ", t.replace("_", " ")).strip(" ,:;") or rid
    return t if len(t) <= n else t[:n - 1].rstrip() + "…"


def plan(rec: dict) -> list[dict]:
    """Beats: {page, lines: [(text, size, colour)], say, dim}. Narration only from the record's AI text."""
    total = max(int(rec.get("total_pages") or 1), 1)
    secs = [s for s in (rec.get("ai_sections") or []) if (s.get("text") or "").strip()]
    hook = first_sentence(rec["ai_summary"], 400)
    beats = [{"page": 1, "lines": [(clean_title(rec["id"], rec.get("title")), 64, "white")] +
              [(l, 50, "yellow") for l in wrap(hook, 32)], "say": hook, "dim": False}]
    if len(secs) > 1:
        # spread over the document: first, middle, last section beyond the hook page
        pick = sorted({0, len(secs) // 2, len(secs) - 1}) if len(secs) >= 3 else list(range(len(secs)))
        chosen = [secs[i] for i in pick]
    else:
        rest = sentences(rec["ai_summary"])[1:]
        chosen = [{"from": 1 + i * (total - 1) // max(len(rest[:MAX_BEATS - 1]), 1), "text": s} for i, s in enumerate(rest[:MAX_BEATS - 1])]
    for s in chosen[:MAX_BEATS - 1]:
        say = first_sentence(s["text"], 300)
        p = min(max(int(s.get("from") or 1), 1), total)
        pr = f"p. {p}" if not s.get("to") or int(s["to"]) == p else f"pp. {p}–{int(s['to'])}"
        beats.append({"page": p, "lines": [(pr, 54, "white")] + [(l, 50, "yellow") for l in wrap(say, 32)], "say": say, "dim": False})
    beats.append({"page": 1, "lines": [("Read the file yourself", 70, "yellow"), ("every page, searchable", 54, "white")],
                  "say": END_SAY, "dim": True})
    return beats


def post_text(rec: dict) -> str:
    return first_sentence(rec["ai_summary"], TEXT_MAX)


def source_text(rec: dict) -> str:
    pages = rec.get("pages") or []
    return "\n".join([rec.get("title") or "", rec.get("ai_summary") or ""] +
                     [s.get("text") or "" for s in rec.get("ai_sections") or []] +
                     [p.get("text") or "" for p in pages])


def check(rec: dict, beats: list[dict], text: str) -> list[str]:
    """Every name the Short or its post says must be in the record's own text. [] = ok."""
    src = source_text(rec)
    said = [b["say"] for b in beats if b["say"] != END_SAY] + [text] + [t for b in beats if b["say"] != END_SAY for t, _, _ in b["lines"]]
    return sorted({n for s in said for n in unsupported_names(s, src)})


def hand_made(rid: str) -> bool:
    return os.path.exists(os.path.join(SHOWCASE_DIR, f"{rid}.py"))


SELECT = """SELECT r.id, r.archive, r.title, r.status, t.ai_summary, t.ai_sections, t.total_pages, t.pages,
  (SELECT cdn_url FROM assets a WHERE a.record_id=r.id AND a.role='full' LIMIT 1) pdf,
  (SELECT cdn_url FROM assets a WHERE a.record_id=r.id AND a.role='thumb' LIMIT 1) thumb
FROM records r LEFT JOIN record_text t ON t.record_id=r.id WHERE r.id={id}"""


def load(rid: str) -> dict | None:
    rows = d1._d1_json(SELECT.format(id=d1.sql_q(rid)))
    if not rows:
        return None
    rec = rows[0]
    for k in ("ai_sections", "pages"):
        try:
            rec[k] = json.loads(rec.get(k) or "[]")
        except ValueError:
            rec[k] = []
    return rec


def read_request(work: str) -> dict | None:
    path = os.path.join(work, "request.json")
    try:
        r2.get(REQUEST, path)
        return json.load(open(path))
    except (subprocess.CalledProcessError, OSError, ValueError):
        return None


def still(pdf: str, page: int, work: str) -> str:
    """Page `page` at 150 dpi, centred on a darkened blurred copy of itself, 1080x1920 (as DOW-UAP-D172's fit*.png)."""
    out = os.path.join(work, f"fit{page}.png")
    if os.path.exists(out):
        return out
    raw = os.path.join(work, f"p{page}")
    subprocess.run(["pdftoppm", "-r", "150", "-f", str(page), "-l", str(page), "-png", "-singlefile", pdf, raw], check=True)
    fc = ("[0:v]split[a][b];[a]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30,"
          "eq=brightness=-0.35[bg];[b]scale=1000:1500:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", raw + ".png", "-filter_complex", fc, "-frames:v", "1", out], check=True)
    return out


def render(rec: dict, beats: list[dict], work: str, out: str) -> None:
    from . import fetch, kokoro_voice
    sys.path.insert(0, SHOWCASE_DIR)
    import lib  # showcase/lib.py: the house style

    def tts(text):  # Kokoro via ingest.kokoro_voice (works on Actions and on the VM); no voice = no Short
        wav = kokoro_voice.narration_wav(text, os.path.join(work, "tts"))
        if not wav:
            raise SystemExit(f"showcase_auto: Kokoro narration failed for {rec['id']}: nothing uploaded")
        return wav, lib._dur(wav)
    lib.tts = tts

    pdf = os.path.join(work, "doc.pdf")
    fetch.download(rec["pdf"], pdf)
    zoom = "zoompan=z='1+0.09*on/899':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=900:s=1080x1920:fps=30"
    site = lib.stamp(rec["id"], clean_title(rec["id"], rec.get("title"), 44), y=1790)
    cut = lib.Cut()
    for b in beats:
        vf = [zoom] + (["eq=brightness=-0.25"] if b["dim"] else [])
        y = 230
        for text, fs, color in b["lines"]:
            vf.append(lib.txt(text, y, fs, color))
            y += int(fs * 1.35)
        vf.append(site)
        cut.seg(["-i", still(pdf, b["page"], work)], ",".join(vf), 3.5, say=b["say"])
    cut.save(out, bed=True)


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--dry-run", action="store_true", help="plan + accuracy check only: no render, no upload")
    ap.add_argument("--id", help="plan this record instead of the Worker's request (dry runs / checks)")
    a = ap.parse_args(argv)
    work = tempfile.mkdtemp(prefix="showcase-auto-")
    req = {"id": a.id} if a.id else read_request(work)
    if not req or not req.get("id"):
        print("showcase_auto: no request (no new announced release needs a showcase)")
        return 0
    rid = req["id"]
    if hand_made(rid):
        print(f"showcase_auto: {rid}: hand-made showcase/{rid}.py exists, it wins")
        return 0
    rec = load(rid)
    if not rec or rec.get("status") != "live":
        print(f"showcase_auto: {rid}: not live, skipped")
        return 0
    if not (rec.get("ai_summary") or "").strip() or not rec.get("thumb") or not rec.get("pdf"):
        print(f"showcase_auto: {rid}: no AI summary, thumb or PDF: hero picks only (spec 009 step 3 STOP rule)")
        return 0
    from .fetch import head_ok
    base = f"{CDN}showcase/{rec['archive']}/{rid}"
    if not a.dry_run and (head_ok(base + ".mp4") or head_ok(base + ".auto.json")):
        print(f"showcase_auto: {rid}: a showcase video is already uploaded, left as is")
        return 0
    beats, text = plan(rec), post_text(rec)
    bad = check(rec, beats, text)
    if bad:
        print(f"showcase_auto: {rid}: STOP, the narration names what the file does not: {', '.join(bad)}", file=sys.stderr)
        return 1
    for b in beats:
        print(f"  p.{b['page']:<4} {b['say']}")
    print(f"  text: {text}")
    if a.dry_run:
        print(f"showcase_auto: {rid}: dry run, {len(beats)} beats planned, nothing rendered")
        return 0
    out = os.path.join(work, f"{rid}.mp4")
    render(rec, beats, work, out)
    side = os.path.join(work, f"{rid}.auto.json")
    json.dump({"text": text, "release": req.get("release"), "auto": True}, open(side, "w"), ensure_ascii=False)
    r2.put(f"showcase/{rec['archive']}/{rid}.mp4", out, "video/mp4")
    r2.put(f"showcase/{rec['archive']}/{rid}.auto.json", side, "application/json")  # last: the Worker posts once this exists
    print(f"showcase_auto: {rid}: uploaded showcase/{rec['archive']}/{rid}.mp4; the Worker cron posts it")
    return 0


if __name__ == "__main__":
    sys.exit(main())
