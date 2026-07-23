import { IPlaneReference } from "@/features/plane/types/plane.types";

export type LinkEditorPanelProps = {
  initialUrl?: string;
  onSetLink: (url: string, internal?: boolean) => void;
  onSetPlaneReference?: (reference: IPlaneReference) => void;
  onUnsetLink?: () => void;
};
