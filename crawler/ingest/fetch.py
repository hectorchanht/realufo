import urllib.error, urllib.parse, urllib.request

def download(url: str, dest: str) -> int:
    from curl_cffi import requests
    r = requests.get(url, impersonate="chrome", timeout=600)  # whole transfer; some PDFs are 170+ MB
    r.raise_for_status()
    with open(dest, "wb") as f:
        f.write(r.content)
    return len(r.content)

def head_missing(url: str) -> bool:
    """True only when the server answers 404/410 (the file is not there). A timeout or
    5xx is not proof of absence, so callers that would overwrite never act on it."""
    try:
        urllib.request.urlopen(urllib.request.Request(urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~"),
                                                      method="HEAD"), timeout=20)
        return False
    except urllib.error.HTTPError as e:
        return e.code in (404, 410)
    except Exception:
        return False

def head_ok(url: str) -> bool:
    try:
        return urllib.request.urlopen(
            # R2 keys can contain raw spaces; urllib rejects them, so escape only
            # illegal chars (existing %XX escapes are kept)
            urllib.request.Request(urllib.parse.quote(url, safe=":/?#[]@!$&'()*+,;=%~"),
                                   method="HEAD"), timeout=20).status == 200
    except Exception:
        return False
