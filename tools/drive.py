# list: write drive-list.json for a shared Drive folder (recursive, names + ids, no download)
# fetch: download file ids from jobs/fetch.txt ("<drive_id> <target_name.mp3>"), convert to 128k MP3
import sys, json, os, subprocess, gdown
mode = sys.argv[1]
if mode == "list":
    url = open("jobs/list.txt").read().split()[0]
    files = gdown.download_folder(url, skip_download=True, quiet=True, remaining_ok=True) or []
    out = [{"id": f.id, "path": f.path} for f in files]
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
