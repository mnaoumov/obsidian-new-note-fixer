import type {
  FuzzyMatch,
  TFolder
} from 'obsidian';

import { castTo } from '@mnaoumov/typescript-lib/object-utils';
import { strictProxy } from '@mnaoumov/typescript-test-toolkit/strict-proxy';
import {
  App,
  FuzzySuggestModal,
  TFile
} from 'obsidian';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

/**
 * `FolderSelectorModal` extends the REAL `FuzzySuggestModal` from
 * `obsidian-test-mocks`. The test-mocks shell intentionally leaves a few
 * Obsidian-internal members unimplemented (they are Obsidian's own, not
 * test-mocks logic): `getSuggestions` / `renderSuggestion` are declared
 * `abstract` on `SuggestModal` (no `super` body), and `chooser` /
 * `updateSuggestions` are not modeled at all. The source's `super.getSuggestions`,
 * `super.renderSuggestion`, `this.chooser` and `this.updateSuggestions` calls
 * therefore need those members supplemented. We do this by stubbing their
 * RETURN VALUE / BEHAVIOR on the real `FuzzySuggestModal.prototype` (the
 * sanctioned return-value stub), NOT by re-creating any test-mocks class body.
 */

const mockSearchFunction = vi.fn();
const mockSortSearchResults = vi.fn();
const mockInvokeAsyncSafely = vi.fn();

const mockFolders: TFolder[] = [
  strictProxy<TFolder>({ children: [], path: 'notes' }),
  strictProxy<TFolder>({ children: [], path: 'notes/daily' }),
  strictProxy<TFolder>({ children: [], path: 'attachments' })
];

interface ChooserStub {
  readonly setSuggestions: ReturnType<typeof vi.fn>;
}

interface CreateModalResult {
  readonly instance: FolderSelectorModalTestable;
  readonly promise: Promise<null | TFolder>;
}

interface FolderSelectorModalTestable {
  readonly app: App;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace this prototype stub before each case.
  chooser: ChooserStub;
  readonly getItems: () => TFolder[];
  readonly getItemText: (item: null | TFolder) => string;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace this prototype stub before each case.
  getSuggestions: (query: string) => FuzzyMatch<null | TFolder>[];
  readonly inputEl: HTMLInputElement;
  readonly onChooseItem: (item: null | TFolder) => void;
  readonly onClose: () => void;
  readonly onNoSuggestion: () => void;
  readonly onOpen: () => void;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace this prototype stub before each case.
  renderSuggestion: (item: FuzzyMatch<null | TFolder>, el: HTMLElement) => void;
  readonly selectSuggestion: (value: FuzzyMatch<null | TFolder>, $event: KeyboardEvent | MouseEvent) => void;
  readonly setPlaceholder: (placeholder: string) => void;
  // eslint-disable-next-line typescript-dev-toolkit/readonly-interface-members -- Tests replace this prototype stub before each case.
  updateSuggestions: ReturnType<typeof vi.fn>;
}

vi.mock('obsidian', async (importOriginal) => ({
  ...(await importOriginal<typeof import('obsidian')>()),
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- mock factory return type is inferred.
  prepareFuzzySearch: () => mockSearchFunction,
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- mock factory delegates to hoisted fn.
  sortSearchResults: (...$arguments: unknown[]): void => mockSortSearchResults(...$arguments)
}));

vi.mock('@mnaoumov/typescript-lib/async', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@mnaoumov/typescript-lib/async')>()),
  /*
   * Sanctioned borderline exception: stub the fire-and-forget helper so the async
   * create-folder flow becomes awaitable / synchronously drivable in tests.
   */
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return -- mock factory delegates to hoisted fn.
  invokeAsyncSafely: (...$arguments: unknown[]): void => mockInvokeAsyncSafely(...$arguments)
}));

// eslint-disable-next-line import-x/first, import-x/imports-first -- vi.mock must precede imports.
import { selectFolder } from './folder-selector.ts';

