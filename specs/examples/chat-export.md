# Example: Download a private chat as plain text

> Illustrative only. This is not a live spec or a record of tests run.

## Objective

Teachers can download their own chat transcript to use in an offline lesson plan without copying messages one at a time.

## Scope

- In scope: A plain-text download from a private chat owned by the signed-in user.
- Out of scope: Shared chats, attachments, and rich-text export.

## Acceptance criteria

- AC-1: From an owned private chat with messages, choosing **Download transcript** downloads a `.txt` file with the visible messages in conversation order.
- AC-2: An empty private chat offers no transcript download.

## Open questions

None.

## Plan

- [ ] T1 — Add the download action to the private chat view. Dependencies: none. Touches: `apps/chat-bot`. Covers: AC-1. Verify: open a private chat with a known user message and reply, download the transcript, and compare the file contents and order with the chat.
- [ ] T2 — Hide the download action when the private chat is empty. Dependencies: T1. Touches: `apps/chat-bot`. Covers: AC-2. Verify: open an empty private chat and confirm the download action is absent.

## Verification

- AC-1 — Download and inspect a transcript from a private chat with two known messages → Not run; illustrative example.
- AC-2 — Open an empty private chat and check for the download action → Not run; illustrative example.
