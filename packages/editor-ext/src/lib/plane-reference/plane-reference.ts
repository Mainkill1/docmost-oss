import { mergeAttributes, Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import { sanitizeUrl } from "../utils";

export type PlaneReferenceType =
  | "workspace"
  | "project"
  | "issue"
  | "cycle"
  | "module"
  | "page"
  | "view";

export interface PlaneReferenceOptions {
  HTMLAttributes: Record<string, any>;
  view: any;
}

export interface PlaneReferenceAttributes {
  url: string;
  type: PlaneReferenceType;
  title?: string;
  workspaceSlug?: string;
  projectId?: string;
  issueId?: string;
  issueKey?: string;
  entityId?: string;
  state?: string;
  updatedAt?: string;
}

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    planeReference: {
      insertPlaneReference: (
        attributes: PlaneReferenceAttributes,
      ) => ReturnType;
    };
  }
}

export const PlaneReference = Node.create<PlaneReferenceOptions>({
  name: "planeReference",
  group: "block",
  atom: true,
  selectable: true,
  draggable: true,

  addOptions() {
    return {
      HTMLAttributes: {},
      view: null,
    };
  },

  addAttributes() {
    return {
      url: {
        default: "",
        parseHTML: (element) =>
          sanitizeUrl(element.getAttribute("data-plane-url")),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-url": sanitizeUrl(attrs.url),
        }),
      },
      type: {
        default: "issue",
        parseHTML: (element) => element.getAttribute("data-plane-type"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-type": attrs.type,
        }),
      },
      title: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-title"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-title": attrs.title,
        }),
      },
      workspaceSlug: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-workspace"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-workspace": attrs.workspaceSlug,
        }),
      },
      projectId: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-project-id"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-project-id": attrs.projectId,
        }),
      },
      issueId: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-issue-id"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-issue-id": attrs.issueId,
        }),
      },
      issueKey: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-issue-key"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-issue-key": attrs.issueKey,
        }),
      },
      entityId: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-entity-id"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-entity-id": attrs.entityId,
        }),
      },
      state: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-state"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-state": attrs.state,
        }),
      },
      updatedAt: {
        default: undefined,
        parseHTML: (element) => element.getAttribute("data-plane-updated-at"),
        renderHTML: (attrs: PlaneReferenceAttributes) => ({
          "data-plane-updated-at": attrs.updatedAt,
        }),
      },
    };
  },

  parseHTML() {
    return [{ tag: `div[data-type="${this.name}"]` }];
  },

  renderHTML({ HTMLAttributes }) {
    const title =
      HTMLAttributes["data-plane-title"] || HTMLAttributes["data-plane-url"];

    return [
      "div",
      mergeAttributes(
        { "data-type": this.name },
        this.options.HTMLAttributes,
        HTMLAttributes,
      ),
      [
        "a",
        {
          href: sanitizeUrl(HTMLAttributes["data-plane-url"]),
          target: "blank",
          rel: "noreferrer",
        },
        title,
      ],
    ];
  },

  addCommands() {
    return {
      insertPlaneReference:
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
