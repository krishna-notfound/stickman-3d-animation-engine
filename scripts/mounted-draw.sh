#!/bin/sh
# Draws only when the laptop is free: sh scripts/mounted-draw.sh node scripts/mounted-strip.ts joust
export TEMP='D:\caches\render' TMP='D:\caches\render' RENDER_TMP='D:\caches\render' RENDER_SLOTS=1
node "$(dirname "$0")/../../free.mjs" && "$@"
