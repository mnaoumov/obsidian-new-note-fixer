/**
 * @file
 *
 * Records the README's hero film: a note with two links to notes that do not exist yet, one with a folder in it and
 * one relative to the note, each followed in turn. The first lands under the vault's default location for new notes,
 * the second beside the linking note, and both links are rewritten to the notes that were created.
 *
 * The subject is a PATH, which the note itself does not show, so the file explorer stays open in every frame: that is
 * where a note appearing in the right folder is something you can see.
 *
 * It writes PNG frames and a manifest into `demo-films/new-note-location/` through `startFilm()`, and
 * `npm run capture:films` then encodes them into `images/films/` with `encode-demo-films`. The frames are ignored by
 * git; the GIF, the MP4 and the poster are committed.
 *
 * **The links are followed through `WorkspaceLeaf.openLinkText`**, which is exactly what clicking an unresolved link
 * calls and what the plugin patches, so the film shows the real path rather than a simulation of it.
 *
 * **The film ends on the frame it began with**, so the GIF does not jump when it repeats: the last step deletes the
 * created folders, puts the linking note's text back, and opens it again in a fresh tab with every other tab closed,
 * since a tab that has shown another note lights its back arrow. `encode-demo-films --loop=fail` refuses the film
 * otherwise.
 *
 * Excluded from `npm run test:integration` by its file name, and routed by folder to the `capture-films:desktop`
 * project in `scripts/vitest-config.ts`.
 */

import type { WorkspaceSidedock } from 'obsidian';

import { startFilm } from '@mnaoumov/obsidian-dev-toolkit/demo-films/film-recorder';
import { join } from 'node:path';
import process from 'node:process';
import {
  applyObsidianTheme,
  captureObsidianScreenshot,
  evalInObsidian,
  readPngDimensions
} from 'obsidian-integration-testing';
import { getTemporaryVault } from 'obsidian-integration-testing/vitest-global-setup-plugin';
import {
  beforeAll,
  describe,
  expect,
  it
} from 'vitest';

/**
 * A file-explorer row, reduced to the collapse toggle.
 */
interface CollapsibleFileItem {
  readonly collapsed?: boolean;
  readonly setCollapsed?: (this: void, isCollapsed: boolean) => Promise<void>;
}

/**
 * The file-explorer view, reduced to its rows.
 */
interface FileExplorerView {
  readonly fileItems: Record<string, CollapsibleFileItem>;
}

/**
 * The README film shape: 1200x720 CSS pixels, shown at width 600.
 */
const WIDTH_IN_PIXELS = 1200;
const HEIGHT_IN_PIXELS = 720;

const FILMS_DIRECTORY = join(process.cwd(), 'demo-films');
const FILM_NAME = 'new-note-location';

/**
 * The note the links are followed from. It lives in a folder of its own, so "beside the linking note" and "under the
 * default location" are visibly different places.
 */
const SOURCE_NOTE_PATH = 'Projects/Alpha/Kickoff.md';

/**
 * Where the vault is told to put new notes. The whole question is whether that setting is honored.
 */
const DEFAULT_NEW_NOTE_FOLDER = 'Inbox';

const FOLDER_LINK = 'meetings/First review';
const FOLDER_LINK_CREATED_PATH = `${DEFAULT_NEW_NOTE_FOLDER}/${FOLDER_LINK}.md`;

const RELATIVE_LINK = './notes/Agenda';
const RELATIVE_LINK_CREATED_PATH = 'Projects/Alpha/notes/Agenda.md';

/**
 * The folders the film creates, deleted again before its last frame.
 */
const CREATED_FOLDERS = [`${DEFAULT_NEW_NOTE_FOLDER}/meetings`, 'Projects/Alpha/notes'];

/**
 * Where the caret rests in the linking note: the end of a line with no Markdown syntax, so Live Preview renders every
 * link on the other lines.
 */
const CARET_LINE = 2;

