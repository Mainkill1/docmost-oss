jest.mock('../page/services/page.service', () => ({
  PageService: class PageService {},
}));
jest.mock('@sindresorhus/slugify', () => ({
  __esModule: true,
  default: (value: string) => value,
}));

import { PlaneService } from './plane.service';

const buildService = (
  workspaceRepo: object,
  signupService: object,
  searchService: object = {},
  fileServices: {
    attachmentRepo?: object;
    attachmentService?: object;
    auditService?: object;
  } = {},
) =>
  new PlaneService(
    {} as never,
    workspaceRepo as never,
    {} as never,
    signupService as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    (fileServices.attachmentRepo ?? {}) as never,
    (fileServices.attachmentService ?? {}) as never,
    searchService as never,
    (fileServices.auditService ?? {}) as never,
  );

const payload = {
  workspace: { slug: 'plane-workspace' },
  project: { name: 'Plane project' },
  user: {
    id: 'plane-user-1',
    email: 'owner@example.com',
    name: 'Plane Owner',
  },
};

describe('PlaneService workspace provisioning', () => {
  it('reuses an existing workspace', async () => {
    const workspace = { id: 'workspace-1' };
    const workspaceRepo = { findFirst: jest.fn() };
    const signupService = { initialSetup: jest.fn() };
    const service = buildService(workspaceRepo, signupService);

    await expect(
      (service as any).ensurePlaneWorkspace(payload, workspace),
    ).resolves.toBe(workspace);
    expect(workspaceRepo.findFirst).not.toHaveBeenCalled();
    expect(signupService.initialSetup).not.toHaveBeenCalled();
  });

  it('provisions the first workspace from a signed Plane identity', async () => {
    const workspace = { id: 'workspace-1' };
    const workspaceRepo = { findFirst: jest.fn().mockResolvedValue(null) };
    const signupService = {
      initialSetup: jest.fn().mockResolvedValue({ workspace }),
    };
    const service = buildService(workspaceRepo, signupService);

    await expect(
      (service as any).ensurePlaneWorkspace(payload, undefined),
    ).resolves.toBe(workspace);
    expect(signupService.initialSetup).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Plane Owner',
        email: 'owner@example.com',
        workspaceName: 'plane-workspace',
        password: expect.any(String),
      }),
    );
  });

  it('reuses a workspace created by a concurrent first launch', async () => {
    const workspace = { id: 'workspace-1' };
    const workspaceRepo = {
      findFirst: jest
        .fn()
        .mockResolvedValueOnce(null)
        .mockResolvedValueOnce(workspace),
    };
    const signupService = {
      initialSetup: jest.fn().mockRejectedValue(new Error('setup raced')),
    };
    const service = buildService(workspaceRepo, signupService);

    await expect(
      (service as any).ensurePlaneWorkspace(payload, undefined),
    ).resolves.toBe(workspace);
  });
});

describe('PlaneService Plane launch paths', () => {
  const service = buildService({}, {});

  it('keeps desktop launches embedded', () => {
    expect(
      (service as any).buildEmbedPath(
        'plane-project',
        { slugId: 'page-1', title: 'Project brief' },
        'default',
        'embed',
      ),
    ).toBe('/s/plane-project/p/Project brief-page-1?embed=plane');
  });

  it('creates a full-page mobile launch with a safe Plane return path', () => {
    expect(
      (service as any).buildEmbedPath(
        'plane-project',
        { slugId: 'page-1', title: 'Project brief' },
        'files',
        'full',
        '/acme/projects/project-1/pages?docmost_returned=1',
      ),
    ).toBe(
      '/s/plane-project/p/Project brief-page-1/files?source=plane&return=%2Facme%2Fprojects%2Fproject-1%2Fpages%3Fdocmost_returned%3D1',
    );
  });

  it('drops unsafe external return paths', () => {
    expect(
      (service as any).buildEmbedPath(
        'plane-project',
        null,
        'default',
        'full',
        '//evil.example/escape',
      ),
    ).toBe('/s/plane-project?source=plane');
  });
});

describe('PlaneService page identity metadata', () => {
  const service = buildService({}, {});

  it('derives a stable collection key from the Plane workspace and project', () => {
    expect((service as any).planeCollectionKey('acme', 'project-1')).toBe(
      'plane:acme:project-1',
    );
  });

  it('rejects a page chain whose collection or parent identity is inconsistent', async () => {
    await expect(
      (service as any).ensurePageChain(
        [
          {
            id: 'page-child',
            title: 'Child',
            docmostSlugId: 'pl-page-child',
            collectionKey: 'plane:other:project-1',
            parentId: 'page-parent',
          },
        ],
        'workspace-1',
        'space-1',
        'user-1',
        'plane:acme:project-1',
      ),
    ).rejects.toThrow('Plane page identity metadata is invalid');
  });
});

