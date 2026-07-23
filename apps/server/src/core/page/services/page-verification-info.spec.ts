import { buildPageVerificationInfo } from './page-verification-info';

describe('buildPageVerificationInfo', () => {
  it('returns a usable none state with edit permissions', () => {
    expect(
      buildPageVerificationInfo(undefined, [], [], 'user-1', true),
    ).toEqual({
      status: 'none',
      verifiers: [],
      permissions: {
        canVerify: false,
        canManage: true,
        canSubmitForApproval: true,
        canMarkObsolete: true,
      },
    });
  });

  it('maps verifier and audit identities', () => {
    const verification = {
      id: 'verification-1',
      pageId: 'page-1',
      status: 'verified',
      verifiedById: 'user-1',
      requestedById: null,
      rejectedById: null,
    } as any;
    const result = buildPageVerificationInfo(
      verification,
      [
        {
          id: 'user-1',
          name: 'Ada',
          email: 'ada@example.com',
          avatarUrl: null,
        },
      ],
      ['user-1'],
      'user-1',
      false,
    );
    expect(result.status).toBe('verified');
    expect((result as any).verifiedBy).toEqual({
      id: 'user-1',
      name: 'Ada',
      avatarUrl: null,
    });
    expect(result.verifiers).toHaveLength(1);
    expect(result.permissions.canVerify).toBe(true);
  });
});
