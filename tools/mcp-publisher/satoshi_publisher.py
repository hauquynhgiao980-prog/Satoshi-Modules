"""Satoshi publisher: additive FastMCP tools for the existing Foundry VDS service.
All staging stays under Data/satoshi-publisher; no world or installed-module writes.
"""
from __future__ import annotations

import hashlib
import ipaddress
import json
import logging
import os
import re
import shutil
import socket
import stat
import tempfile
import time
import zipfile
from pathlib import Path, PurePosixPath
from typing import Literal
from typing_extensions import TypedDict, NotRequired
from urllib.parse import urlsplit, urljoin, quote

import httpx
from mcp.types import ToolAnnotations

REPO = "hauquynhgiao980-prog/Satoshi-Modules"
API = "https://api.github.com/repos/" + REPO
RAW = "https://raw.githubusercontent.com/" + REPO + "/install/"
MAX_FILE = 1024**3
MAX_EXPANDED = 4 * 1024**3
RESERVE = 3 * 1024**3
CHUNK = 1024**2
VERSION = "0.1.0"
DEFAULT_HOSTS = "oaiusercontent.com,openai.com,chatgpt.com,blob.core.windows.net"
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)


class ChatFile(TypedDict):
    download_url: str
    file_id: str
    mime_type: NotRequired[str]
    file_name: NotRequired[str]


def _fail(message):
    raise ValueError(message)


def _identity(module_id, version):
    if not re.fullmatch(r"satoshi-[a-z0-9][a-z0-9-]{0,62}", module_id) or module_id == "satoshi-live":
        _fail("Only Satoshi-Modules package IDs are allowed; satoshi-live is separate.")
    if not re.fullmatch(r"[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}(?:-[a-z0-9.-]{1,40})?", version):
        _fail("Expected a version such as 0.3.0.")
    return module_id + "-v" + version, module_id + "-" + version + ".zip"


def _basename(name):
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9._-]{0,179}", name or "") or ".." in name:
        _fail("Specify an ASCII file name without a path, e.g. satoshi-clearing-0.3.0.zip.")
    return name


def _under(path, root):
    return path == root or root in path.parents


def _directory(data, *parts, create=True):
    path = data.joinpath(*parts)
    if not _under(path.resolve(), data) or any(p.is_symlink() for p in [path, *path.parents] if _under(p, data)):
        _fail("Symlinks and paths outside the staging area are not allowed.")
    if create:
        path.mkdir(parents=True, exist_ok=True)
    return path


def _sha(path):
    digest = hashlib.sha256()
    with path.open("rb") as f:
        while chunk := f.read(CHUNK):
            digest.update(chunk)
    return digest.hexdigest()


def _space(path, extra=0):
    if shutil.disk_usage(path).free - extra < RESERVE:
        _fail("Not enough disk space; 3 GiB reserve is required.")


def _allowed_url(url):
    try:
        p = urlsplit(url)
        host = (p.hostname or "").lower().rstrip(".")
        if p.scheme != "https" or not host or p.username or p.password or p.port not in (None, 443):
            _fail("File download requires HTTPS on port 443.")
    except ValueError:
        _fail("Invalid HTTPS file URL.")
    hosts = [h.strip().lower().lstrip(".") for h in os.environ.get("SATOSHI_FILE_HOSTS", DEFAULT_HOSTS).split(",") if h.strip()]
    if not any(host == h or host.endswith("." + h) for h in hosts):
        _fail("File host is not allowlisted: " + host)
    try:
        addrs = {a[4][0] for a in socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)}
        if not addrs or any(not ipaddress.ip_address(a).is_global for a in addrs):
            _fail("File host must resolve only to public IP addresses.")
    except OSError:
        _fail("Could not resolve file host.")
    return url


