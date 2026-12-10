# Bifrost sync preview in the admin app

## Objective

Admins can see which Bifrost-relevant model and provider-key changes they have saved in the current browser tab and whether they still need to run a Bifrost sync.

## Scope

- In scope: a dedicated sync page in the API navigation, a pending-changes indicator, and a compact list of changes saved in the current browser tab.
- Out of scope: comparison with Bifrost or the last successful sync, configuration snapshots, persistent sync history, automatic sync, and tracking edits from other tabs or sessions.

## Acceptance criteria

- AC-1: When manual sync is configured, the API navigation contains **Bifrost-Synchronisierung**. It opens the page with sync status, preview and controls. The Provider-Keys page no longer embeds the panel, and the model overview no longer shows a shortcut to the sync.
- AC-2: When manual sync is not configured, the navigation entry is hidden and the existing direct sync behavior applies.
- AC-3: When an admin successfully saves a change that affects the desired Bifrost configuration, the UI records the save and shows an Arrows-Clockwise icon with an accessible label beside **Bifrost-Synchronisierung**. Failed saves and saves with no effect on that configuration, such as changing only a display name or the weight of an unassigned key, do not add entries.
- AC-4: When the list is empty, the icon is absent and the page says no changes are recorded in this tab. Saving a Bifrost-relevant edit and then reverting it with another save still leaves the item in the list until the next successful or unchanged sync from this tab.
- AC-5: The page lists the affected model or provider key by name and indicates whether it was added, edited or removed. The list may combine repeated saves of the same item. It does not show previous values or credentials.
- AC-6: With no successful sync in the current service process, including after a restart, the page shows **Sync-Stand unbekannt**. The tab's change list stays visible and an admin can still start a sync.
- AC-7: If the sync service cannot be reached, the page shows that the status is unavailable. Saving models and provider keys remains possible.
- AC-8: After the sync started from this tab succeeds or returns **Keine Änderungen übertragen**, the UI clears the entries recorded before that attempt. Saves made while the attempt is in progress remain listed. If the run fails or its outcome cannot be confirmed, entries stay listed. A failed run still warns that some changes may have been applied.
- AC-9: Empty-configuration and rollout-recovery confirmations still apply on the dedicated page.

## Requirements and impact

- **Non-functional requirements:** Show German UI text. Make the navigation indicator understandable without relying on the icon alone. Never expose credential values or their fingerprints in the browser or logs.
- **Data model:** Keep only display-safe save summaries in browser-tab state. Keep them when navigating or reloading that tab. No database migration is needed.
- **Interfaces and errors:** The list shows Bifrost-relevant saves recorded in this tab, not whether Bifrost matches the API database. The sync service continues to decide whether there is anything to write.
- **Access control:** Only admins may view sync details and start a sync.
- **Side effects:** Viewing or refreshing the preview does not write configuration to Bifrost. Only an explicit sync applies changes.
- **Other criteria:** Each tab tracks its own saves. The sync still sends the entire desired configuration.
- **Tests:** Verify the list and icon after a Bifrost-relevant save, an irrelevant save, a failed save, a reverted edit, a reload, a successful or unchanged sync, a save during a run and a failed run. Check that the list never stores or displays credential values.
- **Documentation impact:** Update the admin and sync service READMEs and the self-hosted Quickstart to point to the dedicated page and explain what the change list represents.

## Decisions

- Record successful model and provider-key saves in the current browser tab only if they change the desired Bifrost configuration. A later revert does not cancel the entry.
- Show compact summaries by name and action, without tracking field values or maintaining a configuration baseline.
- Clear tracked saves only after a confirmed successful or unchanged sync, keeping saves made during the attempt.

## Open questions

None.
