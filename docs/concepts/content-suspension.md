# Reporting and Suspending Shared Content

Users can report shared assistants, characters and learning scenarios that violate the terms of use. Admins review the reports in the admin app and can suspend the content. The logic is located in `packages/shared/src/suspension/suspension-service.ts`.

```mermaid
flowchart LR
    report[User reports content] --> review[Admin reviews reports]
    review -->|mark as read| checked[Status: checked]
    review -->|suspend| suspended[Status: suspended]
    suspended -->|lift suspension| checked
```

## Reporting

The report button is shown in the view mode of content that is accessible via community or link sharing. A report consists of:

- **Reason** (required): `copyright_violation`, `false_or_outdated_information`, `insufficient_sources`, `discrimination`, `personal_data_usage_or_query`, `violence_or_extremist_content`, `sexualized_content` or `other`.
- **Description** (optional): free text, max. 500 characters.

Reports are stored in the table `suspension_request`, referencing the content and the reporting user. The user must have read access to the content.

## Review in the Admin App

The admin app lists all reported content; multiple reports for the same content are grouped. The status is:

- **new:** at least one report has not been read.
- **checked:** all reports have been marked as read.
- **suspended:** the content is suspended.

Admins can mark single reports as read, suspend content and lift a suspension. Suspending sets the `suspended` flag of the content; existing reports are kept. Admin actions are logged.

## Effects of a Suspension

- Suspended content is no longer visible or accessible to other users.
- Existing chats with suspended content can be viewed but not continued.
- The author sees a notice in the edit mode.
- Suspended content cannot be copied by anyone, including the author.