def _download(file, dest, expected):
    if not file.get("file_id"):
        _fail("Select a ChatGPT attachment using the file input, not a local path.")
    url = file["download_url"]
    if expected and not re.fullmatch(r"[a-fA-F0-9]{64}", expected):
        _fail("Invalid expected SHA-256.")
    if dest.exists():
        _fail("Destination exists; use a different file name.")
    digest = hashlib.sha256()
    total = 0
    start = time.monotonic()
    fd, tmpname = tempfile.mkstemp(prefix=".upload-", dir=dest.parent)
    tmp = Path(tmpname)
    try:
        with os.fdopen(fd, "wb") as out, httpx.Client(
            timeout=httpx.Timeout(90, connect=20), follow_redirects=False, trust_env=False
        ) as client:
            for redirect in range(6):
                _allowed_url(url)
                with client.stream("GET", url, headers={"Accept-Encoding": "identity"}) as response:
                    if response.status_code in (301, 302, 303, 307, 308):
                        if not response.headers.get("location") or redirect == 5:
                            _fail("Invalid or excessive file redirects.")
                        url = urljoin(url, response.headers["location"])
                        continue
                    if response.status_code != 200:
                        _fail("File download returned HTTP " + str(response.status_code) + "; reselect the attachment if the link expired.")
                    length = response.headers.get("content-length")
                    if length and length.isdecimal():
                        if int(length) > MAX_FILE:
                            _fail("File exceeds the 1 GiB limit.")
                        _space(dest.parent, int(length))
                    for chunk in response.iter_bytes(CHUNK):
                        total += len(chunk)
                        if total > MAX_FILE or time.monotonic() - start > 900:
                            _fail("File size or time limit exceeded.")
                        _space(dest.parent, len(chunk))
                        out.write(chunk)
                        digest.update(chunk)
                    if length and length.isdecimal() and not response.headers.get("content-encoding") and total != int(length):
                        _fail("File size does not match Content-Length.")
                    break
            out.flush()
            os.fsync(out.fileno())
        hexdigest = digest.hexdigest()
        if total == 0:
            _fail("Empty file.")
        if expected and hexdigest != expected.lower():
            _fail("SHA-256 mismatch; nothing saved.")
        os.chmod(tmp, 0o600)
        os.link(tmp, dest)  # Atomic no-overwrite publication.
        return {"bytes": total, "sha256": hexdigest}
    except httpx.HTTPError:
        _fail("HTTPS transfer failed; reselect the attachment and try again. Signed URL omitted.")
    finally:
        tmp.unlink(missing_ok=True)


def _archive_path(name):
    if not name or "\\" in name or name.startswith("/") or ":" in name or any(x in (".", "..") for x in name.rstrip("/").split("/")):
        _fail("Unsafe path in package: " + name[:120])
    return PurePosixPath(name)


def _inspect_package(path, module_id, version):
    tag, filename = _identity(module_id, version)
    if path.is_symlink() or not path.is_file() or path.stat().st_size > MAX_FILE:
        _fail("ZIP is missing, a symlink, or larger than 1 GiB.")
    try:
        with zipfile.ZipFile(path) as z:
            infos = z.infolist()
            if len(infos) > 50000 or sum(i.file_size for i in infos) > MAX_EXPANDED:
                _fail("Package exceeds the uncompressed size or file-count limit.")
            names = set()
            for i in infos:
                _archive_path(i.filename)
                mode = i.external_attr >> 16
                if stat.S_IFMT(mode) not in (0, stat.S_IFREG, stat.S_IFDIR) or i.flag_bits & 1:
                    _fail("Symlink, special file or encrypted entry in ZIP.")
                if i.filename in names:
                    _fail("Duplicate ZIP entry.")
                names.add(i.filename)
            if "module.json" not in names or z.getinfo("module.json").file_size > 256000:
                _fail("Expected module.json at ZIP root.")
            manifest = json.loads(z.read("module.json"))
            if manifest.get("id") != module_id or manifest.get("version") != version:
                _fail("Module ID or version mismatch.")
            expected = "https://github.com/" + REPO + "/releases/download/" + tag + "/" + filename
            if manifest.get("download") != expected or manifest.get("manifest") != RAW + module_id + "/module.json":
                _fail("Manifest must contain the stable manifest URL and the matching GitHub Releases download URL.")
            for key in ("esmodules", "scripts", "styles"):
                for item in manifest.get(key, []):
                    if item not in names:
                        _fail("Missing manifest resource: " + str(item))
            for pack in manifest.get("packs", []):
                base = str(_archive_path(pack["path"])).rstrip("/") + "/"
                if base + "CURRENT" not in names:
                    _fail("Missing compiled LevelDB pack: " + base)
                current = z.read(base + "CURRENT").decode("ascii").strip()
                if not re.fullmatch(r"MANIFEST-[0-9]+", current) or base + current not in names:
                    _fail("Invalid LevelDB CURRENT: " + base)
                if not any(n.startswith(base) and re.search(r"/[0-9]+\.(?:ldb|log|sst)$", n) for n in names):
                    _fail("No LevelDB data in " + base)
            bad = z.testzip()
            if bad:
                _fail("ZIP CRC error in " + bad)
    except (zipfile.BadZipFile, UnicodeError, KeyError, json.JSONDecodeError):
        _fail("Invalid ZIP or module manifest.")
    return {"bytes": path.stat().st_size, "sha256": _sha(path), "files": len(names), "manifest": manifest}


