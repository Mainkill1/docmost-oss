import { PageVerification } from '@docmost/db/types/entity.types';

type VerificationUser = {
  id: string;
  name: string | null;
  email: string;
  avatarUrl: string | null;
};

export function buildPageVerificationInfo(
  verification: PageVerification | undefined,
  users: VerificationUser[],
  verifierIds: string[],
  currentUserId: string,
  canEdit: boolean,
) {
  const userById = new Map(users.map((user) => [user.id, user]));
  const userRef = (id: string | null) => {
    const user = id ? userById.get(id) : undefined;
    return user
      ? {
          id: user.id,
          name: user.name ?? user.email,
          avatarUrl: user.avatarUrl,
        }
      : null;
  };
  const permissions = {
    canVerify: verifierIds.includes(currentUserId),
    canManage: canEdit,
    canSubmitForApproval: canEdit,
    canMarkObsolete: canEdit,
  };

  if (!verification)
    return { status: 'none' as const, permissions, verifiers: [] };

  return {
    ...verification,
    status: verification.status ?? 'draft',
    verifiedBy: userRef(verification.verifiedById),
    requestedBy: userRef(verification.requestedById),
    rejectedBy: userRef(verification.rejectedById),
    verifiers: verifierIds
      .map((id) => userById.get(id))
      .filter((user): user is VerificationUser => !!user)
      .map((user) => ({
        id: user.id,
        name: user.name ?? user.email,
        email: user.email,
        avatarUrl: user.avatarUrl,
      })),
    permissions,
  };
}