/**
 * A render settle: a wait can say the state behind a frame has arrived, never that its pixels have.
 */
const SETTLE_DELAY_IN_MILLISECONDS = 1200;

/**
 * `captureObsidianScreenshot` overrides the device metrics and clears them again; anything driven too soon afterwards
 * lands in the layout pass that follows.
 */
const CAPTURE_LAYOUT_DELAY_IN_MILLISECONDS = 2000;

beforeAll(async () => {
  const vault = getTemporaryVault();

  vault.populate({
    [`${DEFAULT_NEW_NOTE_FOLDER}/Ideas.md`]: '# Ideas\n\nWhere this vault is told to put new notes.\n',
    [SOURCE_NOTE_PATH]: buildSourceNote()
  });
  await vault.syncToDevice();

  // Node-side and saved at once, not a bare `app.changeTheme`: a config reload landing before its debounced save
  // drops the theme. It also makes each capture refuse a frame that has left the theme.
  await applyObsidianTheme({ theme: 'dark', vaultPath: vaultPath() });

  await evalInObsidian({
    async callback({ app, lib: { useVaultConfig, waitUntil }, newNoteFolder, sourceNotePath }): Promise<void> {
      await waitUntil({
        message: 'the staged notes to appear in the vault',
        predicate: () => Boolean(app.vault.getFileByPath(sourceNotePath)),
        timeoutInMilliseconds: 20_000
      });

      /*
       * The setting the whole plugin is about: put new notes in this folder. Each note opens with its own `# H1`, so
       * the inline title doubles it. Set through the harness rather than `vault.setConfig`, so a late
       * `vault.reloadConfig` cannot undo it before the frames.
       */
      await useVaultConfig({ values: { newFileFolderPath: newNoteFolder, newFileLocation: 'folder', showInlineTitle: false } });
      app.updateInlineTitleDisplay();

      // The file explorer IS the subject, so it stays open; an empty right dock would only take room from the note.
      app.workspace.leftSplit.expand();
      const fileExplorerLeaf = app.workspace.getLeavesOfType('file-explorer')[0];
      if (fileExplorerLeaf) {
        await app.workspace.revealLeaf(fileExplorerLeaf);
      }
      (app.workspace.rightSplit as WorkspaceSidedock).setSize(0);
      app.workspace.rightSplit.collapse();

      /*
       * The status bar's word count is not recounted when the film puts the note's text back behind the editor, so the
       * last frame would show the rewritten note's count, and the loop would not close. It says nothing the film is
       * about, so it is hidden.
       */
      const styleEl = document.head.createEl('style');
      styleEl.textContent = '.status-bar { display: none; }';
    },
    input: { newNoteFolder: DEFAULT_NEW_NOTE_FOLDER, sourceNotePath: SOURCE_NOTE_PATH },
    vaultPath: vaultPath()
  });
});

describe('desktop demo film', () => {
  it('new-note-location - every link to a missing note creates it where it belongs', async () => {
    const originalText = await readSourceNote();
    await openSourceNote(true);

    const film = await startFilm({ filmsFolder: FILMS_DIRECTORY, name: FILM_NAME, theme: 'dark' });

    const firstCaption = `Two links to notes that do not exist yet; new notes go to ${DEFAULT_NEW_NOTE_FOLDER}`;
    await film.shot(await shoot(), { caption: firstCaption, hold: 2.5 });

    expect(await followLink(FOLDER_LINK)).toBe(FOLDER_LINK_CREATED_PATH);
    await film.shot(await shoot(), { caption: `[[${FOLDER_LINK}]] lands in ${DEFAULT_NEW_NOTE_FOLDER}/meetings, not at the vault root`, hold: 2.5 });

    await openSourceNote(false);
    expect(await followLink(RELATIVE_LINK)).toBe(RELATIVE_LINK_CREATED_PATH);
    await film.shot(await shoot(), { caption: `[[${RELATIVE_LINK}]] lands beside the linking note`, hold: 2.5 });

    await openSourceNote(false);
    await film.shot(await shoot(), { caption: 'Both links now point at the notes that were created', hold: 2.5 });

    await restore(originalText);
    await openSourceNote(true);
    await film.shot(await shoot(), { caption: firstCaption, hold: 0.5 });

    const manifest = await film.finish();
    expect(manifest.frames).toHaveLength(5);
  });
});

