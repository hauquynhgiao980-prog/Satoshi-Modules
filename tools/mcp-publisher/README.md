# Satoshi Publisher MCP 0.1.0

Additive extension for the existing `/opt/foundry-mcp/server.py` Python FastMCP server. Existing auth, tools, live bridge and Foundry are unchanged. Requires installed Python SDK with `mcp.tool(meta=...)`, httpx and Pydantic. No new dependency installation during bootstrap.

## Install

Review files at the pinned revision. Run install.sh as root with that revision SHA. It backs up server.py, installs the extension, verifies the five tool schemas using the installed SDK as the MCP service user, inserts registration before the original startup block and restarts **foundry-mcp only**. It rolls back if startup fails. Refresh the existing custom MCP plugin in ChatGPT and start a new chat. No password or token should be sent to chat.

## GitHub

Create a fine-grained PAT with only the Satoshi-Modules repository selected and Contents: Read and write. Run configure-github.sh locally in an interactive SSH terminal. It stores the token root-only and supplies it to the service via systemd LoadCredential. It never writes secrets to Data or GitHub. No token is needed to test upload_file/build_module.

## Workflow

1. publisher_status
2. upload_file: attach the existing ZIP in ChatGPT, name it satoshi-clearing-0.3.0.zip. Optional SHA-256 verifies exact bytes. Saves to Data/satoshi-publisher/inbox.
3. For future modules, stage a ready workspace under Data/satoshi-publisher/workspaces/<module-id>, then build_module. Precompiled LevelDB required. No arbitrary commands or live-module writes.
4. github_release creates a draft for the fixed repository.
5. github_upload_asset with source inbox/artifacts and confirm_publication=true only on explicit approval; validates ZIP, manifest, compiled pack structure, CRC, size and SHA-256; uploads and publishes only after GitHub confirms the asset digest. Does not overwrite an existing asset.
6. Verify public download and extracted module.json on VDS with the existing download/unzip tools. Then promote the stable manifest using GitHub MCP.

## Limits

Default 1 GiB compressed / 4 GiB expanded; 3 GiB disk reserve. Downloads only via HTTPS and allowlisted public hosts with checked DNS and redirects. If ChatGPT returns a different host, verify the host and set SATOSHI_FILE_HOSTS in a systemd drop-in; never allow all hosts. Actual attachment schema recognition and server connectivity require a live test. build_module packages precompiled packs; it does not compile Foundry LevelDB. No changes to stable manifests or the 0.3.0 archive during bootstrap. No server-wide sudo tool.
