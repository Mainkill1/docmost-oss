export type PlaneReferenceType =
  | "workspace"
  | "project"
  | "issue"
  | "cycle"
  | "module"
  | "page"
  | "view";

export interface IPlaneReference {
  url: string;
  type: PlaneReferenceType;
  title: string;
  workspaceSlug?: string;
  projectId?: string;
  issueId?: string;
  issueKey?: string;
  entityId?: string;
  state?: string;
  updatedAt?: string;
}