def _credential():
    folder = os.environ.get("CREDENTIALS_DIRECTORY")
    if not folder:
        _fail("GitHub credential is not configured in the MCP systemd service.")
    path = Path(folder) / "satoshi-github.token"
    try:
        token = path.read_text().strip()
    except OSError:
        _fail("GitHub credential is missing.")
    if not token or len(token) > 1024 or any(c.isspace() for c in token):
        _fail("Invalid GitHub credential.")
    return token


def _github():
    return httpx.Client(
        headers={"Authorization": "Bearer " + _credential(), "Accept": "application/vnd.github+json",
                 "X-GitHub-Api-Version": "2022-11-28"},
        timeout=httpx.Timeout(180, connect=20), follow_redirects=False, trust_env=False
    )


def _response(r, codes=(200,)):
    if r.status_code not in codes:
        _fail("GitHub API HTTP " + str(r.status_code) + "; check repository permissions or release state.")
    try:
        return r.json()
    except ValueError:
        _fail("GitHub returned invalid JSON.")


def _find_release(client, tag):
    # List includes drafts when the credential has push access.
    for page in range(1, 21):
        releases = _response(client.get(API + "/releases", params={"per_page": 100, "page": page}))
        matches = [r for r in releases if r.get("tag_name") == tag]
        if len(matches) > 1:
            _fail("Duplicate release tag.")
        if matches:
            return matches[0]
        if len(releases) < 100:
            return None
    _fail("Release list too long; inspect GitHub manually.")


def _assets(client, release_id):
    items = []
    for page in range(1, 21):
        batch = _response(client.get(API + "/releases/" + str(release_id) + "/assets", params={"per_page": 100, "page": page}))
        items.extend(batch)
        if len(batch) < 100:
            return items
    _fail("Too many release assets.")


