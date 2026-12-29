# Accessibility

The application targets WCAG 2.2 level AA (see [ui-layout.md](ui-layout.md#goals)). The rules below are derived from the issues found in an external BITV 2.0 audit. Follow them when building or changing UI.

Prefer the shared components from `packages/ui` over custom ones. They already cover much of the keyboard, focus and ARIA behaviour.

## Names and Text Alternatives

- Every icon-only button needs a translated `aria-label` that describes the action. A `title` attribute is not enough; use `LabelTooltip` to also show the label visually.
- Labels are written for users, not developers: "Seitenleiste schließen", not `sidebar-toggle-close`. This includes the default texts of third-party components, which are often English.
- Labels match the current state and include relevant values, e.g. "Seitenleiste öffnen" / "Seitenleiste schließen" or the name of the selected model.
- Name the file format in download labels, e.g. "Chat als Word-Datei herunterladen".
- Hide decorative icons, and icons next to text with the same meaning, with `aria-hidden="true"`. Icons that carry information of their own need a text alternative.
- Images need a meaningful `alt` text, or `alt=""` if they are decorative or redundant.

```tsx
<LabelTooltip label={label}>
  <Button size="icon-round" onClick={toggleSidebar} aria-label={label} aria-expanded={isOpen}>
    <SidebarSimpleIcon aria-hidden="true" />
  </Button>
</LabelTooltip>
```

## Page Structure

- Every page sets its own title with `generateMetadata`.
- Every page has exactly one `<main>` and one `<h1>`. `ApplicationLayout` already renders `<main>`, so pages using it must not add another one.
- Heading levels follow the content hierarchy without gaps. Choose the level by structure, not by font size. Use an `sr-only` heading if a section has no visible one.
- Use semantic elements (`<header>`, `<nav>`, `<footer>`, `<ul>`) instead of generic `<div>`s. Give each `<nav>` an `aria-label`.
- IDs must be unique on the page. Use `useId()` in components that can be rendered more than once.

## Keyboard and Focus

- Everything that works with a mouse must also work with the keyboard, including all menu items and actions that appear on hover.
- The focus must always be clearly visible, also on filled buttons. Never remove the outline without a replacement such as `focus-visible:ring-3`.
- Links get their focus ring from `globals.css`. Do not add focus classes to them unless the ring has to look different.
- Hidden or collapsed content must not be focusable. Do not render it, or use `inert`. `aria-hidden` alone does not remove elements from the tab order.
- Dialogs move the focus inside when they open and return it when they close. Use `Dialog`, `AlertDialog` or `ConfirmationDialog` instead of building a modal from a `<div>`.
- Buttons that expand or collapse content set `aria-expanded`.

## Forms

- Use `FormField` where possible. It connects the label to the input, marks required fields and shows the error text.
- For other inputs, connect a `<label>` with `htmlFor` and `id`. A placeholder does not replace a label.
- Every `Checkbox` needs a `<label>` connected with `htmlFor` and `id`, or an `aria-label` / `aria-labelledby`. The audit recommends a native `<input type="checkbox">` because the label of the checkbox used at that time was not connected, but please use the shadcn component instead.
- Forms with required fields explain the asterisk at the beginning: "Mit \* gekennzeichnete Felder sind Pflichtfelder".
- Show errors as text next to the field, not only by color. Set `aria-invalid` and reference the error text with `aria-describedby`.
- Validate the type of uploaded files in code and show an error that names the allowed formats. The `accept` attribute can be bypassed.

## Color and Contrast

- Text needs a contrast of at least 4.5:1 to its background, including placeholders, hints and the required field asterisk. Large text, UI elements and meaningful icons need at least 3:1.
- Use the theme colors (e.g. `text-placeholder`, `text-destructive`) instead of fixed grays, and check both the light and the dark theme.
- Never convey information by color alone.

## Status Messages and Timing

- Use `useToast` for short feedback. Toasts are announced by screen readers and can be closed manually, and errors stay visible until they are closed both on desktop and mobile.
- Other content that updates without a page change, e.g. loading states, needs `role="status"` or `aria-live="polite"`.
- Do not let important information disappear after a fixed time.
- Label time values with their meaning, e.g. "Verbleibende Zeit: 29 Tage, 23 Stunden" instead of only "29d 23h".

## Testing

The e2e tests check the main pages with axe (see [testing.md](testing.md)). Add new pages to `apps/chat-bot/e2e/tests/accessibility.test.ts`.

Automated checks only find some of the issues, and the `color-contrast` rule is currently disabled. Also check manually:

1. Operate the feature using only the keyboard. Is the focus always visible and in a logical order?
2. Open and close all menus and dialogs. Does the focus end up in the right place?
3. Check the names and roles of new elements in the accessibility tree of the browser dev tools or with a screen reader.
4. Check the contrast of new color combinations in both themes.
