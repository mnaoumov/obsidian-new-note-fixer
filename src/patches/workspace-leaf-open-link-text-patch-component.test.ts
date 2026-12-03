import type { PluginNoticeComponent } from '@mnaoumov/obsidian-lib/components/plugin-notice-component';
import type { ConfirmParams } from '@mnaoumov/obsidian-lib/modals/confirm';
import type { ResourceLockComponent } from '@mnaoumov/obsidian-lib/resource-lock';
import type {
  App,
  OpenViewState,
  TFolder,
  WorkspaceLeaf as WorkspaceLeafType
} from 'obsidian';

import { noop } from '@mnaoumov/typescript-lib/function';
import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import { WorkspaceLeaf } from 'obsidian';
import {
  afterEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { PluginSettingsComponent } from '../plugin-settings-component.ts';
import type { PluginSettings } from '../plugin-settings.ts';

import { NewNoteLocationMode } from '../plugin-settings.ts';
import { WorkspaceLeafOpenLinkTextPatchComponent } from './workspace-leaf-open-link-text-patch-component.ts';

/**
 * The component is driven through the REAL `MonkeyAroundComponent` from
 * `@mnaoumov/obsidian-lib` (never mocked): `component.load()` really patches
 * `WorkspaceLeaf.prototype.openLinkText`, and the test asserts by invoking the
 * really-patched method. `WorkspaceLeaf.openLinkText` is an Obsidian-internal
 * member the `obsidian-test-mocks` shell does not model, so we supplement it
 * with a `vi.fn()` that doubles as the original method (the `next` handler the
 * patch wraps) — a sanctioned return-value/behavior supplement, not a
 * re-implementation of any obsidian-lib / test-mocks logic.
 *
 * Only the plugin's OWN sibling module (`folder-selector`), the obsidian-lib
 * `link` utilities (`editReferences` / `generateMarkdownLink`), and the obsidian-lib
 * `confirm` modal are stubbed for their return values — driving those for real
 * would require a full vault with file contents or live user interaction with a
 * modal. `confirm` is an interactive UI helper, so it is supplemented for its
 * boolean return, not re-implemented. The notice is delivered through the
 * injected `PluginNoticeComponent.showNotice`, stubbed on the proxy in
 * `createComponent`.
 */

const hoisted = vi.hoisted(() => ({
  mockConfirm: vi.fn<(params: ConfirmParams) => Promise<boolean>>(),
  mockEditLinks: vi.fn(),
  mockGenerateMarkdownLink: vi.fn(),
  mockSelectFolder: vi.fn(),
  mockShowNotice: vi.fn()
}));

vi.mock('obsidian', async (importOriginal) => ({
  ...(await importOriginal<typeof import('obsidian')>())
}));

vi.mock('@mnaoumov/obsidian-lib/link', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/obsidian-lib/link')>()),
  editReferences: hoisted.mockEditLinks,
  generateMarkdownLink: hoisted.mockGenerateMarkdownLink
}));

vi.mock('@mnaoumov/obsidian-lib/modals/confirm', () => ({
  confirm: hoisted.mockConfirm
}));

vi.mock('../folder-selector.ts', () => ({
  selectFolder: hoisted.mockSelectFolder
}));

interface CreateComponentOptions {
  // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
  readonly getFirstLinkpathDest?: App['metadataCache']['getFirstLinkpathDest'];
  readonly newFileParentPath?: string;
  readonly newNoteLocationMode?: NewNoteLocationMode;
}

interface CreateComponentResult {
  readonly app: App;
  readonly next: ReturnType<typeof vi.fn>;
  readonly openLinkText: (linktext: string, sourcePath: string, openViewState?: OpenViewState) => Promise<void>;
}

interface EditLinksMockParams {
  readonly referenceConverter: (link: LinkInfo) => unknown;
}

interface LinkInfo {
  readonly link: string;
  readonly original: string;
}

type OpenLinkTextFunction = WorkspaceLeafType['openLinkText'];

