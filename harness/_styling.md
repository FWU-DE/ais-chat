# Styling Guideline

Binding styling conventions for `apps/chat-bot` and `apps/admin`. New UI must look and behave
consistently with the existing app from the first line. Layout and breakpoints are described in
[ui-layout.md](../docs/concepts/ui-layout.md); adding and using shadcn components in the
`shadcn` skill.

## 1. Styling Stack

- **Tailwind CSS v4** — all styling via utility classes. No CSS modules, no inline `style`
  except for CSS variables.
- **shadcn/ui** in `packages/ui/src/components/` — use these before building custom components.
  Add new shadcn components to `packages/ui`, not to an app.
- **Global CSS** only in `packages/ui/src/styles/globals.css` (theme variables, resets). Do not
  add new global CSS files.
- **Class composition** with `cn()` from `packages/ui/src/lib/utils.ts`; variants with
  `class-variance-authority`.
- **Icons:** `@phosphor-icons/react` in the apps. `lucide-react` only inside shadcn components.

## 2. Theme & Colors

- Use the semantic theme tokens (`bg-primary`, `text-muted-foreground`, `border-border`,
  `bg-destructive`, …) defined as CSS variables in `globals.css`. **No hardcoded hex/rgb values.**
- Every color has a light and a dark value (`:root` and `.dark`). New tokens need both.
- **Design configuration per federal state:** `--primary`, `--secondary` and their foregrounds
  (and derived sidebar colors) are overwritten at runtime from
  `federalState.designConfiguration` (`constructRootLayoutStyle` in
  `apps/chat-bot/src/utils/tailwind/layout.ts`). Never assume a fixed primary color; always pair
  `bg-primary` with `text-primary-foreground`.

## 3. Layout & Responsiveness

- Mobile first; only the breakpoints `sm` and `lg` (see [ui-layout.md](../docs/concepts/ui-layout.md)).
- Do not duplicate markup per breakpoint; reorder with `order-*` / `basis-full`.
- Use Tailwind spacing and radius scales (`rounded-md`, `--radius`), no arbitrary pixel values
  where a scale value exists.

## 4. Accessibility (WCAG 2.2 AA)

- Interactive elements are keyboard operable and have a visible focus ring (`focus-visible:ring-*`
  as in the shadcn components).
- Icon-only buttons have an `aria-label` (translated).
- Text contrast ≥ 4.5:1, UI components ≥ 3:1 — check against both themes and keep in mind the
  primary color is configurable.
- Use `sr-only` for text that must stay in the accessibility tree; never `hidden` for that.
- Destructive actions ask for confirmation (`alert-dialog`, `destructive-action-button`).
- Accessibility is checked automatically with axe in the e2e tests.

## 5. Texts & Test IDs

- No hardcoded UI text — use `next-intl` (`useTranslations`) and add keys to `de.json`.
- Add `data-testid` to elements used by e2e tests.

## 6. Pitfalls

- **Hardcoded colors** break dark mode and the federal state design.
- **Removed Tailwind breakpoints** (`md`, `xl`, `2xl`) are not available and silently do nothing.
- **Copying a shadcn component into an app** instead of extending it in `packages/ui` leads to
  diverging styles.
