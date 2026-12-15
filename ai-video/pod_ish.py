"""RunPod videokartasida ishlaydi: Wan2.2 TI2V-5B bilan rasm -> 5 soniyalik video.
Model birinchi safar HuggingFace'dan olinadi va /workspace (doimiy disk) ga bf16 qilib saqlanadi.
Natija 8000-portda ko'rsatiladi; GitHub Actions olib ketadi va videokartani o'chiradi."""
import os, sys, json, base64, time, threading, subprocess, traceback, functools, http.server, urllib.request
OUT = "/out"; os.makedirs(OUT, exist_ok=True)
LOG = open(f"{OUT}/log.txt", "a", buffering=1)
def holat(m):
    print(m, flush=True); LOG.write(time.strftime("%H:%M:%S ") + m + "\n")
    open(f"{OUT}/holat.txt", "w").write(m)
srv = http.server.ThreadingHTTPServer(("0.0.0.0", 8000), functools.partial(http.server.SimpleHTTPRequestHandler, directory=OUT))
threading.Thread(target=srv.serve_forever, daemon=True).start()
def ozi_ochir():  # Actions o'chirmasa ham 25 daqiqadan keyin o'zini o'chiradi
    time.sleep(25 * 60)
    try:
        r = urllib.request.Request(f"https://api.runpod.io/v2/pods/{os.environ['RUNPOD_POD_ID']}", method="DELETE",
                                   headers={"Authorization": f"Bearer {os.environ['RP_KEY']}"})
        urllib.request.urlopen(r, timeout=30)
    except Exception as e:
        LOG.write(f"o'zini o'chira olmadi: {e}\n")
try:
    jobs = json.loads(base64.b64decode(os.environ["JOB"]))
    holat(f"BOSHLANDI: {len(jobs)} klip")
    t = time.time()
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", "diffusers @ https://github.com/huggingface/diffusers/archive/refs/heads/main.zip",
                    "transformers", "accelerate", "ftfy", "sentencepiece", "protobuf", "imageio", "imageio-ffmpeg",
                    "hf_transfer", "pillow", "numpy"], check=True)
    holat(f"kutubxonalar o'rnatildi ({time.time()-t:.0f}s)")
    import torch, numpy as np
    from PIL import Image
    from diffusers import AutoencoderKLWan, WanImageToVideoPipeline
    from diffusers.utils import export_to_video
    holat(f"GPU: {torch.cuda.get_device_name(0)}, {torch.cuda.get_device_properties(0).total_memory/1e9:.0f} GB")
    LOCAL = "/workspace/wan22-ti2v-5b-bf16"
    t = time.time()
    if os.path.exists(f"{LOCAL}/model_index.json"):
        src = LOCAL; holat("model doimiy diskdan ochilmoqda")
    else:
        src = "Wan-AI/Wan2.2-TI2V-5B-Diffusers"; os.environ["HF_HOME"] = "/root/hf"; holat("model birinchi marta yuklanmoqda (HuggingFace)")
    vae = AutoencoderKLWan.from_pretrained(src, subfolder="vae", torch_dtype=torch.float32)
    pipe = WanImageToVideoPipeline.from_pretrained(src, vae=vae, torch_dtype=torch.bfloat16)
    holat(f"model ochildi ({time.time()-t:.0f}s)")
    if src != LOCAL:
        t = time.time(); pipe.save_pretrained(LOCAL); holat(f"model doimiy diskka saqlandi ({time.time()-t:.0f}s)")
    pipe.enable_model_cpu_offload()
    try: pipe.vae.enable_tiling()
    except Exception as e: LOG.write(f"vae tiling yo'q: {e}\n")
    H, W = 1280, 704  # 9:16
    STIL = (" Luxury real estate cinematic tour, professional gimbal stabilization, wide-angle lens, realistic camera physics, "
            "photorealistic, natural lighting, sharp architectural details, preserve original architecture, furniture and room layout, "
            "nothing in the scene moves except the camera.")
    NEG = ("people, text, watermark, warping, distorted furniture, bending walls, melting, morphing, flicker, CGI look, cartoon, "
           "shaky camera, extra objects, static, still picture, blurred details, worst quality, low quality, jpeg artifacts")
    for n, j in enumerate(jobs, 1):
        t = time.time()
        img = Image.open(urllib.request.urlopen(j["rasm"], timeout=60)).convert("RGB")
        iw, ih = img.size; tw = int(ih * W / H)
        if tw < iw: img = img.crop(((iw - tw) // 2, 0, (iw - tw) // 2 + tw, ih))
        img = img.resize((W, H), Image.LANCZOS)
        holat(f"klip {n}/{len(jobs)} yasalmoqda")
        fr = pipe(image=img, prompt=j["kamera"] + STIL, negative_prompt=NEG, height=H, width=W, num_frames=121,
                  guidance_scale=5.0, num_inference_steps=30, generator=torch.Generator("cpu").manual_seed(42)).frames[0]
        export_to_video(fr, f"{OUT}/{j['nomi']}.mp4", fps=24)
        holat(f"klip {n}/{len(jobs)} tayyor ({time.time()-t:.0f}s)")
    holat("TAYYOR")
except Exception:
    LOG.write(traceback.format_exc()); holat("XATO: " + traceback.format_exc().strip().splitlines()[-1][:300])
threading.Thread(target=ozi_ochir, daemon=True).start()
time.sleep(26 * 60)
