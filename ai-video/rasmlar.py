"""Dacha rasmlarini (kichik nusxa) ai-video/rasmlar/ ga saqlaydi. Pul ketmaydi."""
import json, os, urllib.request
API = "https://xmuatfimdtuhpaitnwnt.supabase.co/functions/v1/dachalux-bot?api=list"
NOMI = os.environ.get("DACHA", "flarida").lower()
items = json.load(urllib.request.urlopen(API, timeout=60))["items"]
e = next(i for i in items if NOMI in json.dumps(i, ensure_ascii=False).lower())
os.makedirs("ai-video/rasmlar", exist_ok=True)
for i, u in enumerate(e["rasmlar"]):
    urllib.request.urlretrieve(u, f"ai-video/rasmlar/{i:02d}.jpg")
print(len(e["rasmlar"]), "rasm saqlandi")