/**
 * Builds the note the links are followed from.
 *
 * @returns The note's Markdown.
 */
function buildSourceNote(): string {
  return '# Kickoff\n\n'
    + 'Notes to write up later:\n\n'
    + `- [[${FOLDER_LINK}]]\n`
    + `- [[${RELATIVE_LINK}]]\n`;
}

/**
 * Follows a link from the linking note, the way clicking it does, and reports where the note was created.
 *
 * @param linkText - The link to follow.
 * @returns The path of the note that got created.
 */
async function followLink(linkText: string): Promise<string> {
  return await evalInObsidian({
    async callback({ app, layoutDelayInMilliseconds, lib: { waitUntil }, linkText: link, sourceNotePath }): Promise<string> {
      await sleep(layoutDelayInMilliseconds);

      const leaf = app.workspace.getLeaf(false);
      // The plugin patches `WorkspaceLeaf.openLinkText`, which is exactly what clicking an unresolved link calls.
      await leaf.openLinkText(link, sourceNotePath);

      const name = link.split('/').at(-1) ?? link;
      let createdPath = '';
      await waitUntil({
        message: `the note for ${link} to be created and opened`,
        predicate: () => {
          createdPath = app.vault.getMarkdownFiles().find((file) => file.basename === name)?.path ?? '';
          return createdPath !== '' && app.workspace.getActiveFile()?.path === createdPath;
        },
        timeoutInMilliseconds: 20_000
      });
      return createdPath;
    },
    input: { layoutDelayInMilliseconds: CAPTURE_LAYOUT_DELAY_IN_MILLISECONDS, linkText, sourceNotePath: SOURCE_NOTE_PATH },
    vaultPath: vaultPath()
  }).then(async (createdPath) => {
    await settleFrame();
    return createdPath;
  });
}

/**
 * Opens the linking note in Live Preview, optionally in a fresh tab with every other tab closed.
 *
 * @param isFreshTab - Whether to open it in a fresh tab, so no back arrow is lit.
 */
async function openSourceNote(isFreshTab: boolean): Promise<void> {
  await evalInObsidian({
    async callback({ app, isFreshTab: shouldOpenFreshTab, layoutDelayInMilliseconds, lib: { waitUntil }, notePath: path }): Promise<void> {
      await sleep(layoutDelayInMilliseconds);

      const file = app.vault.getFileByPath(path);
      if (!file) {
        throw new Error(`Note is missing from the vault: ${path}`);
      }

      const oldLeaves = shouldOpenFreshTab ? app.workspace.getLeavesOfType('markdown') : [];
      const leaf = app.workspace.getLeaf(shouldOpenFreshTab ? 'tab' : false);
      await leaf.openFile(file, { active: true, state: { mode: 'source', source: false } });
      for (const oldLeaf of oldLeaves) {
        if (oldLeaf !== leaf) {
          oldLeaf.detach();
        }
      }

      await waitUntil({
        message: 'the note to open',
        predicate: () => app.workspace.activeEditor?.file?.path === path,
        timeoutInMilliseconds: 20_000
      });
    },
    input: { isFreshTab, layoutDelayInMilliseconds: CAPTURE_LAYOUT_DELAY_IN_MILLISECONDS, notePath: SOURCE_NOTE_PATH },
    vaultPath: vaultPath()
  });
  await settleFrame();
}

/**
 * Reads the linking note's text, so the film can put it back.
 *
 * @returns The note's text.
 */
