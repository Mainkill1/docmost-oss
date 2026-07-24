import { Space } from '@docmost/db/types/entity.types';

export class SearchUserRefDto {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export class SearchResponseDto {
  id: string;
  title: string;
  icon: string;
  parentPageId: string;
  isBase: boolean;
  creatorId: string;
  lastUpdatedById: string | null;
  rank: number;
  highlight: string;
  createdAt: Date;
  updatedAt: Date;
  space: Partial<Space>;
  creator: SearchUserRefDto | null;
  lastUpdatedBy: SearchUserRefDto | null;
}
