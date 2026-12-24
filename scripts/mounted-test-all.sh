#!/bin/sh
# The whole test in pieces, each of them only when the laptop is free: sh scripts/mounted-test-all.sh
cd "$(dirname "$0")/.."
for s in ${*:-duel charge troop archers gaits foot pull joust passes off across pick head camels elephant}; do sh scripts/mounted-when-free.sh node scripts/test-mounted.ts $s; done
