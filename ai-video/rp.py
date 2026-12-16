"""RunPod yordamchi (GitHub Actions'da ishlaydi). Kalit faqat secret'dan olinadi, ekranga chiqmaydi.
Rejimlar: tekshir (bepul: ruxsat + videokarta bormi), pod (doimiy disk + videokarta, kliplar)."""
import json, os, sys, time, base64, urllib.request, urllib.error
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/120 Safari/537.36"}
def oqi(url, timeout=30):
    return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()
KEY = os.environ["RUNPOD_API_KEY"]
API = "https://api.runpod.io/v2"
VOL_NAME = "dachalux-wan"; VOL_GB = 40
GPUS = ["NVIDIA GeForce RTX 4090", "NVIDIA L40S", "NVIDIA RTX A6000", "NVIDIA A40", "NVIDIA L40", "NVIDIA RTX 6000 Ada Generation", "NVIDIA GeForce RTX 5090"]

def call(method, url, data=None):
    h = {"Authorization": f"Bearer {KEY}", "Content-Type": "application/json"}
    r = urllib.request.Request(url, method=method, data=json.dumps(data).encode() if data is not None else None, headers=h)
    try:
        with urllib.request.urlopen(r, timeout=60) as f:
            b = f.read(); return f.status, (json.loads(b) if b else {})
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode()[:400]

def lst(j, *keys):
    if isinstance(j, list): return j
    for k in keys:
        if isinstance(j, dict) and isinstance(j.get(k), list): return j[k]
    return []

def stock():
    st, j = call("GET", f"{API}/catalog/datacenters?include=GPU_AVAILABILITY&networkVolumeTypes=STANDARD")
    if st != 200: print("markazlar:", st, str(j)[:300]); return {}
    res = {}
    for d in lst(j, "dataCenters"):
        g = [(a["id"], a["availability"]) for a in d.get("gpuAvailability") or [] if a["id"] in GPUS and a.get("availability") not in (None, "NONE")]
        if g: res[d["id"]] = g
    return res

def tekshir():
    for name, url in [("pods", f"{API}/pods"), ("network-volumes", f"{API}/network-volumes")]:
        st, j = call("GET", url); print(f"{name}: HTTP {st}", str(j)[:300] if st != 200 else "OK")
    st, j = call("GET", f"{API}/catalog/gpus")
    if st == 200:
        for g in lst(j, "gpus", "gpuTypes"):
            if g.get("id") in GPUS: print("narx:", {k: v for k, v in g.items() if "price" in k.lower() or k in ("id", "memory", "memoryInGb")})
    else: print("gpus:", st, str(j)[:200])
    for d, l in stock().items():
        print(d, "|", "; ".join(f"{g.replace('NVIDIA ','')} {a}" for g, a in l))

def best_dc():
    s = stock(); score = {"High": 3, "Medium": 2, "Low": 1}
    score = {"HIGH": 3, "MEDIUM": 2, "LOW": 1}
    best = max(s.items(), key=lambda kv: sum(score.get(x[1], 0) for x in kv[1] if x[0] in GPUS[:3]) * 10 + len(kv[1]), default=(None, []))
    return best[0], s

def volume():
    st, vols = call("GET", f"{API}/network-volumes")
    if st != 200: sys.exit(f"disk ro'yxati: {st} {vols}")
    for v in lst(vols, "networkVolumes", "volumes", "items"):
        if v.get("name") == VOL_NAME: print("Disk bor:", v.get("dataCenter"), v.get("size"), "GB"); return v
    dc, s = best_dc(); dc = "EU-RO-1" if "EU-RO-1" in s else dc; print("Tanlangan markaz:", dc, s.get(dc))
    if not dc: sys.exit("videokarta topilmadi")
    st, v = call("POST", f"{API}/network-volumes", {"name": VOL_NAME, "size": VOL_GB, "dataCenter": dc})
    if st not in (200, 201): sys.exit(f"disk yaratilmadi: {st} {v}")
    print("Disk yaratildi:", dc, VOL_GB, "GB (oyiga ~$%.2f)" % (VOL_GB * 0.07)); return v