interface PatchedPrototype {
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests install and remove the prototype patch between cases.
  openLinkText: OpenLinkTextFunction;
}

const DEFAULT_NEW_FILE_PARENT_PATH = 'notes';

const loadedComponents: WorkspaceLeafOpenLinkTextPatchComponent[] = [];
const patchedPrototype = castTo<PatchedPrototype>(WorkspaceLeaf.prototype);

describe('WorkspaceLeafOpenLinkTextPatchComponent', () => {
  afterEach(() => {
    while (loadedComponents.length > 0) {
      loadedComponents.pop()?.unload();
    }
    // Remove the supplemented Obsidian-internal method to avoid cross-file prototype leakage.
    delete castTo<Partial<PatchedPrototype>>(WorkspaceLeaf.prototype).openLinkText;
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('should pass through when the linked file already exists', async () => {
    const existingFile = { path: 'notes/test.md' };
    // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
    const { next, openLinkText } = createComponent({ getFirstLinkpathDest: vi.fn().mockReturnValue(existingFile) });

    await openLinkText('test', 'source.md');

    expect(next).toHaveBeenCalledWith('test', 'source.md', undefined);
  });

  it('should use the absolute path when the link starts with a slash', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('/notes/test', 'source.md');

    expect(next).toHaveBeenCalledWith('/notes/test', 'source.md', undefined);
  });

  it('should resolve relative paths against the new file parent', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('test', 'source.md');

    expect(next).toHaveBeenCalledWith('/notes/test', 'source.md', undefined);
  });

  it('should resolve a ./ path against the source note folder, not the new file parent', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('./Assets/Note.md', 'Notes/Project/Project.md');

    expect(next).toHaveBeenCalledWith('/Notes/Project/Assets/Note.md', 'Notes/Project/Project.md', undefined);
  });

  it('should resolve a ../ path against the source note folder', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('../Shared/Note', 'Notes/Project/Project.md');

    expect(next).toHaveBeenCalledWith('/Notes/Shared/Note', 'Notes/Project/Project.md', undefined);
  });

  it('should resolve a ./ path against the vault root for a source note at the root', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('./Assets/Note', 'source.md');

    expect(next).toHaveBeenCalledWith('/Assets/Note', 'source.md', undefined);
  });

  it('should resolve a ./ path against the new file parent when there is no source note', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('./test', '');

    expect(next).toHaveBeenCalledWith('/notes/test', '', undefined);
  });

  it('should seed the picker with the source-relative folder and skip the confirm for a ./ path in AskForCurrentNoteFolderFirst mode', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.AskForCurrentNoteFolderFirst });
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'selected' }));

    await openLinkText('./Assets/Note', 'Notes/Project/Project.md');

    expect(hoisted.mockConfirm).not.toHaveBeenCalled();
    expect(hoisted.mockSelectFolder).toHaveBeenCalledWith(expect.objectContaining({ initialQuery: 'Notes/Project/Assets', recentFolderCount: 5 }));
    expect(next).toHaveBeenCalledWith('/selected/Note', 'Notes/Project/Project.md', undefined);
  });

  it('should show an error for a wrong relative path starting with ../', async () => {
    const { next, openLinkText } = createComponent({ newFileParentPath: '.' });
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(noop);

    await openLinkText('../other/test', 'source.md');

    expect(hoisted.mockShowNotice).toHaveBeenCalledWith('Wrong relative path: ../other/test');
    expect(consoleErrorSpy).toHaveBeenCalledWith('Wrong relative path: ../other/test');
    expect(next).not.toHaveBeenCalled();
  });

  it('should prompt for a folder when the mode is PromptForFolder', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.PromptForFolder });
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'selected' }));

    await openLinkText('test', 'source.md');

    expect(hoisted.mockConfirm).not.toHaveBeenCalled();
    expect(hoisted.mockSelectFolder).toHaveBeenCalled();
    expect(next).toHaveBeenCalledWith('/selected/test', 'source.md', undefined);
  });

  it('should return early when the user cancels the folder selection', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.PromptForFolder });
    hoisted.mockSelectFolder.mockResolvedValue(null);

    await openLinkText('test', 'source.md');

    expect(next).not.toHaveBeenCalled();
  });

  it('should use the root as the default folder when the directory resolves to a dot', async () => {
    const { next, openLinkText } = createComponent({ newFileParentPath: '.', newNoteLocationMode: NewNoteLocationMode.PromptForFolder });
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'root' }));

    await openLinkText('test', 'source.md');

    expect(hoisted.mockSelectFolder).toHaveBeenCalledWith(expect.objectContaining({ initialQuery: '/', recentFolderCount: 5 }));
    expect(next).toHaveBeenCalledWith('/root/test', 'source.md', undefined);
  });

  it('should seed the picker with the current note folder when the mode is AskForCurrentNoteFolderFirst and the user confirms', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.AskForCurrentNoteFolderFirst });
    hoisted.mockConfirm.mockResolvedValue(true);
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'selected' }));

    await openLinkText('test', 'projects/source.md');

    expect(hoisted.mockConfirm).toHaveBeenCalled();
    const title = castTo<DocumentFragment>(hoisted.mockConfirm.mock.calls[0]?.[0].title);
    expect(title.querySelector('code')?.textContent).toBe('New Note Fixer');
    expect(hoisted.mockSelectFolder).toHaveBeenCalledWith(expect.objectContaining({ initialQuery: 'projects', recentFolderCount: 5 }));
    expect(next).toHaveBeenCalledWith('/selected/test', 'projects/source.md', undefined);
  });

  it('should seed the picker with the root when the confirmed current note is at the vault root', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.AskForCurrentNoteFolderFirst });
    hoisted.mockConfirm.mockResolvedValue(true);
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'selected' }));

    await openLinkText('test', 'source.md');

    expect(hoisted.mockSelectFolder).toHaveBeenCalledWith(expect.objectContaining({ initialQuery: '/', recentFolderCount: 5 }));
    expect(next).toHaveBeenCalledWith('/selected/test', 'source.md', undefined);
  });

  it('should seed the picker with the default folder when the mode is AskForCurrentNoteFolderFirst and the user declines', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.AskForCurrentNoteFolderFirst });
    hoisted.mockConfirm.mockResolvedValue(false);
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'selected' }));

    await openLinkText('test', 'projects/source.md');

    expect(hoisted.mockConfirm).toHaveBeenCalled();
    expect(hoisted.mockSelectFolder).toHaveBeenCalledWith(expect.objectContaining({ initialQuery: 'notes', recentFolderCount: 5 }));
    expect(next).toHaveBeenCalledWith('/selected/test', 'projects/source.md', undefined);
  });

  it('should not confirm in AskForCurrentNoteFolderFirst mode when there is no source note', async () => {
    const { next, openLinkText } = createComponent({ newNoteLocationMode: NewNoteLocationMode.AskForCurrentNoteFolderFirst });
    hoisted.mockSelectFolder.mockResolvedValue(strictProxy<TFolder>({ path: 'selected' }));

    await openLinkText('test', '');

    expect(hoisted.mockConfirm).not.toHaveBeenCalled();
    expect(hoisted.mockSelectFolder).toHaveBeenCalledWith(expect.objectContaining({ initialQuery: 'notes', recentFolderCount: 5 }));
    expect(next).toHaveBeenCalledWith('/selected/test', '', undefined);
  });

  it('should edit links when the created file differs from the original linked file', async () => {
    const createdFile = { path: 'notes/test.md' };
    const getFirstLinkpathDestination = vi.fn()
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(createdFile)
      .mockReturnValueOnce(null);
    // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
    const { openLinkText } = createComponent({ getFirstLinkpathDest: getFirstLinkpathDestination });
    hoisted.mockEditLinks.mockResolvedValue(undefined);

    await openLinkText('test', 'source.md');

    expect(hoisted.mockEditLinks).toHaveBeenCalled();
  });

  it('should not edit links when the created file matches the original linked file', async () => {
    const createdFile = { path: 'notes/test.md' };
    const getFirstLinkpathDestination = vi.fn()
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(createdFile)
      .mockReturnValueOnce(createdFile);
    // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
    const { openLinkText } = createComponent({ getFirstLinkpathDest: getFirstLinkpathDestination });

    await openLinkText('test', 'source.md');

    expect(hoisted.mockEditLinks).not.toHaveBeenCalled();
  });

  it('should include the subpath in the link passed to next', async () => {
    const { next, openLinkText } = createComponent();

    await openLinkText('test#heading', 'source.md');

    expect(next).toHaveBeenCalledWith('/notes/test#heading', 'source.md', undefined);
  });

  it('should generate a markdown link only for the matching original link', async () => {
    const createdFile = { path: 'notes/test.md' };
    const getFirstLinkpathDestination = vi.fn()
      .mockReturnValueOnce(null)
      .mockReturnValueOnce(createdFile)
      .mockReturnValueOnce(null);
    // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
    const { app, openLinkText } = createComponent({ getFirstLinkpathDest: getFirstLinkpathDestination });
    hoisted.mockGenerateMarkdownLink.mockReturnValue('[[notes/test]]');
    hoisted.mockEditLinks.mockImplementation((params: EditLinksMockParams): void => {
      expect(params.referenceConverter({ link: 'test', original: '[[test]]' })).toBe('[[notes/test]]');
      expect(params.referenceConverter({ link: 'other', original: '[[other]]' })).toBeUndefined();
    });

    await openLinkText('test', 'source.md');

    expect(hoisted.mockEditLinks).toHaveBeenCalled();
    expect(hoisted.mockGenerateMarkdownLink).toHaveBeenCalledWith({
      app,
      originalLink: '[[test]]',
      sourcePathOrFile: 'source.md',
      targetPathOrFile: createdFile
    });
  });
});

