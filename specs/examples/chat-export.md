# Example: Download a private chat as plain text

> Illustrative only. This is not a live spec or a record of tests run.

## Objective

Teachers can download their own chat transcript to use in an offline lesson plan without copying messages one at a time.

## Scope

- In scope: A plain-text download from a private chat owned by the signed-in user.
- Out of scope: Shared chats, attachments, and rich-text export.

## Acceptance criteria

- AC-1: From an owned private chat with messages, choosing **Download transcript** downloads a `.txt` file with all messages in the transcript view, including those off-screen, in conversation order.
- AC-2: An empty private chat offers no transcript download.
- AC-3: The owner can reach and activate **Download transcript** using only the keyboard.
- AC-4: A signed-in account that does not own the private chat cannot download its transcript.

## Requirements and impact

- **Non-functional requirements:** Keyboard operation is required (AC-3).
- **Data model:** No new stored data or retention changes.
- **Interfaces and errors:** The private chat gets a download action. No public API changes.
- **Access control:** Only the signed-in owner may export the transcript (AC-4).
- **Side effects:** None expected.
- **Other criteria:** Shared chats are out of scope.
- **Tests:** Verify content and order, empty-chat behavior, keyboard operation, and access from a different account (AC-1 through AC-4).
- **Documentation impact:** Update the private chat user guide if it describes transcript actions.

## Decisions

- Export the messages in the transcript view, not just those currently on screen, so scrolling does not change the download.

## Open questions

None.

## Plan

- [ ] T1 — Add the download action to the private chat view.
  - Depends on: None.
  - Touches: `apps/chat-bot`.
  - Covers: AC-1, AC-3, AC-4.
  - Verify: Open a private chat with enough messages to scroll. Activate the download using the keyboard and compare the file with the full chat, including messages off-screen. Confirm a different signed-in account cannot download the same transcript.
- [ ] T2 — Hide the download action when the private chat is empty.
  - Depends on: T1.
  - Touches: `apps/chat-bot`.
  - Covers: AC-2.
  - Verify: Open an empty private chat and confirm the download action is absent.

## Verification

- AC-1 — Download a transcript from a private chat with enough messages to scroll and compare with the full chat → Not run; illustrative example.
- AC-2 — Open an empty private chat and check for the download action → Not run; illustrative example.
- AC-3 — Use only the keyboard to reach and activate **Download transcript** → Not run; illustrative example.
- AC-4 — Sign in as a different account and confirm the private transcript is unavailable → Not run; illustrative example.
