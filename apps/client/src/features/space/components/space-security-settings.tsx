import React from "react";
import { ISpace } from "@/features/space/types/space.types.ts";
import LocalUnavailable from "@/pages/local-unavailable";

type SpaceSecuritySettingsProps = {
  space: ISpace;
  readOnly?: boolean;
};

export default function SpaceSecuritySettings({
  space,
  readOnly,
}: SpaceSecuritySettingsProps) {
  if (readOnly) return null;

  return <LocalUnavailable feature="Space security" />;
}
