"""Writes books.json for ascii_world from your Hardcover account.

    HARDCOVER_TOKEN=... python3 scripts/hardcover.py <output.json>

Shows, in order (anything missing is left out):
  - currently reading: the most recently started one
  - recently read: the most recently finished one
"""
import json
import os
import sys
import urllib.request

USER_ID = 203936         # your Hardcover user id
READING, READ = 2, 3     # Hardcover status ids

QUERY = """
query ($user: Int!) {
  user_books(where: {user_id: {_eq: $user}, status_id: {_in: [2, 3]}}) {
    status_id date_added last_read_date
    user_book_reads { started_at finished_at }
    book { title image { url } contributions { author { name } } }
  }
}"""


def fetch():
    token = os.environ["HARDCOVER_TOKEN"].strip().removeprefix("Bearer ").strip()
    req = urllib.request.Request(
        "https://api.hardcover.app/v1/graphql",
        data=json.dumps({"query": QUERY, "variables": {"user": USER_ID}}).encode(),
        headers={"content-type": "application/json", "authorization": f"Bearer {token}",
                 "user-agent": "portfolio-site-build"})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = json.load(r)
    if "data" not in body:
        raise SystemExit(f"Hardcover error: {body}")
    return body["data"]


def latest(*dates):
    return max((d for d in dates if d), default="")  # ISO dates sort as strings


def book(b):
    authors = [c["author"]["name"] for c in b.get("contributions") or [] if c.get("author")]
    return {
        "title": b["title"],
        "author": authors[0] if authors else "",
        "cover": (b.get("image") or {}).get("url") or "",
    }


def main(out):
    data = fetch()
    reading = read = None  # each: (date, book)
    for ub in data["user_books"]:
        reads = ub["user_book_reads"] or []
        if ub["status_id"] == READING:
            when = latest(*(r["started_at"] for r in reads)) or ub["date_added"] or ""
            if not reading or when > reading[0]:
                reading = (when, ub["book"])
        else:
            when = latest(ub["last_read_date"], *(r["finished_at"] for r in reads))
            if not read or when > read[0]:
                read = (when, ub["book"])

    books = []
    if reading:
        books.append({"label": "currently reading", **book(reading[1])})
    if read:
        books.append({"label": "recently read", **book(read[1])})

    result = {"books": books}
    with open(out, "w") as f:
        json.dump(result, f, indent=2, ensure_ascii=False)
    print(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main(sys.argv[1])
