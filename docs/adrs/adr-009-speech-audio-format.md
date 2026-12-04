# ADR-009: Audio Format for Speech Streaming

- **Date:** 2026-10-30
- **Status:** Accepted

## Context

Speech output is streamed to the browser. Requirements:

- streaming of a compressed audio stream,
- supported by the speech models,
- playable in all common browsers and platforms (Windows, Android, iOS, macOS) without an additional player,
- the audio can be saved as a file on the client without another server request.

## Decision

MP3 (`audio/mpeg`) is used. It is supported by all relevant browsers, can be played directly by an `<audio>` element and saved as an `.mp3` file. Although Opus is better suited for real-time streaming, browser compatibility is more important.

## Consequences

The speech model streams MP3 via Bifrost, which is passed through to the browser. MP3 frames are self-contained, so segments can be concatenated without re-encoding (see [text-to-speech.md](../concepts/text-to-speech.md)).
