"""Writes song.json for ascii_world: your top song of the past month on Spotify.

    SPOTIFY_CLIENT_ID=... SPOTIFY_CLIENT_SECRET=... SPOTIFY_REFRESH_TOKEN=... \\
        python3 scripts/spotify.py <output.json>

"Past month" is Spotify's short_term range, about the last 4 weeks.
The refresh token comes from scripts/spotify_login.py and lasts 6 months.
"""
import base64
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

LABEL = "top song of the past month"
TOKEN_URL = "https://accounts.spotify.com/api/token"
TOP_URL = "https://api.spotify.com/v1/me/top/tracks?time_range=short_term&limit=1"


def call(req):
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        body = e.read().decode(errors="replace")
        hint = " (run scripts/spotify_login.py for a new refresh token)" if "invalid_grant" in body else ""
        raise SystemExit(f"Spotify error {e.code}: {body}{hint}")


def access_token():
    client_id, secret, refresh = (os.environ[k].strip() for k in (
        "SPOTIFY_CLIENT_ID", "SPOTIFY_CLIENT_SECRET", "SPOTIFY_REFRESH_TOKEN"))
    basic = base64.b64encode(f"{client_id}:{secret}".encode()).decode()
    body = call(urllib.request.Request(
        TOKEN_URL,
        data=urllib.parse.urlencode({"grant_type": "refresh_token", "refresh_token": refresh}).encode(),
        headers={"authorization": f"Basic {basic}"}))
    if body.get("refresh_token", refresh) != refresh:
        # the token itself stays out of the log, which is public on a public repo
        print("::warning::Spotify replaced the refresh token; run scripts/spotify_login.py for a new one")
    return body["access_token"]


def main(out):
    token = access_token()
    tracks = call(urllib.request.Request(TOP_URL, headers={"authorization": f"Bearer {token}"}))["items"]
    result = {}
    if tracks:
        track = tracks[0]
        covers = track["album"].get("images") or []
        result = {
            "label": LABEL,
            "title": track["name"],
            "artist": ", ".join(a["name"] for a in track["artists"]),
            "cover": max(covers, key=lambda i: i.get("width") or 0)["url"] if covers else "",
        }
    with open(out, "w") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
