"""Gets the SPOTIFY_REFRESH_TOKEN that scripts/spotify.py needs. Run it on your own computer:

    python3 scripts/spotify_login.py

It asks for the app's client id and secret, opens Spotify's login page, and prints the
refresh token to save as a GitHub Actions secret. Tokens last 6 months, then run it again.
The app needs this redirect URI in its Spotify dashboard settings:
    http://127.0.0.1:8888/callback
"""
import base64
import json
import os
import secrets
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from getpass import getpass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = 8888
REDIRECT = f"http://127.0.0.1:{PORT}/callback"
SCOPE = "user-top-read"


def wait_for_code(client_id, state):
    answer = {}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urllib.parse.urlparse(self.path)
            query = dict(urllib.parse.parse_qsl(url.query))
            ours = url.path == "/callback" and query.get("state") == state
            if ours:
                answer.update(query)
            self.send_response(200 if ours else 404)
            self.send_header("content-type", "text/plain")
            self.end_headers()
            self.wfile.write(b"Done, go back to the terminal." if ours else b"Not found")

        def log_message(self, *args):  # keeps the login code out of the terminal
            pass

    # threaded, so an idle connection the browser opens can't block the real one
    with ThreadingHTTPServer(("127.0.0.1", PORT), Handler) as server:
        server.timeout = 1  # seconds between checks for an answer
        login = "https://accounts.spotify.com/authorize?" + urllib.parse.urlencode({
            "client_id": client_id, "response_type": "code", "redirect_uri": REDIRECT,
            "scope": SCOPE, "state": state})
        print(f"\nLog in to Spotify in your browser. If it didn't open, go to:\n{login}\n")
        webbrowser.open(login)
        while not answer:
            server.handle_request()
    if "code" not in answer:
        raise SystemExit(f"Spotify login failed: {answer.get('error')}")
    return answer["code"]


if __name__ == "__main__":
    client_id = (os.environ.get("SPOTIFY_CLIENT_ID") or input("Client ID: ")).strip()
    secret = (os.environ.get("SPOTIFY_CLIENT_SECRET") or getpass("Client secret (hidden): ")).strip()
    code = wait_for_code(client_id, secrets.token_urlsafe(16))
    basic = base64.b64encode(f"{client_id}:{secret}".encode()).decode()
    req = urllib.request.Request(
        "https://accounts.spotify.com/api/token",
        data=urllib.parse.urlencode({
            "grant_type": "authorization_code", "code": code, "redirect_uri": REDIRECT}).encode(),
        headers={"authorization": f"Basic {basic}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            token = json.load(r)["refresh_token"]
    except urllib.error.HTTPError as e:
        raise SystemExit(f"Spotify error {e.code}: {e.read().decode(errors='replace')}")
    print(f"SPOTIFY_REFRESH_TOKEN (keep it private):\n{token}")
