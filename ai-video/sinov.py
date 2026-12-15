"""AI video SINOV: Flarida rasmlaridan RunPod Wan 2.2 bilan 5 soniyalik kliplar.
Faqat namuna. Hech narsa e'lon qilinmaydi. Har klip ~$0.30."""
import json, os, sys, time, urllib.request

KEY = os.environ.get("RUNPOD_API_KEY", "")
API = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list"
EP = "https://api.runpod.ai/v2/wan-2-2-i2v-720"
NOMI = os.environ.get("DACHA", "flarida").lower()
# rasm raqami -> kamera harakati (master prompt asosida). Ko'pi bilan 6 ta.
REJA = json.load(open(os.path.join(os.path.dirname(__file__), "reja.json")))[:6]
IDX = [r["rasm"] for r in REJA]
STIL = (" Luxury real estate cinematic tour, professional gimbal stabilization, wide-angle lens, realistic camera physics, "
        "photorealistic, natural lighting, sharp architectural details, preserve original architecture, furniture and room layout, "
        "nothing in the scene moves except the camera.")
NEG = "people, text, watermark, warping, distorted furniture, bending walls, melting, morphing, flicker, CGI look, cartoon, shaky camera, extra objects"

def req(url, data=None):
    h = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    r = urllib.request.Request(url, data=json.dumps(data).encode() if data else None, headers=h)
    with urllib.request.urlopen(r, timeout=120) as f:
        return json.load(f)

if not KEY:
    sys.exit("RUNPOD_API_KEY secret yo'q")
with urllib.request.urlopen(API, timeout=60) as f:
    items = json.load(f)["items"]
e = next(i for i in items if NOMI in json.dumps(i, ensure_ascii=False).lower())
rasm = e["rasmlar"]
print(f"Dacha #{e['id']}: {len(rasm)} rasm; tanlandi {IDX}")
os.makedirs("out", exist_ok=True)
jami = 0.0
for n, (i, r) in enumerate(zip(IDX, REJA), 1):
    url = rasm[i]
    print(f"[{n}] rasm {i}: {url}")
    j = req(f"{EP}/run", {"input": {"prompt": r["kamera"] + STIL, "negative_prompt": NEG, "image": url,
            "num_inference_steps": 30, "duration": 5, "size": "720*1280", "guidance": 5, "seed": 42,
            "enable_safety_checker": True}})
    jid = j["id"]
    for _ in range(120):  # 20 daqiqagacha
        time.sleep(10)
        s = req(f"{EP}/status/{jid}")
        if s["status"] in ("COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"):
            break
    print(f"    holat: {s['status']}")
    if s["status"] != "COMPLETED":
        print(json.dumps(s)[:500]); continue
    out = s["output"]
    jami += float(out.get("cost") or 0)
    urllib.request.urlretrieve(out["result"], f"out/yangi-{n}-rasm{i:02d}.mp4")
    print(f"Jami xarajat: ${jami:.2f}")