describe('PlaneService unified search', () => {
  it('searches only the signed Plane project space', async () => {
    const searchService = {
      searchPage: jest.fn().mockResolvedValue({ items: [] }),
    };
    const service = buildService({}, {}, searchService);
    (service as any).environmentService = { isPlaneEnabled: () => true };
    (service as any).resolveEmbedContext = jest.fn().mockResolvedValue({
      workspace: { id: 'workspace-1' },
      user: { id: 'user-1' },
      space: { id: 'space-1' },
    });

    await expect(
      service.unifiedSearch('signed-token', undefined as never, 'roadmap', 10),
    ).resolves.toEqual({ items: [] });
    expect(searchService.searchPage).toHaveBeenCalledWith(
      { query: 'roadmap', spaceId: 'space-1', limit: 10 },
      { userId: 'user-1', workspaceId: 'workspace-1' },
    );
  });
});

describe('PlaneService page attachments', () => {
  const workspace = { id: 'workspace-1' } as never;
  const context = {
    user: { id: 'user-1' },
    page: { id: 'page-1', spaceId: 'space-1' },
  };

  it('lists and filters files within the signed page context', async () => {
    const attachmentRepo = {
      findByPageId: jest.fn().mockResolvedValue([
        {
          id: 'file-1',
          fileName: 'mobile-shot.png',
          fileExt: 'png',
          mimeType: 'image/png',
          createdAt: new Date('2026-07-10T20:00:00Z'),
        },
        {
          id: 'file-2',
          fileName: 'notes.txt',
          fileExt: 'txt',
          mimeType: 'text/plain',
          createdAt: new Date('2026-07-10T19:00:00Z'),
        },
      ]),
    };
    const service = buildService({}, {}, {}, { attachmentRepo });
    (service as any).resolveEmbedContext = jest.fn().mockResolvedValue(context);

    const result = await service.listPageFiles('signed-token', workspace, {
      q: 'mobile',
      typeGroup: 'image',
    });

    expect(attachmentRepo.findByPageId).toHaveBeenCalledWith(
      'page-1',
      'workspace-1',
      { cursor: undefined, limit: 51 },
    );
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toEqual(
      expect.objectContaining({ id: 'file-1', fileName: 'mobile-shot.png' }),
    );
  });

  it('uploads a file to the signed page and records an audit event', async () => {
    const uploaded = {
      id: 'file-1',
      fileName: 'mobile-shot.png',
      fileExt: 'png',
      mimeType: 'image/png',
    };
    const attachmentService = {
      uploadFile: jest.fn().mockResolvedValue(uploaded),
    };
    const auditService = {
      logWithContext: jest.fn().mockResolvedValue(undefined),
    };
    const service = buildService(
      {},
      {},
      {},
      { attachmentService, auditService },
    );
    (service as any).resolveEmbedContext = jest.fn().mockResolvedValue(context);
    const file = { filename: 'mobile-shot.png' };

    await expect(
      service.uploadPageFile({ token: 'signed-token', workspace, file }),
    ).resolves.toEqual(expect.objectContaining({ id: 'file-1' }));
    expect(attachmentService.uploadFile).toHaveBeenCalledWith({
      filePromise: file,
      pageId: 'page-1',
      spaceId: 'space-1',
      userId: 'user-1',
      workspaceId: 'workspace-1',
    });
    expect(auditService.logWithContext).toHaveBeenCalledWith(
      expect.objectContaining({ resourceId: 'file-1' }),
      expect.objectContaining({
        workspaceId: 'workspace-1',
        actorId: 'user-1',
      }),
    );
  });

  it('authorizes downloads against the signed page before returning storage metadata', async () => {
    const attachment = {
      id: 'file-1',
      pageId: 'page-1',
      workspaceId: 'workspace-1',
      fileName: 'mobile-shot.png',
      filePath: 'workspace-1/mobile-shot.png',
    };
    const attachmentRepo = {
      findById: jest.fn().mockResolvedValue(attachment),
    };
    const service = buildService({}, {}, {}, { attachmentRepo });
    (service as any).resolveEmbedContext = jest.fn().mockResolvedValue(context);

    await expect(
      service.getPageFileForDownload({
        token: 'signed-token',
        workspace,
        attachmentId: 'file-1',
      }),
    ).resolves.toEqual(attachment);
    expect(attachmentRepo.findById).toHaveBeenCalledWith('file-1');
  });
});
