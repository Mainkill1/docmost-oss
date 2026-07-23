import { Extension } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { resolvePlaneReference } from "@/features/plane/services/plane-service";

function looksLikePlaneUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();
    const localHost =
      host === "localhost" ||
      host === "host.docker.internal" ||
      host === "plane" ||
      host === "plane-proxy" ||
      host.startsWith("127.") ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host);
    const path = url.pathname.split("/").filter(Boolean);
    return (
      localHost &&
      (path.includes("browse") ||
        path.includes("projects") ||
        path.includes("wiki"))
    );
  } catch (err) {
    return false;
  }
}

export const PlanePaste = Extension.create({
  name: "planePaste",

  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handlePaste: (_view, event) => {
            const text = event.clipboardData?.getData("text/plain")?.trim();
            if (!text || !looksLikePlaneUrl(text)) return false;

            event.preventDefault();
            resolvePlaneReference(text)
              .then((reference) => {
                this.editor
                  .chain()
                  .focus()
                  .insertPlaneReference(reference as any)
                  .run();
              })
              .catch(() => {
                this.editor.chain().focus().insertContent(text).run();
              });

            return true;
          },
        },
      }),
    ];
  },
});
