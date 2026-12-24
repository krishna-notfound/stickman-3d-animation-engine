#!/usr/bin/env bash
# Installs everything this project needs on Mac and Linux: bash setup.sh
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node is missing. Installing it..."
  if command -v brew >/dev/null 2>&1; then brew install node
  elif command -v apt-get >/dev/null 2>&1; then curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt-get install -y nodejs
  else echo "Please install Node 22.18 or newer from https://nodejs.org, then run this again."; exit 1; fi
fi
exec node scripts/setup.mjs "$@"