def register(mcp, root):
    """Call before mcp.streamable_http_app(); does not change existing tools."""
    data = (Path(root).resolve() / "Data").resolve()
    staging = _directory(data, "satoshi-publisher", create=False)
    RO = ToolAnnotations(readOnlyHint=True, destructiveHint=False, openWorldHint=False)
    WR = ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=False)
    NET = ToolAnnotations(readOnlyHint=False, destructiveHint=False, openWorldHint=True)

    @mcp.tool(annotations=RO)
    def publisher_status() -> dict:
        """Check Satoshi publisher version, staging location and GitHub credential presence without revealing secrets."""
        try:
            _credential()
            configured = True
        except ValueError:
            configured = False
        return {"version": VERSION, "repo": REPO, "staging": "Data/satoshi-publisher",
                "max_file_bytes": MAX_FILE, "github_credential_configured": configured}

    @mcp.tool(meta={"openai/fileParams": ["file"]}, annotations=NET)
    def upload_file(file: ChatFile, name: str, expected_sha256: str = "") -> dict:
        """Receive a selected ChatGPT attachment via its temporary download URL, up to 1 GiB. Saves only in Data/satoshi-publisher/inbox, never overwrites. Do not pass an invented URL or local sandbox path."""
        name = _basename(name)
        inbox = _directory(data, "satoshi-publisher", "inbox")
        dest = inbox / name
        info = _download(file, dest, expected_sha256)
        return {"path": "Data/satoshi-publisher/inbox/" + name, **info}

    @mcp.tool(annotations=WR)
    def build_module(module_id: str, version: str) -> dict:
        """ZIP an already prepared Satoshi module from Data/satoshi-publisher/workspaces/<module_id>. Requires compiled LevelDB packs; never runs shell commands or touches the live modules. Saves a new ZIP to artifacts."""
        _, filename = _identity(module_id, version)
        src = _directory(data, "satoshi-publisher", "workspaces", module_id, create=False)
        if not src.is_dir():
            _fail("Module workspace missing.")
        outdir = _directory(data, "satoshi-publisher", "artifacts")
        dest = outdir / filename
        if dest.exists():
            _fail("Artifact already exists.")
        paths = []
        total = 0
        for parent, dirs, files in os.walk(src, followlinks=False):
            dirs.sort()
            for name in dirs + files:
                if (Path(parent) / name).is_symlink():
                    _fail("Symlink in workspace.")
            dirs[:] = [d for d in dirs if not d.startswith(".") and d != "node_modules"]
            for name in sorted(files):
                if name.startswith(".") or name in ("LOCK", "LOG", "LOG.old"):
                    continue
                p = Path(parent) / name
                if not p.is_file():
                    _fail("Non-regular file in workspace.")
                paths.append(p)
                total += p.stat().st_size
                if total > MAX_EXPANDED or len(paths) > 50000:
                    _fail("Workspace too large.")
        _space(outdir, total)
        fd, tmpname = tempfile.mkstemp(prefix=".build-", suffix=".zip", dir=outdir)
        os.close(fd)
        tmp = Path(tmpname)
        try:
            with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=3) as z:
                for p in paths:
                    z.write(p, p.relative_to(src).as_posix())
            info = _inspect_package(tmp, module_id, version)
            os.link(tmp, dest)
            return {"path": "Data/satoshi-publisher/artifacts/" + filename, **info}
        finally:
            tmp.unlink(missing_ok=True)

    @mcp.tool(annotations=NET)
    def github_release(module_id: str, version: str) -> dict:
        """Create or find a DRAFT GitHub release for a Satoshi module in the fixed public Satoshi-Modules repo. Does not publish the draft or change the stable manifest."""
        tag, filename = _identity(module_id, version)
        try:
            with _github() as client:
                release = _find_release(client, tag)
                if release is None:
                    release = _response(client.post(API + "/releases", json={
                        "tag_name": tag, "target_commitish": "main", "name": module_id + " " + version,
                        "body": "Satoshi Workshop package " + version, "draft": True, "prerelease": False,
                    }), (201,))
                return {"tag": tag, "draft": release["draft"], "release_url": release["html_url"], "expected_asset": filename}
        except httpx.HTTPError:
            _fail("GitHub request failed; inspect the release before retrying.")

    @mcp.tool(annotations=NET)
    def github_upload_asset(module_id: str, version: str,
                            source: Literal["inbox", "artifacts"],
                            confirm_publication: bool = False) -> dict:
        """Upload a validated Satoshi module ZIP as a GitHub Release asset. Requires an existing draft. Set confirm_publication=true ONLY with the owner's explicit approval to expose this exact archive publicly; after size and SHA-256 verification, publishes the draft. No asset replacement or manifest promotion."""
        tag, filename = _identity(module_id, version)
        folder = _directory(data, "satoshi-publisher", source, create=False)
        package = folder / filename
        info = _inspect_package(package, module_id, version)
        if not confirm_publication:
            _fail("Explicit approval of public release is required before uploading. Pass confirm_publication=true only after owner approval.")
        digest = "sha256:" + info["sha256"]
        try:
            with _github() as client:
                release = _find_release(client, tag)
                if not release:
                    _fail("Create the release draft with github_release first.")
                rid = int(release["id"])
                assets = [a for a in _assets(client, rid) if a.get("name") == filename]
                if len(assets) > 1:
                    _fail("Duplicate release assets.")
                if assets:
                    asset = assets[0]
                else:
                    if not release["draft"]:
                        _fail("Existing public release is immutable through this tool; use a new version.")
                    upload = "https://uploads.github.com/repos/" + REPO + "/releases/" + str(rid) + "/assets"
                    with package.open("rb") as f:
                        asset = _response(client.post(upload, params={"name": filename},
                            headers={"Content-Type": "application/zip", "Content-Length": str(info["bytes"])},
                            content=iter(lambda: f.read(CHUNK), b"")), (201,))
                if asset.get("state") != "uploaded" or asset.get("size") != info["bytes"] or asset.get("digest") != digest:
                    _fail("GitHub asset digest or size not confirmed. Draft was not published; inspect the asset manually.")
                if release["draft"]:
                    release = _response(client.patch(API + "/releases/" + str(rid), json={"draft": False}))
                if release.get("draft"):
                    _fail("Release remains a draft.")
                expected_url = "https://github.com/" + REPO + "/releases/download/" + tag + "/" + filename
                if asset.get("browser_download_url") != expected_url:
                    _fail("Unexpected asset URL; stable manifest not changed.")
                return {"tag": tag, "draft": False, "download": expected_url, "bytes": info["bytes"],
                        "sha256": info["sha256"], "manifest": info["manifest"],
                        "note": "Verify a public download, then promote the stable manifest using GitHub MCP."}
        except httpx.HTTPError:
            _fail("GitHub transfer failed; inspect the draft and asset before retrying.")
