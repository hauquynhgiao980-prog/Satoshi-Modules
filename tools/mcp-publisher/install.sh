#!/usr/bin/env bash
# Run as root only after reviewing this exact revision.
set -euo pipefail
umask 077
APP=/opt/foundry-mcp
SERVICE=foundry-mcp
SERVER="$APP/server.py"
EXT="$APP/satoshi_publisher.py"
PY="$APP/venv/bin/python"
REV="$1"
[[ "$EUID" -eq 0 ]] || { echo "Run using sudo."; exit 1; }
[[ "$REV" =~ ^[0-9a-f]{40}$ ]] || { echo "Pass pinned Git commit SHA."; exit 1; }
[[ -f "$SERVER" && -x "$PY" ]] || { echo "Existing MCP installation not found; no changes."; exit 1; }
[[ ! -e "$EXT" ]] || { echo "Publisher already installed; no changes."; exit 1; }
RUN_USER="$(systemctl show "$SERVICE" -p User --value)"
[[ -n "$RUN_USER" && "$RUN_USER" != root ]] || { echo "Expected non-root MCP service; no changes."; exit 1; }
TMP="$(mktemp -d "$APP/.satoshi-install.XXXXXX")"
trap 'rm -rf "$TMP"' EXIT
curl -fsSLo "$TMP/satoshi_publisher.py" "https://raw.githubusercontent.com/hauquynhgiao980-prog/Satoshi-Modules/$REV/tools/mcp-publisher/satoshi_publisher.py"
"$PY" -m py_compile "$TMP/satoshi_publisher.py"
BACKUP="$SERVER.bak-satoshi-$(date -u +%Y%m%dT%H%M%SZ)"
cp -a "$SERVER" "$BACKUP"
install -o root -g root -m 0644 "$TMP/satoshi_publisher.py" "$EXT"
rollback() {
  cp -a "$BACKUP" "$SERVER"
  rm -f "$EXT"
  systemctl restart "$SERVICE" || true
  echo "Installation rolled back. Backup: $BACKUP"
}
# Test the actual MCP library in the service's virtualenv without reading secrets.
if ! runuser -u "$RUN_USER" -- "$PY" - "$APP" <<'PYTEST'
import asyncio, os, pathlib, sys, tempfile
# The invoking SSH session can be in /root, unreadable to the service user.
# FastMCP/Pydantic probes .env in cwd, so isolate the entire preflight.
sys.path.insert(0, sys.argv[1])
with tempfile.TemporaryDirectory(dir="/tmp", prefix="satoshi-preflight-") as d:
    os.chdir(d)
    from mcp.server.fastmcp import FastMCP
    from satoshi_publisher import register, ChatFile
    from pydantic import TypeAdapter
    pathlib.Path(d, "Data").mkdir()
    server = FastMCP("publisher-preflight")
    register(server, pathlib.Path(d))
    tools = asyncio.run(server.list_tools())
    byname = {t.name:t for t in tools}
    assert set(byname) == {"publisher_status","upload_file","build_module","github_release","github_upload_asset"}
    u = byname["upload_file"].model_dump(by_alias=True)
    assert u["_meta"]["openai/fileParams"] == ["file"], u
    s = TypeAdapter(ChatFile).json_schema()
    assert set(s["properties"]) == {"file_id","download_url","mime_type","file_name"}
    assert set(s["required"]) == {"file_id","download_url"}
    print("Preflight: five tools and file-input schema OK")
    os.chdir("/")
PYTEST
then
  rm -f "$EXT"
  echo "MCP library preflight failed. Original server untouched."
  exit 1
fi
# Insert additive registration only at the existing startup marker.
if ! "$PY" - "$SERVER" <<'PYPATCH'
import ast, pathlib, sys, os, stat, tempfile
p = pathlib.Path(sys.argv[1])
s = p.read_text(encoding="utf-8")
marker = 'if __name__ == "__main__":'
if s.count(marker) != 1 or "satoshi_publisher" in s:
    raise SystemExit("Unexpected startup structure; not patched")
ast.parse(s)
if not any((isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id=="ROOT" for t in n.targets)) or (isinstance(n, ast.AnnAssign) and isinstance(n.target, ast.Name) and n.target.id=="ROOT") for n in ast.parse(s).body):
    raise SystemExit("Existing ROOT definition not found; not patched")
new = s.replace(marker, "from satoshi_publisher import register as _register_satoshi_publisher\n_register_satoshi_publisher(mcp, ROOT)\n\n" + marker, 1)
ast.parse(new)
fd, name = tempfile.mkstemp(dir=p.parent)
with os.fdopen(fd, "w", encoding="utf-8") as f:
    f.write(new)
st = p.stat()
os.chmod(name, stat.S_IMODE(st.st_mode))
os.chown(name, st.st_uid, st.st_gid)
os.replace(name, p)
PYPATCH
then
  rm -f "$EXT"
  echo "Server layout check failed. Original server preserved."
  exit 1
fi
if ! systemctl restart "$SERVICE"; then rollback; exit 1; fi
sleep 3
if ! systemctl is-active --quiet "$SERVICE"; then rollback; exit 1; fi
echo "Publisher installed. Original MCP backed up: $BACKUP"
echo "Foundry service was not restarted. Refresh the existing ChatGPT plugin."
echo "To enable GitHub publication, configure a repository-scoped token using configure-github.sh."
