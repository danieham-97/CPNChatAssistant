#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")/.."

health_url=http://127.0.0.1:8000/healthz
log_file="${TMPDIR:-/tmp}/cpn-field-guide.log"
if curl --silent --fail --max-time 1 "$health_url" >/dev/null; then
    exit 0
fi

# Detach from the Codespaces lifecycle shell before it closes its process group.
setsid --fork python -m uvicorn app:app --host 0.0.0.0 --port 8000 \
    </dev/null >"$log_file" 2>&1

for ((attempt=0; attempt<60; attempt++)); do
    if curl --silent --fail --max-time 1 "$health_url" >/dev/null; then
        exit 0
    fi
    sleep 0.5
done
echo "Field Guide startup timed out. See $log_file." >&2
exit 1
