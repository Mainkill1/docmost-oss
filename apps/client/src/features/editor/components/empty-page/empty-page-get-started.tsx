type EmptyPageGetStartedProps = {
  pageId: string;
  editable: boolean;
};

// The empty-page "Get started" chips only offered base/kanban conversion, which
// is part of the deferred Bases feature. With Bases removed there is nothing to
// offer here, so this renders nothing. The export is preserved so importers
// (full-editor) still resolve.
export function EmptyPageGetStarted(_props: EmptyPageGetStartedProps) {
  return null;
}
