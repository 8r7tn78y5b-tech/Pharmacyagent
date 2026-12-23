#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT/site"

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js 24 or newer is required: https://nodejs.org/"
  exit 1
fi

NODE_MAJOR="$(node -p "process.versions.node.split('.')[0]")"
if [ "$NODE_MAJOR" -lt 24 ]; then
  echo "Node.js 24 or newer is required. Current: $(node --version)"
  exit 1
fi

echo "Starting Shaiyan at http://127.0.0.1:4173"
echo "Press Ctrl+C to stop. Keep this terminal open while using the site."
node server.js
