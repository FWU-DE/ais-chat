# Web Scraping

Web pages are scraped when a user adds a link to a chat or entity, or when the LLM calls the web scraper tool. The entry point is `webScraper()` in `apps/chat-bot/src/app/api/web-scraper/web-scraper.ts`.

1. Only `http` and `https` URLs are accepted.
2. **Crawl4AI** is used first. It runs as a separate service (`CRAWL4AI_URL`, optionally secured with `CRAWL4AI_API_TOKEN`) and renders the page in a headless browser, so JavaScript-heavy pages are supported.
3. If Crawl4AI returns no content, the **Readability** scraper is used as fallback.
4. The result is Markdown, limited to `WEB_SCRAPE_RESULT_LENGTH_LIMIT` characters.

## Crawl4AI Configuration

The request is configured to return only the main content of a page:

- Tags that usually contain no main content are excluded, e.g. `nav`, `header`, `footer`, `aside`, `form`, `script`.
- Overlays such as cookie banners are removed, and text blocks with fewer than 10 words are dropped.
- Links and images are removed from the Markdown.
- The page timeout is 30 seconds.

Success and failure of both scrapers are recorded as metrics (see [observability.md](observability.md)).
