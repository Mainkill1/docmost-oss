import { mergeAttributes, Node } from '@tiptap/core';
import { ReactNodeViewRenderer } from '@tiptap/react';

export interface PageFileBrowserOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

export type PageFileBrowserSortBy =
  | 'name'
  | 'createdAt'
  | 'updatedAt'
  | 'size'
  | 'type'
  | 'directory';

export type PageFileBrowserSortDirection = 'asc' | 'desc';

export interface PageFileBrowserAttributes {
  title?: string;
  filters?: string;
  directoryFilter?: string;
  sortBy?: PageFileBrowserSortBy;
  sortDirection?: PageFileBrowserSortDirection;
  maxItems?: number;
  showSize?: boolean;
  showType?: boolean;
  showDate?: boolean;
  showDirectory?: boolean;
  collapsed?: boolean;
}

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    pageFileBrowser: {
      insertPageFileBrowser: (
        attributes?: PageFileBrowserAttributes,
      ) => ReturnType;
    };
  }
}

function boolAttr(value: string | null, fallback: boolean) {
  if (value === null) return fallback;
  return value !== 'false';
}

function numberAttr(value: string | null, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export const PageFileBrowser = Node.create<PageFileBrowserOptions>({
  name: 'pageFileBrowser',
  group: 'block',
  atom: true,
  draggable: true,
  isolating: true,
  selectable: true,

  addOptions() {
    return {
      HTMLAttributes: {},
      view: null,
    };
  },

  addAttributes() {
    return {
      title: {
        default: 'Attached files',
        parseHTML: (element) =>
          element.getAttribute('data-file-browser-title') || 'Attached files',
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-title': attrs.title,
        }),
      },
      filters: {
        default: '*',
        parseHTML: (element) =>
          element.getAttribute('data-file-browser-filters') || '*',
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-filters': attrs.filters,
        }),
      },
      directoryFilter: {
        default: 'all',
        parseHTML: (element) =>
          element.getAttribute('data-file-browser-directory') || 'all',
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-directory': attrs.directoryFilter,
        }),
      },
      sortBy: {
        default: 'name',
        parseHTML: (element) =>
          element.getAttribute('data-file-browser-sort-by') || 'name',
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-sort-by': attrs.sortBy,
        }),
      },
      sortDirection: {
        default: 'asc',
        parseHTML: (element) =>
          element.getAttribute('data-file-browser-sort-direction') || 'asc',
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-sort-direction': attrs.sortDirection,
        }),
      },
      maxItems: {
        default: 0,
        parseHTML: (element) =>
          numberAttr(element.getAttribute('data-file-browser-max-items'), 0),
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-max-items': attrs.maxItems ?? 0,
        }),
      },
      showSize: {
        default: true,
        parseHTML: (element) =>
          boolAttr(element.getAttribute('data-file-browser-show-size'), true),
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-show-size': String(attrs.showSize ?? true),
        }),
      },
      showType: {
        default: true,
        parseHTML: (element) =>
          boolAttr(element.getAttribute('data-file-browser-show-type'), true),
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-show-type': String(attrs.showType ?? true),
        }),
      },
      showDate: {
        default: false,
        parseHTML: (element) =>
          boolAttr(element.getAttribute('data-file-browser-show-date'), false),
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-show-date': String(attrs.showDate ?? false),
        }),
      },
      showDirectory: {
        default: true,
        parseHTML: (element) =>
          boolAttr(
            element.getAttribute('data-file-browser-show-directory'),
            true,
          ),
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-show-directory': String(
            attrs.showDirectory ?? true,
          ),
        }),
      },
      collapsed: {
        default: false,
        parseHTML: (element) =>
          boolAttr(element.getAttribute('data-file-browser-collapsed'), false),
        renderHTML: (attrs: PageFileBrowserAttributes) => ({
          'data-file-browser-collapsed': String(attrs.collapsed ?? false),
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: `div[data-type="${this.name}"]` }];
  },

  renderHTML({ HTMLAttributes }) {
    const title = HTMLAttributes['data-file-browser-title'] || 'Attached files';
    const filters = HTMLAttributes['data-file-browser-filters'] || '*';

    return [
      'div',
      mergeAttributes(
        { 'data-type': this.name },
        this.options.HTMLAttributes,
        HTMLAttributes,
      ),
      ['span', {}, `${title} (${filters})`],
    ];
  },

  addCommands() {
    return {
      insertPageFileBrowser:
        (attributes) =>
        ({ commands }) =>
          commands.insertContent({
            type: this.name,
            attrs: attributes,
          }),
    };
  },

  addNodeView() {
    if (!this.options.view) return null;
    this.editor.isInitialized = true;
    return ReactNodeViewRenderer(this.options.view);
  },
});