async function readSourceNote(): Promise<string> {
  return await evalInObsidian({
    async callback({ app, sourceNotePath }): Promise<string> {
      const file = app.vault.getFileByPath(sourceNotePath);
      if (!file) {
        throw new Error(`Note is missing from the vault: ${sourceNotePath}`);
      }
      return await app.vault.read(file);
    },
    input: { sourceNotePath: SOURCE_NOTE_PATH },
    vaultPath: vaultPath()
  });
}

/**
 * Deletes the folders the film created and puts the linking note's text back, so the last frame shows the first state
 * again.
 *
 * @param originalText - The linking note's text before the links were followed.
 */
async function restore(originalText: string): Promise<void> {
  await evalInObsidian({
    async callback({ app, createdFolders, lib: { waitUntil }, originalText: text, sourceNotePath }): Promise<void> {
      for (const folderPath of createdFolders) {
        const folder = app.vault.getFolderByPath(folderPath);
        if (folder) {
          await app.vault.delete(folder, true);
        }
      }

      const sourceFile = app.vault.getFileByPath(sourceNotePath);
      if (!sourceFile) {
        throw new Error(`Note is missing from the vault: ${sourceNotePath}`);
      }
      await app.vault.modify(sourceFile, text);

      await waitUntil({
        message: 'the created folders to go and the linking note to read as it began',
        predicate: () =>
          createdFolders.every((folderPath) => !app.vault.getAbstractFileByPath(folderPath))
          && (app.metadataCache.getFileCache(sourceFile)?.links ?? []).every((link) => !app.metadataCache.getFirstLinkpathDest(link.link, sourceNotePath)),
        timeoutInMilliseconds: 20_000
      });
    },
    input: { createdFolders: CREATED_FOLDERS, originalText, sourceNotePath: SOURCE_NOTE_PATH },
    vaultPath: vaultPath()
  });
}

/**
 * Brings every frame to the same resting state: every folder in the file explorer expanded, no notice, the caret at
 * the end of a plain line, and the editor unfocused, so no caret blinks between the first frame and the last.
 */
async function settleFrame(): Promise<void> {
  await evalInObsidian({
    async callback({ app, caretLine, settleDelayInMilliseconds }): Promise<void> {
      // A folder the tree has not expanded is a folder the reader cannot see, and each followed link creates one.
      const fileExplorerLeaf = app.workspace.getLeavesOfType('file-explorer')[0];
      if (fileExplorerLeaf) {
        const view: unknown = fileExplorerLeaf.view;
        for (const item of Object.values((view as FileExplorerView).fileItems)) {
          if (item.collapsed === true) {
            await item.setCollapsed?.(false);
          }
        }
      }

      // A notice is about the step before, never about the frame.
      for (const noticeEl of document.querySelectorAll('.notice')) {
        noticeEl.remove();
      }

      const editor = app.workspace.activeEditor?.editor;
      if (editor) {
        const line = Math.min(caretLine, editor.lastLine());
        editor.setCursor({ ch: editor.getLine(line).length, line });
      }

      const activeEl = document.activeElement;
      if (activeEl instanceof HTMLElement) {
        activeEl.blur();
      }

      await sleep(settleDelayInMilliseconds);
    },
    input: { caretLine: CARET_LINE, settleDelayInMilliseconds: SETTLE_DELAY_IN_MILLISECONDS },
    vaultPath: vaultPath()
  });
}

async function shoot(): Promise<Uint8Array> {
  const bytes = await captureObsidianScreenshot({
    heightInPixels: HEIGHT_IN_PIXELS,
    vaultPath: vaultPath(),
    widthInPixels: WIDTH_IN_PIXELS
  });

  expect(readPngDimensions(bytes)).toStrictEqual({
    heightInPixels: HEIGHT_IN_PIXELS,
    widthInPixels: WIDTH_IN_PIXELS
  });

  return bytes;
}

function vaultPath(): string {
  return getTemporaryVault().path;
}
