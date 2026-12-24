#!/bin/sh
# Waits, asking now and then, until the laptop is free, and then runs one command: sh scripts/mounted-when-free.sh node scripts/test-mounted.ts broken
export TEMP='D:\caches\render' TMP='D:\caches\render' RENDER_TMP='D:\caches\render' RENDER_SLOTS=1
until node "$(dirname "$0")/../../free.mjs" --wait 90 > /dev/null; do sleep 5; done
"$@"