function createComponent(options: CreateComponentOptions = {}): CreateComponentResult {
  const app = strictProxy<App>({
    fileManager: strictProxy<App['fileManager']>({
      getNewFileParent: vi.fn().mockReturnValue({ path: options.newFileParentPath ?? DEFAULT_NEW_FILE_PARENT_PATH })
    }),
    metadataCache: strictProxy<App['metadataCache']>({
      // eslint-disable-next-line unicorn/name-replacements -- `getFirstLinkpathDest` is an Obsidian `MetadataCache` method name.
      getFirstLinkpathDest: options.getFirstLinkpathDest ?? vi.fn().mockReturnValue(null)
    })
  });
  const pluginSettingsComponent = strictProxy<PluginSettingsComponent>({
    settings: strictProxy<PluginSettings>({
      newNoteLocationMode: options.newNoteLocationMode ?? NewNoteLocationMode.DefaultLocation,
      recentFolderCount: 5
    })
  });

  /*
   * Supplement the not-modeled `WorkspaceLeaf.openLinkText` BEFORE loading so the real
   * `registerMethodPatch` captures it as the original method (the `next` handler).
   */
  const next = vi.fn();
  patchedPrototype.openLinkText = next;

  const component = new WorkspaceLeafOpenLinkTextPatchComponent({
    app,
    pluginNoticeComponent: strictProxy<PluginNoticeComponent>({ showNotice: hoisted.mockShowNotice }),
    pluginSettingsComponent,
    resourceLockComponent: strictProxy<ResourceLockComponent>({})
  });
  component.load();
  loadedComponents.push(component);

  return {
    app,
    next,
    async openLinkText(linktext, sourcePath, openViewState): Promise<void> {
      await patchedPrototype.openLinkText.call(strictProxy<WorkspaceLeafType>({}), linktext, sourcePath, openViewState);
    }
  };
}
