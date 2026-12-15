"""RunPod yordamchi (GitHub Actions'da ishlaydi). Kalit faqat secret'dan olinadi, ekranga chiqmaydi.
Rejimlar: tekshir (bepul: ruxsat + videokarta bormi), pod (doimiy disk + videokarta, kliplar)."""
import json, os, sys, time, base64, urllib.request, urllib.error
KEY = os.environ["RUNPOD_API_KEY"]
REST = "https://rest.runpod.io/v1"
GQL = "https://api.runpod.io/graphql"
VOL_NAME = "dachalux-wan"; VOL_GB = 40
DCS = ["EU-RO-1", "EU-SE-1", "EU-CZ-1", "US-KS-2", "US-TX-3", "CA-MTL-1", "EU-NL-1"]
GPUS = ["NVIDIA GeForce RTX 4090", "NVIDIA L40S", "NVIDIA RTX A6000", "NVIDIA A40", "NVIDIA L40", "NVIDIA RTX 6000 Ada Generation", "NVIDIA GeForce RTX 5090"]

def call(method, url, data=None):
    h = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    r = urllib.request.Request(url, method=method, data=json.dumps(data).encode() if data is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=60) as f:
            b = f.read(); return f.status, (json.loads(b) if b else {})
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:400]

def stock():
    q = "query { gpuTypes { id memoryInGb " + " ".join(
        f'{d.replace("-", "_")}: lowestPrice(input: {{gpuCount: 1, dataCenterId: "{d}", secureCloud: true}}) {{ stockStatus uninterruptablePrice }}'
        for d in DCS) + " } }"
    st, j = call("POST", GQL, {"query": q})
    if st != 200 or "data" not in j: print("GraphQL:", st, str(j)[:300]); return {}
    res = {}
    for g in j["data"]["gpuTypes"]:
        if g["id"] not in GPUS: continue
        for d in DCS:
            lp = g.get(d.replace("-", "_")) or {}
            if lp.get("stockStatus"):
                res.setdefault(d, []).append((g["id"], lp["stockStatus"], lp.get("uninterruptablePrice")))
    return res

def tekshir():
    for name, url in [("pods", f"{REST}/pods"), ("networkvolumes", f"{REST}/networkvolumes")]:
        st, j = call("GET", url); print(f"{name}: HTTP {st}", (f"{len(j)} ta" if isinstance(j, list) else str(j)[:200]))
    for d, lst in stock().items():
        print(d, "|", "; ".join(f"{g.replace('NVIDIA ','')} {s} ${p}/soat" for g, s, p in lst))

def best_dc():
    s = stock(); score = {"High": 3, "Medium": 2, "Low": 1}
    best = max(s.items(), key=lambda kv: sum(score.get(x[1], 0) for x in kv[1] if x[0] in GPUS[:3]) * 10 + len(kv[1]), default=(None, []))
    return best[0], s

def volume():
    st, vols = call("GET", f"{REST}/networkvolumes")
    if st != 200: sys.exit(f"disk ro'yxati: {st} {vols}")
    for v in vols:
        if v.get("name") == VOL_NAME: print("Disk bor:", v.get("dataCenterId"), v.get("size"), "GB"); return v
    dc, s = best_dc(); print("Tanlangan markaz:", dc, s.get(dc))
    if not dc: sys.exit("videokarta topilmadi")
    st, v = call("POST", f"{REST}/networkvolumes", {"name": VOL_NAME, "size": VOL_GB, "dataCenterId": dc})
    if st not in (200, 201): sys.exit(f"disk yaratilmadi: {st} {v}")
    print("Disk yaratildi:", dc, VOL_GB, "GB (oyiga ~$%.2f)" % (VOL_GB * 0.07)); return v

def pod(jobs, branch):
    v = volume()
    env = {"JOB": base64.b64encode(json.dumps(jobs).encode()).decode(), "RP_KEY": KEY,
           "HF_HOME": "/workspace/hf", "PIP_CACHE_DIR": "/workspace/pip", "HF_HUB_ENABLE_HF_TRANSFER": "1"}
    src = f"https://raw.githubusercontent.com/luxdachalar-collab/dachalux-ijara/{branch}/ai-video/pod_ish.py"
    cmd = f"python3 -c \"import urllib.request as u; open('/pod_ish.py','wb').write(u.urlopen('{src}').read())\" && python3 -u /pod_ish.py"
    body = {"name": "dachalux-wan-sinov", "imageName": "pytorch/pytorch:2.7.1-cuda12.8-cudnn9-runtime",
            "cloudType": "SECURE", "gpuTypeIds": GPUS, "gpuTypePriority": "custom", "gpuCount": 1,
            "networkVolumeId": v["id"], "containerDiskInGb": 30, "volumeInGb": 0,
            "ports": ["8000/http"], "env": env, "dockerStartCmd": ["bash", "-c", cmd]}
    st, p = call("POST", f"{REST}/pods", body)
    if st not in (200, 201): sys.exit(f"videokarta olinmadi: {st} {p}")
    pid = p["id"]; narx = p.get("costPerHr"); t0 = time.time()
    print("Videokarta:", (p.get("gpu") or {}).get("displayName", "?"), f"${narx}/soat")
    open("pod_id.txt", "w").write(pid)
    base = f"https://{pid}-8000.proxy.runpod.net"
    holat = ""
    try:
        while time.time() - t0 < 80 * 60:
            time.sleep(30)
            try:
                holat = urllib.request.urlopen(f"{base}/holat.txt", timeout=20).read().decode().strip()
            except Exception:
                holat = "(ochilmoqda)"
            print(f"{int((time.time()-t0)/60):3d} daq: {holat[-200:]}", flush=True)
            if holat.startswith("TAYYOR") or holat.startswith("XATO"): break
        os.makedirs("ai-video/natija/pod", exist_ok=True)
        for n in ["log.txt"] + [j["nomi"] + ".mp4" for j in jobs]:
            try:
                urllib.request.urlretrieve(f"{base}/{n}", f"ai-video/natija/pod/{n}"); print("olindi:", n)
            except Exception as e:
                print("olinmadi:", n, e)
    finally:
        st, _ = call("DELETE", f"{REST}/pods/{pid}")
        daq = (time.time() - t0) / 60
        print(f"Videokarta O'CHIRILDI (HTTP {st}). Ishladi {daq:.0f} daqiqa, taxminan ${(narx or 0)*daq/60:.2f}")

if __name__ == "__main__":
    m = sys.argv[1]
    if m == "tekshir": tekshir()
    if m == "pod":
        reja = json.load(open("ai-video/reja.json"))
        items = json.load(urllib.request.urlopen("https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list", timeout=60))["items"]
        e = next(i for i in items if "flarida" in json.dumps(i, ensure_ascii=False).lower())
        jobs = [{"nomi": f"pod-{n}-rasm{r['rasm']:02d}", "rasm": e["rasmlar"][r["rasm"]], "kamera": r["kamera"]} for n, r in enumerate(reja, 1)]
        pod(jobs, sys.argv[2])
