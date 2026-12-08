# AGENTS.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-new-note-fixer/issues/new/choose), not as blank issues.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-new-note-fixer/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## Overview

`New Note Fixer` is an Obsidian plugin that unifies the way non-existing notes are created when clicking on their links. It patches `WorkspaceLeaf.openLinkText` so that following a link to a missing note resolves the target path consistently (optionally prompting for the destination folder) and rewrites the source link to the created file. It is built on `@mnaoumov/obsidian-lib` and `@mnaoumov/typescript-lib`, with tooling from `@mnaoumov/obsidian-dev-toolkit` and `@mnaoumov/typescript-dev-toolkit`.

## Commands

| Task              | Command                    |
|-------------------|----------------------------|
| TypeScript check  | `npm run build:compile`    |
| Build             | `npm run build`            |
| Dev (watch)       | `npm run dev`              |
| Lint              | `npm run lint`             |
| Lint (fix)        | `npm run lint:fix`         |
| Format            | `npm run format`           |
| Format (check)    | `npm run format:check`     |
| Spellcheck        | `npm run spellcheck`       |
| Markdown lint     | `npm run lint:md`          |
| Markdown lint fix | `npm run lint:md:fix`      |
| Unit tests        | `npm test`                 |
| Coverage          | `npm run test:coverage`    |
| Integration tests | `npm run test:integration` |
| Branch gate       | `npm run gate`             |
| Commit (wizard)   | `npm run commit`           |

## Architecture

- **Root config files** are thin re-exports — actual logic lives in `scripts/` (`eslint.config.mts` → `scripts/eslint-config.ts`, etc.).
- **`src/`** — plugin source:
  - `main.ts` — Obsidian entry point (default export of `Plugin`)
  - `plugin.ts` — `Plugin` class extending `obsidian-lib`'s `PluginBase`; in `onloadImpl` wires up the settings component, the settings tab, and the `openLinkText` patch as child components
  - `plugin-settings.ts` — `PluginSettings` data class (single setting: `newNoteLocationMode`, a `NewNoteLocationMode` enum: `Default location` / `Prompt for folder` / `Ask for current note folder first`)
  - `plugin-settings-component.ts` — `PluginSettingsComponent` extending `obsidian-lib`'s `PluginSettingsComponentBase`, bound to `PluginSettings`; migrates the legacy `shouldPromptForFolderLocation` boolean to `newNoteLocationMode`
  - `plugin-settings-tab.ts` — `PluginSettingsTab` extending `obsidian-lib`'s `PluginSettingsTabBase`; renders the "New note location" dropdown
  - `folder-selector.ts` — `FolderSelectorModal` (`FuzzySuggestModal` subclass) plus `selectFolder`, a fuzzy multi-part folder picker that can also create a new folder from the typed query. **Its box is spell-checked, unconditionally.** Obsidian builds every `SuggestModal` input with a hardcoded `spellcheck="false"` and never consults `Editor > Spellcheck` — right for a box that only FINDS a folder, wrong for this one, whose top row is always `Enter to create` and whose text goes straight to `vault.createFolder`. It is a name field at all times, not in some mode, which is why `onOpen` applies `SpellcheckMode.FollowObsidianSetting` with no condition — unlike the create-capable pickers in the author's other plugins, which have a find-only mode to switch into. The read-and-apply is `applySpellcheckMode` from `@mnaoumov/obsidian-lib`, not a local copy. A folder name is a PATH, so segments get checked too, which is what Obsidian's own inline rename does; checking only the last segment cannot be expressed as an attribute anyway. Covered by `spellcheck.cross-platform.integration.test.ts`, which drives the real flow (follow a link to a non-existing note in the ask mode, answer the confirm, read the picker) with the vault setting both on and off — a single reading proves nothing, since `false` is indistinguishable from Obsidian's hardcoded value. Each reading sets the vault setting through the harness's `lib.withVaultConfig`, never a bare `app.vault.setConfig`: on slow Android a late config reload reads the value saved first and undoes the second reading's setting, and the override holds those reloads off and saves the vault's own value back afterwards
  - `patches/workspace-leaf-open-link-text-patch-component.ts` — `WorkspaceLeafOpenLinkTextPatchComponent` extending `obsidian-lib`'s `MonkeyAroundComponent`; patches `WorkspaceLeaf.prototype.openLinkText` to resolve/create the target note path (optionally prompting for a folder) and rewrite the source link to the created file. A bare path resolves against `fileManager.getNewFileParent`; a path starting with `./` or `../` resolves against the linking note's folder (issue #2), and in the ask mode it skips the current-folder confirm. Covered end-to-end by `relative-link.cross-platform.integration.test.ts`. In the `Default location` mode a path that climbs above the vault root is refused with the notice `Wrong relative path: <link>` and nothing is created, covered by `out-of-vault-link.cross-platform.integration.test.ts`
- **`main` field** points to `src/main.ts` (Obsidian plugin source entry; built artifact is `dist/build/main.js`, not published to `npm`).

## The documentation site is the demo vault

`https://mnaoumov.dev/obsidian-new-note-fixer/` is built from `demo-vault/` by `npm run docs:build` (`buildPluginDocsSite` from `@mnaoumov/obsidian-dev-toolkit/docs-site/plugin-docs-site`, configured in `scripts/docs-site-config.ts`), and deployed by `.github/workflows/build-pages.yml` on each release or a dispatch on `main`. A numbered vault-root note becomes `guides/<slug>/` with its number dropped (`01 Subfolder link fix.md` is `guides/subfolder-link-fix/`), `00 Start.md` is the home page, and other notes are pages under `vault/`. Renaming a numbered note therefore moves its URL, which the README links to. The generated pages under `docs/src/content/docs/` are gitignored.

## The README's demo film

The README's hero is the `new-note-location` film: `src/captures/new-note-location.desktop-capture.integration.test.ts` follows a folder link and a relative link to missing notes in a scratch vault, writes PNG frames into the gitignored `demo-films/`, and `npm run capture:films` (`scripts/capture-films.ts`) runs that suite in the `capture-films:desktop` `vitest` project, then `encode-demo-films` turns it into the GIF, MP4 and poster in `images/films/`. The film's last frame must match its first, since `--loop=fail` refuses a film that does not loop. The desktop store screenshots live in a separate `capture-screenshots:desktop` project, so refreshing one never re-records the other.
