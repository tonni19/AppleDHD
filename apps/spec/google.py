"""A Google of its own for trying out syncing, on this computer only: signing in and the app folder of a Drive, kept in memory.

    python apps/spec/google.py [port]

The apps use it only in a test copy (Windows: DHD_HOME and DHD_GOOGLE=http://127.0.0.1:<port>). For the tests themselves:
    GET /_files        every file, unpacked       POST /_forget     the permission is taken back
    GET /_log          every request so far       POST /_down?n=3   the next n answers are 503
                                                   POST /_empty      every file is thrown away
"""
import base64
import hashlib
import json
import re
import sys
import threading
import time
import urllib.parse
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

SCOPE = "https://www.googleapis.com/auth/drive.appdata"
files, codes, passes, keys, log = {}, {}, set(), set(), []
lock, down = threading.Lock(), [0]


def iso():
    t = time.time()
    return time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime(t)) + f".{int(t * 1000) % 1000:03d}Z"


class Google(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def say(self, code, what=b"", kind="application/json", **more):
        body = what if isinstance(what, bytes) else json.dumps(what).encode()
        self.send_response(code)
        for k, v in {"Content-Type": kind, "Content-Length": str(len(body)), "Access-Control-Allow-Origin": "*", **more}.items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def any(self):
        u = urllib.parse.urlsplit(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        with lock:
            log.append(f"{self.command} {u.path}")
            self.answer(u.path, q, body)

    do_GET = do_POST = do_PATCH = do_DELETE = any

    def do_OPTIONS(self):                                     # a browser asks first whether it may
        self.say(204, **{"Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE", "Access-Control-Allow-Headers": "authorization, content-type"})

    def answer(self, path, q, body):
        if path == "/_files":
            return self.say(200, [{**f, "body": json.loads(zlib.decompress(f["body"], -15))} for f in files.values()])
        if path == "/_log":
            return self.say(200, log)
        if path == "/_forget":
            keys.clear(), passes.clear()
            return self.say(200, {})
        if path == "/_empty":
            files.clear()
            return self.say(200, {})
        if path == "/_down":
            down[0] = int(q["n"])
            return self.say(200, {})
        if down[0] > 0:
            down[0] -= 1
            return self.say(503, {"error": "backendError"})
        if path == "/auth":
            assert SCOPE in q["scope"] and q["response_type"] == "code" and q["state"], q
            code = f"code{len(codes)}"
            codes[code] = q
            return self.say(302, Location=f"{q['redirect_uri']}?state={urllib.parse.quote(q['state'])}&code={code}&scope={urllib.parse.quote(q['scope'])}")
        if path == "/token":
            return self.token(dict(urllib.parse.parse_qsl(body.decode())))
        if path == "/_pass":                                  # a phone gets its permission from Android and not from a browser
            passes.add("phone")
            return self.say(200, {"access_token": "phone"})
        if (self.headers.get("Authorization") or "")[7:] not in passes:
            return self.say(401, {"error": {"code": 401}})
        if path == "/drive/v3/about":
            return self.say(200, {"user": {"emailAddress": "somebody@example.com"}})
        m = re.fullmatch(r"(/upload)?/drive/v3/files(?:/([\w-]+))?", path)
        if not m:
            return self.say(404, {})
        up, fid = m.groups()
        if self.command == "GET" and not fid:
            assert q["spaces"] == "appDataFolder", q
            return self.say(200, {"files": [{k: f[k] for k in ("id", "name", "description", "modifiedTime")} for f in files.values()]})
        if self.command == "POST" and up and not fid:
            edge = re.search(r'boundary="?([^";]+)', self.headers["Content-Type"])[1].encode()
            parts = [p.split(b"\r\n\r\n", 1)[1] for p in body.split(b"--" + edge)[1:-1]]
            about = json.loads(parts[0])
            assert about["parents"] == ["appDataFolder"], about
            fid = f"f{len(log)}"
            files[fid] = {"id": fid, "name": about["name"], "description": about.get("description", ""), "modifiedTime": iso(), "body": parts[1][:-2]}
            return self.say(200, {"id": fid, "modifiedTime": files[fid]["modifiedTime"]})
        if fid not in files:
            return self.say(404, {"error": {"code": 404}})
        if self.command == "PATCH" or self.headers.get("X-HTTP-Method-Override") == "PATCH":
            files[fid].update(body=body, modifiedTime=iso())
            return self.say(200, {"id": fid, "modifiedTime": files[fid]["modifiedTime"]})
        if self.command == "DELETE":
            del files[fid]
            return self.say(204)
        if q.get("alt") == "media":
            return self.say(200, files[fid]["body"], "application/octet-stream")
        self.say(200, {"id": fid, "trashed": False})

    def token(self, f):
        if f["grant_type"] == "authorization_code":
            was = codes.pop(f["code"], None)
            check = base64.urlsafe_b64encode(hashlib.sha256(f["code_verifier"].encode()).digest()).rstrip(b"=").decode() if "code_verifier" in f else None
            if not was or was["redirect_uri"] != f["redirect_uri"] or was.get("code_challenge") != check:
                return self.say(400, {"error": "invalid_grant"})
            key = f"key{len(log)}"
            keys.add(key)
        else:
            key = f["refresh_token"]
            if key not in keys:
                return self.say(400, {"error": "invalid_grant"})
        ticket = f"pass{len(log)}"
        passes.add(ticket)
        who = base64.urlsafe_b64encode(json.dumps({"email": "somebody@example.com"}).encode()).rstrip(b"=").decode()
        self.say(200, {"access_token": ticket, "expires_in": 3599, "refresh_token": key, "scope": f"openid {SCOPE}", "id_token": f"x.{who}.x"})


class Server(ThreadingHTTPServer):
    def handle_error(self, request, client_address):       # an app that closes in the middle of an answer is nothing to report
        if not isinstance(sys.exc_info()[1], ConnectionError):
            super().handle_error(request, client_address)


if __name__ == "__main__":
    Server(("127.0.0.1", int(sys.argv[1]) if len(sys.argv) > 1 else 4870), Google).serve_forever()