def tozala():
    st, j = call("GET", f"{API}/pods")
    for p in lst(j, "pods", "items"):
        if p.get("name") == "dachalux-wan-sinov":
            st2, _ = call("DELETE", f"{API}/pods/{p['id']}"); print("eski videokarta o'chirildi:", st2)

def kuzat(jobs, pid, narx, t0, limit):
    base = f"https://{pid}-8000.proxy.runpod.net"; holat = ""
    try:
        while time.time() - t0 < limit:
            try: holat = oqi(f"{base}/holat.txt", 20).decode().strip()
            except Exception as e: holat = f"(ochilmoqda: {e})"
            print(f"{int((time.time()-t0)/60):3d} daq: {holat[-200:]}", flush=True)
            if holat.startswith("TAYYOR") or holat.startswith("XATO"): break
            time.sleep(30)
        os.makedirs("ai-video/natija/pod", exist_ok=True)
        for n in ["log.txt"] + [j["nomi"] + ".mp4" for j in jobs]:
            try: open(f"ai-video/natija/pod/{n}", "wb").write(oqi(f"{base}/{n}", 300)); print("olindi:", n)
            except Exception as e: print("olinmadi:", n, e)
    finally:
        st, _ = call("DELETE", f"{API}/pods/{pid}")
        print(f"Videokarta O'CHIRILDI (HTTP {st}). Bu kuzatuvda {(time.time()-t0)/60:.0f} daqiqa")

def pod(jobs, branch):
    tozala()
    v = volume()
    env = {"JOB": base64.b64encode(json.dumps(jobs).encode()).decode(), "RP_KEY": KEY,
           "PIP_CACHE_DIR": "/workspace/pip", "HF_HUB_ENABLE_HF_TRANSFER": "1"}
    src = f"https://raw.githubusercontent.com/luxdachalar-collab/dachalux-ijara/{branch}/ai-video/pod_ish.py"
    cmd = f"python3 -c \"import urllib.request as u; open('/pod_ish.py','wb').write(u.urlopen('{src}').read())\" && python3 -u /pod_ish.py"
    dc = v.get("dataCenter"); avail = dict(stock().get(dc, []))
    from datetime import datetime, timedelta, timezone
    stop_at = (datetime.now(timezone.utc) + timedelta(minutes=110)).strftime("%Y-%m-%dT%H:%M:%SZ")  # xavfsizlik: o'zi to'xtaydi
    p = None
    for g in sorted(GPUS, key=lambda g: GPUS.index(g)):
        if avail and avail.get(g) in (None, "NONE"): continue
        body = {"name": "dachalux-wan-sinov", "image": "pytorch/pytorch:2.7.1-cuda12.8-cudnn9-runtime",
                "cloud": "SECURE", "gpu": {"id": g, "count": 1}, "disk": 80, "dataCenterIds": [dc],
                "mounts": {"network": [{"volumeId": v["id"], "path": "/workspace"}]},
                "ports": ["8000/http"], "env": env, "cmd": ["bash", "-c", cmd], "stopAt": stop_at,
                "restarts": {"policy": "NEVER", "terminateOnExit": True}}
        st, p = call("POST", f"{API}/pods", body)
        print("urinish:", g, "HTTP", st, "" if st in (200, 201) else str(p)[:200])
        if st in (200, 201): break
        p = None
    if not p: sys.exit("videokarta olinmadi")
    pid = p["id"]; narx = p.get("cost"); t0 = time.time()
    print("Videokarta:", (p.get("gpu") or {}).get("id", "?"), f"${narx}/soat", dc)
    open("pod_id.txt", "w").write(pid)
    base = f"https://{pid}-8000.proxy.runpod.net"
    holat = ""
    try:
        while time.time() - t0 < 100 * 60:
            time.sleep(30)
            try:
                holat = oqi(f"{base}/holat.txt", 20).decode().strip()
            except Exception:
                holat = "(ochilmoqda)"
            print(f"{int((time.time()-t0)/60):3d} daq: {holat[-200:]}", flush=True)
            if holat.startswith("TAYYOR") or holat.startswith("XATO"): break
        os.makedirs("ai-video/natija/pod", exist_ok=True)
        for n in ["log.txt"] + [j["nomi"] + ".mp4" for j in jobs]:
            try:
                open(f"ai-video/natija/pod/{n}", "wb").write(oqi(f"{base}/{n}", 300)); print("olindi:", n)
            except Exception as e:
                print("olinmadi:", n, e)
    finally:
        st, _ = call("DELETE", f"{API}/pods/{pid}")
        daq = (time.time() - t0) / 60
        print(f"Videokarta O'CHIRILDI (HTTP {st}). Ishladi {daq:.0f} daqiqa, taxminan ${(narx or 0)*daq/60:.2f}")

