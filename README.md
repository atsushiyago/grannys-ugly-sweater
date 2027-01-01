# Granny's Ugly Sweater

A personal agent that knits your to-do list into one very ugly sweater. Built for Fly.io Hack-mas 2026.

**Try it: https://ugly-sweater-cav4p.sprites.app** (it makes noise when you press the red button)

![Granny beside a half-knitted sweater full of holes, patches and pom-poms](docs/screenshot.jpg)

- Finish a task and Granny adds a pom-pom or googly eyes.
- Skip it and she leaves a hole, then brings it up every night until you do it.
- Skip it three nights and she meddles: she thinks up a smaller first step and adds it to your list herself.
- Finish it late and she darns every old hole with a clashing patch.
- At 10pm on your own clock she knits by herself, whether or not you showed up. Nine days make a sweater.

## Built on Sprites

| Part | What it does here |
|---|---|
| Google Gemini connector | Gemini 3.5 Flash-Lite writes what Granny says, and picks the motif, yarn and mood from your list and her recent bands. A Claude connector works too. |
| Deepgram connector | Aura-2 gives her a voice, which the browser then ages with a slower, wobblier sound. |
| Sprites automation | Wakes the Sprite every hour, so she can knit for everyone whose clock says 10pm. |

The knitting machine, rips, pops and patches are synthesised in the browser. If a connector is missing or busy, she uses scripted lines and the browser's own voice.

## Run locally

    npm install
    npm start        # http://localhost:8080
    npm test

Optional: `GRANNY_ANTHROPIC_KEY`, `GRANNY_DEEPGRAM_KEY`, `GRANNY_GEMINI_MODEL`, `GRANNY_CLAUDE_MODEL`, `GRANNY_BEDTIME`, `DAILY_AI_CALLS` (default 300 of each kind per day).

To choose Granny's voice, run `bash set-voice-key.sh`, start with `GRANNY_AUDITION=1 npm start` and open `/audition`. The choice is saved in `voice.json`. Never set `GRANNY_AUDITION` on a public server.

## Run on a Sprite

Connect Google Gemini (or Claude) and Deepgram under Connectors in the Sprites dashboard and grant this Sprite access. Granny finds them through `sprite-env connectors find`; no keys are stored on the Sprite. Then, inside the Sprite, in this folder:

    npm install
    sprite-env service register http --port 8080 --protocol http -- env GRANNY_BEDTIME='10pm your time' npm start

From your machine:

    fly sprites automations create -o ORG SPRITE bedtime --cron '5 * * * *' --exec --after sleep_if_woken --timeout 1h -- node /path/to/granny/nightly.js
    fly sprites config update -o ORG SPRITE --url-auth public

Gemini's free tier may not be offered to people in the EEA, UK or Switzerland, so visitors whose browser time zone is there, or unknown, get Claude if it is connected and scripted lines if not.

Every visitor gets their own sweater, starting with a made-up week.
