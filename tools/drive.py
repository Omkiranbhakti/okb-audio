# list: write drive-list.json for a shared Drive folder (recursive, names + ids, no download)
# fetch: download file ids from jobs/fetch.txt ("<drive_id> <target_name.mp3>"), convert to 128k MP3
import sys, json, os, subprocess, gdown
mode = sys.argv[1]
if mode == "list":
    import re, html, urllib.request
    fid = re.search(r"folders/([\w-]+)", open("jobs/list.txt").read()).group(1)
    out = []
    def walk(fid, prefix):
        h = urllib.request.urlopen(urllib.request.Request(f"https://drive.google.com/embeddedfolderview?id={fid}", headers={"User-Agent": "Mozilla/5.0"})).read().decode("utf-8", "ignore")
        for m in re.finditer(r'<div class="flip-entry" id="entry-([\w-]+)".*?<div class="flip-entry-title">(.*?)</div>', h, re.S):
            i, name = m.group(1), html.unescape(m.group(2)).strip()
            if f"/drive/folders/{i}" in h: walk(i, prefix + name + "/")
            else: out.append({"id": i, "path": prefix + name})
    walk(fid, "")
    json.dump(out, open("drive-list.json", "w"), ensure_ascii=False, indent=1)
    print(len(out), "files")
else:
    os.makedirs("/tmp/dl", exist_ok=True)
    for line in open("jobs/fetch.txt", encoding="utf-8"):
        p = line.split()
        if len(p) < 2 or line.startswith("#"): continue
        fid, name = p[0], p[1]
        src = gdown.download(id=fid, output=f"/tmp/dl/{fid}", quiet=True)
        if not src: print("FAIL", fid); continue
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", src, "-vn", "-map_metadata", "-1",
                        "-codec:a", "libmp3lame", "-b:a", "128k", "-ar", "44100", name], check=True)
        print("OK", name, os.path.getsize(name))