if __name__ == "__main__":
    m = sys.argv[1]
    if m == "tekshir": tekshir()
    if m == "olish":
        reja = json.load(open("ai-video/reja.json"))
        jobs = [{"nomi": f"pod-{n}-rasm{r['rasm']:02d}"} for n, r in enumerate(reja, 1)]
        st, j = call("GET", f"{API}/pods")
        p = next((p for p in lst(j, "pods", "items") if p.get("name") == "dachalux-wan-sinov"), None)
        if not p: sys.exit("videokarta topilmadi")
        print("pod:", p.get("status"), p.get("startedAt"), p.get("cost"))
        kuzat(jobs, p["id"], p.get("cost"), time.time(), 60 * 60)
    if m == "ochir":  # hamma pullik narsani o'chirish: podlar, disklar, serverless endpointlar
        for nom, url, keys in [("pod", f"{API}/pods", ("pods", "items")), ("endpoint", f"{API}/endpoints", ("endpoints", "items")),
                               ("disk", f"{API}/network-volumes", ("networkVolumes", "volumes", "items"))]:
            st, j = call("GET", url); print(nom, "ro'yxati: HTTP", st)
            for x in lst(j, *keys):
                st2, r = call("DELETE", f"{url}/{x['id']}")
                print(f"{nom} o'chirildi:", x.get("name"), x.get("dataCenterId") or x.get("dataCenter") or "", "HTTP", st2, "" if st2 in (200, 204) else str(r)[:200])
        time.sleep(10)
        for nom, url, keys in [("pod", f"{API}/pods", ("pods", "items")), ("endpoint", f"{API}/endpoints", ("endpoints", "items")),
                               ("disk", f"{API}/network-volumes", ("networkVolumes", "volumes", "items"))]:
            st, j = call("GET", url); print(f"QOLDI {nom}:", len(lst(j, *keys)), "(HTTP", st, ")")
    if m == "holat":
        st, j = call("GET", f"{API}/pods")
        for p in lst(j, "pods", "items"):
            print("pod:", p.get("name"), p.get("status"), p.get("cost"), (p.get("gpu") or {}).get("id"), p.get("startedAt"))
            if p.get("name") == "dachalux-wan-sinov":
                for f in ("holat.txt", "log.txt"):
                    try: print(f, "::", oqi(f"https://{p['id']}-8000.proxy.runpod.net/{f}", 20).decode()[-1500:])
                    except Exception as e: print(f, "olinmadi:", e)
    if m == "pod":
        reja = json.load(open("ai-video/reja.json"))
        items = json.load(urllib.request.urlopen("https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list", timeout=60))["items"]
        e = next(i for i in items if "flarida" in json.dumps(i, ensure_ascii=False).lower())
        jobs = [{"nomi": f"pod-{n}-rasm{r['rasm']:02d}", "rasm": e["rasmlar"][r["rasm"]], "kamera": r["kamera"]} for n, r in enumerate(reja, 1)]
        pod(jobs, sys.argv[2])
