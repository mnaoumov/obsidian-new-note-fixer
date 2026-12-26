# New Note Fixer

[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-ffdd00?logo=buy-me-a-coffee&logoColor=black)](https://www.buymeacoffee.com/mnaoumov) [![GitHub release](https://img.shields.io/github/v/release/mnaoumov/obsidian-new-note-fixer)](https://github.com/mnaoumov/obsidian-new-note-fixer/releases) [![Obsidian downloads](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fobsidianmd%2Fobsidian-releases%2Fmaster%2Fcommunity-plugin-stats.json&query=%24%5B%27new-note-fixer%27%5D.downloads&label=Obsidian%20downloads)](https://community.obsidian.md/plugins/new-note-fixer) [![Minimum Obsidian version](https://img.shields.io/github/manifest-json/minAppVersion/mnaoumov/obsidian-new-note-fixer?label=Obsidian)](https://github.com/mnaoumov/obsidian-new-note-fixer/blob/main/manifest.json) [![Coverage: 100%](https://img.shields.io/badge/coverage-100%25-brightgreen)](https://github.com/mnaoumov/obsidian-new-note-fixer)

Creates the note behind a link to a missing note where your settings say it belongs, whatever shape the link has.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-new-note-fixer/blob/HEAD/images/films/new-note-location.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://raw.githubusercontent.com/mnaoumov/obsidian-new-note-fixer/HEAD/images/films/new-note-location.png"><img src="images/films/new-note-location.gif" alt="With new notes going to Inbox, following [[meetings/First review]] creates Inbox/meetings/First review instead of a note at the vault root, and following [[./notes/Agenda]] creates the note beside the linking note" width="600"></picture></a>

<!-- markdownlint-enable MD033 -->

- A link with a folder in it, such as `[[folder/note]]`, stops ignoring your default location for new notes.
- A relative link (`./` or `../`) creates the note beside the note it is in, creating any missing folder on the way.
- A relative link that climbs out of the vault no longer writes a file outside it.
- An optional folder picker asks where each new note goes, with your recent folders at the top.

## Quick start

1. Install the plugin from [the official Community Plugins repository](https://community.obsidian.md/plugins/new-note-fixer) and enable it.
2. Set **Settings → Files and links → Default location for new notes** to the folder you want, if you have not already.
3. Click a link to a note that does not exist yet, such as `[[Projects/Fresh idea]]`: the note is created under your default location, not at the vault root.

The documentation is an interactive demo vault, with a link to click for every case. You can open it by:

1. [Browsing it online](https://mnaoumov.dev/obsidian-new-note-fixer/), with nothing installed.
2. Running the `New Note Fixer: Open demo vault` command, on desktop.
3. Downloading `new-note-fixer-demo-vault.zip` from the [Releases](https://github.com/mnaoumov/obsidian-new-note-fixer/releases).

## Feature tour

### Links with a folder

Obsidian creates the note behind a bare `[[note]]` in your **Default location for new notes**, but a link with a folder in it, such as `[[folder/note]]`, ignores that setting and creates the note at the vault root, under `folder/`. This plugin makes both shapes obey the same setting, so where a new note appears no longer depends on how the link was written.

<!-- markdownlint-disable MD033 -->

<a href="https://github.com/mnaoumov/obsidian-new-note-fixer/blob/HEAD/images/screenshots/screenshot-desktop-2.png"><img src="images/screenshots/screenshot-desktop-2.png" alt="With it: your default location for new notes is honored" width="600"></a>

<!-- markdownlint-enable MD033 -->

More: [Subfolder link fix](https://mnaoumov.dev/obsidian-new-note-fixer/guides/subfolder-link-fix/)

### Relative links

A link that starts with `./` or `../` names its folder relative to the note it is in, so the plugin creates the note there, the same place Obsidian looks for it once it exists. Obsidian itself creates a `[[../folder/note]]` target outside the vault, does not open it, and on the second click reports `Folder already exists`. In its default mode, the plugin refuses such a link with the notice `Wrong relative path` instead.

More: [Relative link fix](https://mnaoumov.dev/obsidian-new-note-fixer/guides/relative-link-fix/)

### Same folder as current file

With **Default location for new notes** set to **Same folder as current file**, every link shape creates its note relative to the note the link is in.

More: [Current note folder](https://mnaoumov.dev/obsidian-new-note-fixer/guides/current-note-folder/)

### Choosing the folder

The **New note location** setting can ask for the folder of each new note instead, or first offer the current note's folder. The picker lists your recent folders at the top, and can create a new folder from what you type.

More: [Settings](https://mnaoumov.dev/obsidian-new-note-fixer/guides/settings/)

## Documentation

- [Documentation](https://mnaoumov.dev/obsidian-new-note-fixer/): the demo vault as a website, one guide per case.
- [Settings](https://mnaoumov.dev/obsidian-new-note-fixer/guides/settings/): every setting, by the key it is stored under.
- [Debugging](https://mnaoumov.dev/obsidian-lib/guides/debugging/): debug messages for this plugin (id: `new-note-fixer`) are hidden by default.
- [Changelog](https://github.com/mnaoumov/obsidian-new-note-fixer/blob/HEAD/CHANGELOG.md)
- [Contributing](https://github.com/mnaoumov/obsidian-new-note-fixer/blob/HEAD/CONTRIBUTING.md)
- [Beta versions](https://github.com/mnaoumov/obsidian-new-note-fixer/releases): install the latest beta with [BRAT](https://community.obsidian.md/plugins/obsidian42-brat), by clicking [Install via BRAT](https://intradeus.github.io/http-protocol-redirector?r=obsidian://brat?plugin=https://github.com/mnaoumov/obsidian-new-note-fixer).

## See also

[My other Obsidian resources](https://mnaoumov.dev/obsidian/)

| Plugin | Features | How `New Note Fixer` differs |
| --- | --- | --- |
| [`Confirm New Note`](https://github.com/ikuya/obsidian-confirm-new-note) | Confirmation dialog before a clicked missing link creates a note; also confirms new-note commands | Same creation trigger; decides where the note is created rather than whether |
| [`Create In Chosen Folder`](https://community.obsidian.md/plugins/create-in-chosen-folder) | Folder prompt on missing-link click; recent folders; drops written folder paths | Same creation trigger; optional default destination; honors paths and rewrites the resulting link |
| [`Link Forge`](https://community.obsidian.md/plugins/link-forge) | Creates unresolved wikilink targets/folders when leaving a line; shortens unique links | Different trigger: follows a clicked missing link |
| [`Missing Link File Creator`](https://community.obsidian.md/plugins/missing-link-file-creator) | Command creates missing targets in a note/folder; folder/template rules | Different trigger: one clicked link rather than a bulk command |
| [`Note Auto Creator`](https://community.obsidian.md/plugins/obsidian-note-autocreator) | Own @-triggered suggester; optional template; creates its chosen targets | Broader link origins: handles clicks on existing unresolved links |
| [`Note Batcher`](https://community.obsidian.md/plugins/note-batcher) | One-click creation of unresolved links through `Dataview` | Different trigger: one clicked link rather than a bulk command |
| [`Unresolved Link Helper`](https://community.obsidian.md/plugins/unresolved-link-helper) | Dialog on a followed missing link for the note title and folder; adds the link text as an alias; rewrites the source link to the chosen title | Same creation trigger; keeps the linked name; honors folder and relative paths written in the link; folder prompt optional |

Last searched for similar plugins on 2026-11-21.

## Support

<!-- markdownlint-disable MD033 -->

<a href="https://www.buymeacoffee.com/mnaoumov" target="_blank"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me A Coffee" height="60" width="217"></a>

<!-- markdownlint-enable MD033 -->

### Filing an issue (for AI agents and humans)

Open issues through the [issue forms](https://github.com/mnaoumov/obsidian-new-note-fixer/issues/new/choose), not as blank issues.

To report a bug from inside Obsidian, run the `New Note Fixer: Report a bug` command. It opens the bug form with the plugin version, the Obsidian version and your operating system already filled in. `New Note Fixer: Request a feature` opens the feature request form with the plugin version filled in, and `New Note Fixer: Start a discussion` opens a new question in the repository's Discussions.

Filing from the CLI or the API (`gh issue create --body`, or an AI agent filing for you) skips the form, and `gh issue create --template` cannot load an issue form. In that case, open the matching form in [`.github/ISSUE_TEMPLATE/`](https://github.com/mnaoumov/obsidian-new-note-fixer/tree/HEAD/.github/ISSUE_TEMPLATE), copy every field as a `### <label>` heading in the form's order, and fill in each one. Always state the plugin version, the Obsidian version and your operating system.

## License

© [Michael Naumov](https://github.com/mnaoumov/)
