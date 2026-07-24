import { Box } from "@mantine/core";
import { Helmet } from "react-helmet-async";
import { useParams } from "react-router-dom";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { useSpaceAbility } from "@/features/space/permissions/use-space-ability.ts";
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from "@/features/space/permissions/permissions.type.ts";
import { getAppName } from "@/lib/config.ts";
import { FileManager } from "@/features/file-manager";

export default function SpaceFiles() {
  const { spaceSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug);
  const spaceAbility = useSpaceAbility(space?.membership?.permissions);
  const readOnly = spaceAbility.cannot(
    SpaceCaslAction.Manage,
    SpaceCaslSubject.Page,
  );

  return (
    <>
      <Helmet>
        <title>
          {`Files${space?.name ? ` - ${space.name}` : ""} - ${getAppName()}`}
        </title>
      </Helmet>
      {/* Fill the main content area (header 45px + md padding ≈ 77px). */}
      <Box style={{ height: "calc(100dvh - 77px)", minHeight: 0 }}>
        {space && (
          <FileManager
            scope={{ spaceId: space.id }}
            rootName={space.name}
            readOnly={readOnly}
          />
        )}
      </Box>
    </>
  );
}