const fuzzySuggestModalPrototype = castTo<FolderSelectorModalTestable>(FuzzySuggestModal.prototype);

describe('selectFolder', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mockInvokeAsyncSafely.mockReset();
    mockSearchFunction.mockReset();
    mockSortSearchResults.mockReset();

    /*
     * Supplement the Obsidian-internal members that the test-mocks shell leaves abstract /
     * not modeled. `updateSuggestions` is the capture hook: the source calls
     * `this.updateSuggestions()` at the end of `onOpen`, which runs synchronously inside
     * `selectFolder` via the real `Modal.open()`, so its recorded `this` is the modal instance.
     */
    fuzzySuggestModalPrototype.updateSuggestions = vi.fn();
    fuzzySuggestModalPrototype.chooser = { setSuggestions: vi.fn() };
    fuzzySuggestModalPrototype.getSuggestions = vi.fn().mockReturnValue([]);
    fuzzySuggestModalPrototype.renderSuggestion = vi.fn();
  });

  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('selectFolder', () => {
    it('should return a promise', () => {
      const { promise } = createModal('/');

      expect(promise).toBeInstanceOf(Promise);
      // Let the real auto-close resolve to prevent hanging.
      vi.runOnlyPendingTimers();
    });

    it('should resolve with null when modal closes without selection', async () => {
      const { instance, promise } = createModal('/');

      instance.onClose();

      const result = await promise;
      expect(result).toBeNull();
    });

    it('should not resolve with null when modal closes after selection', async () => {
      const { instance, promise } = createModal('/');

      const folder = strictProxy<TFolder>({ path: 'notes' });
      instance.onChooseItem(folder);
      instance.selectSuggestion({ item: folder, match: { matches: [], score: 0 } }, castTo<MouseEvent>({}));
      instance.onClose();

      const result = await promise;
      expect(result).toBe(folder);
    });

    it('should resolve with chosen folder when item is selected', async () => {
      const { instance, promise } = createModal('/');

      const folder = strictProxy<TFolder>({ path: 'notes' });
      instance.onChooseItem(folder);

      const result = await promise;
      expect(result).toBe(folder);
    });

    it('should call invokeAsyncSafely when null item is chosen (create new folder)', () => {
      const { instance } = createModal('/');

      instance.onChooseItem(null);

      expect(mockInvokeAsyncSafely).toHaveBeenCalled();
      vi.runOnlyPendingTimers();
    });

    it('should resolve with created folder when vault.createFolder succeeds', async () => {
      const createdFolder = strictProxy<TFolder>({ path: 'new-folder' });
      mockInvokeAsyncSafely.mockImplementation(($function: () => Promise<void>): void => {
        $function().catch(() => {
          /*
          Intentionally swallowed for test
          */
        });
      });

      const { instance, promise } = createModal('/');
      instance.inputEl.value = 'new-folder';

      castTo<ReturnType<typeof vi.fn>>(instance.app.vault.createFolder).mockResolvedValue(createdFolder);

      instance.onChooseItem(null);

      const result = await promise;
      expect(result).toBe(createdFolder);
    });

    it('should reopen modal with input value when vault.createFolder fails', async () => {
      mockInvokeAsyncSafely.mockImplementation(($function: () => Promise<void>): void => {
        $function().catch(() => {
          /*
          Intentionally swallowed for test
          */
        });
      });

      const { instance } = createModal('/');
      instance.inputEl.value = 'existing-folder';

      castTo<ReturnType<typeof vi.fn>>(instance.app.vault.createFolder).mockRejectedValue(new Error('Folder exists'));

      instance.onChooseItem(null);

      await vi.waitFor(() => {
        expect(instance.inputEl.value).toBe('existing-folder');
      });

      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal.getItems', () => {
    it('should return all folders from vault', () => {
      const { instance } = createModal('/');

      const items = instance.getItems();

      expect(items).toBe(mockFolders);
      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal recent folders', () => {
    it('should put the folders with the newest notes first, newest first, up to the count', () => {
      const folders = createRecentFolders();
      const { instance } = createModal('/', false, folders.all, 2);

      const paths = instance.getItems().map((folder) => folder.path);

      expect(paths).toStrictEqual(['daily', 'projects', '/', 'archive', 'attachments']);
      vi.runOnlyPendingTimers();
    });

    it('should count only notes, not attachments', () => {
      const folders = createRecentFolders();
      const { instance } = createModal('/', false, folders.all, 20);

      const paths = instance.getItems().map((folder) => folder.path);

      expect(paths).toStrictEqual(['daily', 'projects', 'archive', '/', 'attachments']);
      vi.runOnlyPendingTimers();
    });

    it('should keep the vault order when the count is 0', () => {
      const folders = createRecentFolders();
      const { instance } = createModal('/', false, folders.all, 0);

      expect(instance.getItems()).toBe(folders.all);
      vi.runOnlyPendingTimers();
    });

    it('should keep the folder the query names on top, then the recent folders, for a query with no search parts', () => {
      const folders = createRecentFolders();
      const { instance } = createModal('/', false, folders.all, 2);

      const paths = instance.getSuggestions('/').map((result) => result.item?.path);

      expect(paths).toStrictEqual(['/', 'daily', 'projects', 'archive', 'attachments']);
      vi.runOnlyPendingTimers();
    });

    it('should label recent folders and only them', () => {
      const folders = createRecentFolders();
      const { instance } = createModal('/', false, folders.all, 1);
      instance.getItems();

      const recentEl = createDiv();
      instance.renderSuggestion({ item: folders.daily, match: { matches: [], score: 0 } }, recentEl);
      const otherEl = createDiv();
      instance.renderSuggestion({ item: folders.projects, match: { matches: [], score: 0 } }, otherEl);

      expect(recentEl.querySelector('.new-note-fixer-recent-folder')?.textContent).toBe('recent');
      expect(otherEl.querySelector('.new-note-fixer-recent-folder')).toBeNull();
      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal.getItemText', () => {
    it('should return folder path for non-null item', () => {
      const { instance } = createModal('/');

      const text = instance.getItemText(strictProxy<TFolder>({ path: 'my-folder' }));

      expect(text).toBe('my-folder');
      vi.runOnlyPendingTimers();
    });

    it('should return empty string for null item', () => {
      const { instance } = createModal('/');

      const text = instance.getItemText(null);

      expect(text).toBe('');
      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal.getSuggestions', () => {
    it('should delegate to super for empty query', () => {
      const { instance } = createModal('/');

      const results = instance.getSuggestions('');

      expect(results).toEqual([]);
      expect(fuzzySuggestModalPrototype.getSuggestions).toHaveBeenCalled();
      vi.runOnlyPendingTimers();
    });

    it('should delegate to super for whitespace-only query', () => {
      const { instance } = createModal('/');

      const results = instance.getSuggestions(' '.repeat(3));

      expect(results).toEqual([]);
      expect(fuzzySuggestModalPrototype.getSuggestions).toHaveBeenCalled();
      vi.runOnlyPendingTimers();
    });

    it('should return matching folders for non-empty query', () => {
      mockSearchFunction.mockReturnValue({ matches: [[0, 5]], score: -1 });

      const { instance } = createModal('/');

      const results = instance.getSuggestions('notes');

      expect(results.length).toBeGreaterThan(0);
      vi.runOnlyPendingTimers();
    });

    it('should sort combined matches from multi-word queries', () => {
      mockSearchFunction.mockReturnValue({ matches: [[0, 3]], score: -1 });

      const { instance } = createModal('/');

      const results = instance.getSuggestions('notes daily');

      expect(results.length).toBeGreaterThan(0);
      vi.runOnlyPendingTimers();
    });

    it('should not include unmatched folders', () => {
      mockSearchFunction.mockReturnValue(null);

      const { instance } = createModal('/');

      const results = instance.getSuggestions('xyz');

      expect(results).toHaveLength(1);
      expect(results[0]?.item).toBeNull();
      vi.runOnlyPendingTimers();
    });

    it('should prepend null item when first result path does not match query', () => {
      mockSearchFunction.mockReturnValue({ matches: [[0, 3]], score: -1 });

      const { instance } = createModal('/');

      const results = instance.getSuggestions('not');

      expect(results[0]?.item).toBeNull();
      vi.runOnlyPendingTimers();
    });

    it('should not prepend null item when first result path matches query exactly', () => {
      mockSearchFunction.mockReturnValue({ matches: [[0, 5]], score: -1 });
      mockSortSearchResults.mockImplementation((array: unknown[]) => array);

      const { instance } = createModal('/');

      const results = instance.getSuggestions('notes');

      expect(results[0]?.item).not.toBeNull();
      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal.selectSuggestion', () => {
    it('should set isSelected to true', () => {
      const { instance, promise } = createModal('/');

      const mockMatch = { item: strictProxy<TFolder>({ path: 'notes' }), match: { matches: [], score: 0 } };
      instance.selectSuggestion(mockMatch, castTo<MouseEvent>({}));

      /*
       * `selectSuggestion` set `isSelected`, so the real auto-close does NOT resolve null.
       * The chosen suggestion's `onChooseSuggestion` resolved it.
       */
      vi.runOnlyPendingTimers();
      return expect(promise).resolves.toEqual({ path: 'notes' });
    });
  });

  describe('FolderSelectorModal.onOpen', () => {
    it('should set placeholder and initial query', () => {
      const { instance } = createModal('my-folder');

      const setPlaceholderSpy = vi.spyOn(instance, 'setPlaceholder');
      instance.onOpen();

      expect(setPlaceholderSpy).toHaveBeenCalledWith('Select a folder...');
      // The real `setPlaceholder` writes through to the input element.
      expect(instance.inputEl.placeholder).toBe('Select a folder...');
      expect(instance.inputEl.value).toBe('my-folder');
      expect(instance.updateSuggestions).toHaveBeenCalled();
      vi.runOnlyPendingTimers();
    });

    /*
     * The box always offers to CREATE the folder named in it, so it is a name field at all times. Both
     * cases read the ATTRIBUTE rather than the `spellcheck` IDL property, because the value being
     * corrected — the `spellcheck="false"` Obsidian hardcodes onto every `SuggestModal` input — is itself
     * an attribute, and the IDL property reports a default for a missing one.
     */
    it('should spell-check the box when the vault asks for it', () => {
      const { instance } = createModal('my-folder', true);

      instance.onOpen();

      expect(instance.inputEl.getAttribute('spellcheck')).toBe('true');
      vi.runOnlyPendingTimers();
    });

    it('should not spell-check the box when the vault has spell check off', () => {
      // Read in both directions on purpose: a single reading with the setting ON is indistinguishable
      // from a box that is simply always checked, so only the pair proves it FOLLOWS the setting.
      const { instance } = createModal('my-folder', false);

      instance.onOpen();

      expect(instance.inputEl.getAttribute('spellcheck')).toBe('false');
      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal.onNoSuggestion', () => {
    it('should set empty match in chooser', () => {
      const { instance } = createModal('/');

      instance.onNoSuggestion();

      expect(instance.chooser.setSuggestions).toHaveBeenCalledWith([
        { item: null, match: { matches: [], score: 0 } }
      ]);
      vi.runOnlyPendingTimers();
    });
  });

  describe('FolderSelectorModal.renderSuggestion', () => {
    it('should return early for non-null item', () => {
      const { instance } = createModal('/');

      const el = createDiv();
      const addClassSpy = vi.spyOn(el, 'addClass');

      const match = { item: strictProxy<TFolder>({ path: 'notes' }), match: { matches: [], score: 0 } };
      instance.renderSuggestion(match, el);

      expect(addClassSpy).not.toHaveBeenCalled();
      vi.runOnlyPendingTimers();
    });

    it('should render create UI for null item', () => {
      const { instance } = createModal('/');

      instance.inputEl.value = 'new-folder';

      const el = createDiv();
      const match = { item: null, match: { matches: [], score: 0 } };
      instance.renderSuggestion(match, el);

      expect(el.hasClass('suggestion-item')).toBe(true);
      expect(el.hasClass('mod-complex')).toBe(true);
      expect(el.querySelector('.suggestion-title')?.textContent).toBe('new-folder');
      expect(el.querySelector('.suggestion-action')?.textContent).toBe('Enter to create');
      vi.runOnlyPendingTimers();
    });
  });
});

interface AppStatics {
  readonly createConfigured__: () => App;
}

interface RecentFolders {
  readonly all: TFolder[];
  readonly daily: TFolder;
  readonly projects: TFolder;
}

interface TFileStatics {
  readonly create__: (vault: App['vault'], path: string) => TFile;
}

function createModal(initialQuery: string, isSpellcheckEnabled = false, folders: TFolder[] = mockFolders, recentFolderCount = 0): CreateModalResult {
  const mockApp = strictProxy<App>({
    vault: strictProxy<App['vault']>({
      createFolder: vi.fn(),
      getAllFolders: vi.fn().mockReturnValue(folders),
      // Only ever asked for `spellcheck`, by the `onOpen` call that decides whether the box is checked.
      getConfig: castTo<App['vault']['getConfig']>(vi.fn((key: string) => key === 'spellcheck' ? isSpellcheckEnabled : undefined))
    })
  });

  const promise = selectFolder({ app: mockApp, initialQuery, recentFolderCount });

  /*
   * `selectFolder` synchronously runs the real `Modal.open()`, whose `onOpen` calls
   * `this.updateSuggestions()`. Recover the modal instance from the mock's recorded `this`.
   */
  const contexts = vi.mocked(fuzzySuggestModalPrototype.updateSuggestions).mock.contexts;
  const instance = castTo<FolderSelectorModalTestable | undefined>(contexts.at(-1));
  if (!instance) {
    throw new Error('Modal was not captured');
  }

  return { instance, promise };
}

function createNote(path: string, ctime: number): TFile {
  const app = castTo<AppStatics>(App).createConfigured__();
  const file = castTo<TFileStatics>(TFile).create__(app.vault, path);
  file.stat = { ctime, mtime: ctime, size: 0 };
  return file;
}

/**
 * Five folders in vault order: the root and `archive` hold old notes, `projects` a newer one, `daily` the newest,
 * and `attachments` only an image newer than all of them.
 *
 * @returns The folders.
 */
function createRecentFolders(): RecentFolders {
  const root = strictProxy<TFolder>({ children: [createNote('Root.md', 10)], path: '/' });
  const archive = strictProxy<TFolder>({ children: [createNote('archive/Old.md', 20)], path: 'archive' });
  const attachments = strictProxy<TFolder>({ children: [createNote('attachments/Image.png', 1000)], path: 'attachments' });
  const projects = strictProxy<TFolder>({ children: [createNote('projects/Plan.md', 300)], path: 'projects' });
  const daily = strictProxy<TFolder>({
    children: [createNote('daily/2026-11-20.md', 400), createNote('daily/2026-11-01.md', 50), createSubfolder('daily/sub')],
    path: 'daily'
  });
  return { all: [root, archive, attachments, projects, daily], daily, projects };
}

function createSubfolder(path: string): TFolder {
  return strictProxy<TFolder>({ children: [], path });
}
