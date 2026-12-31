#!/bin/bash
# Saves a Deepgram key to .env (git-ignored) without showing it on screen.
cd "$(dirname "$0")" || exit 1
read -rsp 'Paste your Deepgram API key, then press Enter (nothing will show): ' key; echo
[[ "$key" =~ ^[A-Za-z0-9_-]{20,}$ ]] || { echo 'That does not look like a key. Nothing was saved.'; exit 1; }
umask 077; touch .env
{ grep -v '^GRANNY_DEEPGRAM_KEY=' .env; echo "GRANNY_DEEPGRAM_KEY=$key"; } > .env.tmp && mv .env.tmp .env
echo 'Saved. Go back to the audition page and press play.'
