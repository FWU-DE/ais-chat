# Bifrost

DB-independent Bifrost management clients, configuration DTOs and sync API schemas. Import clients and DTOs from `@ais-chat/bifrost` and request/status schemas from `@ais-chat/bifrost/contract`; database reads and provider mapping belong to `@ais-chat/api-database`.

The admin owns all provider entries, including virtual-key provider access: sync removes entries absent from the desired configuration. Error logs retain selected metadata and HTTP status, not upstream response bodies or error details.
