import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  AcceptInviteDto,
  CreateJoinLinkDto,
  InviteUserDto,
} from '../dto/invitation.dto';
import { UserRepo } from '@docmost/db/repos/user/user.repo';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@docmost/db/types/kysely.types';
import { sql } from 'kysely';
import { executeTx } from '@docmost/db/utils';
import {
  Group,
  User,
  Workspace,
  WorkspaceInvitation,
} from '@docmost/db/types/entity.types';
import { MailService } from '../../../integrations/mail/mail.service';
import InvitationEmail from '@docmost/transactional/emails/invitation-email';
import { GroupUserRepo } from '@docmost/db/repos/group/group-user.repo';
import InvitationAcceptedEmail from '@docmost/transactional/emails/invitation-accepted-email';
import { TokenService } from '../../auth/services/token.service';
import { SessionService } from '../../session/session.service';
import { nanoIdGen } from '../../../common/helpers';
import { PaginationOptions } from '@docmost/db/pagination/pagination-options';
import { executeWithCursorPagination } from '@docmost/db/pagination/cursor-pagination';
import { DomainService } from 'src/integrations/environment/domain.service';
import { InjectQueue } from '@nestjs/bullmq';
import { QueueJob, QueueName } from '../../../integrations/queue/constants';
import { Queue } from 'bullmq';
import { EnvironmentService } from '../../../integrations/environment/environment.service';
import {
  validateAllowedEmail,
  validateSsoEnforcement,
} from '../../auth/auth.util';
import { AuditEvent, AuditResource } from '../../../common/events/audit-events';
import {
  AUDIT_SERVICE,
  IAuditService,
} from '../../../integrations/audit/audit.service';
import {
  getWorkspaceDefaultPageEditMode,
  isAdminActingOnOwner,
} from '../workspace.util';

// Validity window for an invitation link, in days. Because this build ships
// without SMTP, admins rely on the copyable invite link, so the link must stay
// usable long enough to hand off out-of-band while still expiring.
export const INVITATION_EXPIRY_DAYS = 7;

@Injectable()
export class WorkspaceInvitationService {
  private readonly logger = new Logger(WorkspaceInvitationService.name);
  constructor(
    private userRepo: UserRepo,
    private groupUserRepo: GroupUserRepo,
    private mailService: MailService,
    private domainService: DomainService,
    private tokenService: TokenService,
    private sessionService: SessionService,
    @InjectKysely() private readonly db: KyselyDB,
    @InjectQueue(QueueName.BILLING_QUEUE) private billingQueue: Queue,
    private readonly environmentService: EnvironmentService,
    @Inject(AUDIT_SERVICE) private readonly auditService: IAuditService,
  ) {}

  async getInvitations(workspaceId: string, pagination: PaginationOptions) {
    let query = this.db
      .selectFrom('workspaceInvitations')
      .select(['id', 'email', 'role', 'workspaceId', 'createdAt', 'expiresAt'])
      .where('workspaceId', '=', workspaceId);

    if (pagination.query) {
      query = query.where((eb) =>
        eb(
          sql`email`,
          'ilike',
          sql`f_unaccent(${'%' + pagination.query + '%'})`,
        ),
      );
    }

    return executeWithCursorPagination(query, {
      perPage: pagination.limit,
      cursor: pagination.cursor,
      beforeCursor: pagination.beforeCursor,
      fields: [{ expression: 'id', direction: 'asc' }],
      parseCursor: (cursor) => ({ id: cursor.id }),
    });
  }

  async getInvitationById(invitationId: string, workspace: Workspace) {
    const invitation = await this.db
      .selectFrom('workspaceInvitations')
      .select(['id', 'email', 'createdAt'])
      .where('id', '=', invitationId)
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    return { ...invitation, enforceSso: workspace.enforceSso };
  }

  async createInvitation(
    inviteUserDto: InviteUserDto,
    workspace: Workspace,
    authUser: User,
  ): Promise<void> {
    const { emails, role, groupIds } = inviteUserDto;

    if (isAdminActingOnOwner(authUser.role, role)) {
      throw new ForbiddenException();
    }

    let invites: WorkspaceInvitation[] = [];

    try {
      await executeTx(this.db, async (trx) => {
        // we do not want to invite existing members
        const findExistingUsers = await this.db
          .selectFrom('users')
          .select(['email'])
          .where('users.email', 'in', emails)
          .where('users.workspaceId', '=', workspace.id)
          .execute();

        let existingUserEmails = [];
        if (findExistingUsers) {
          existingUserEmails = findExistingUsers.map((user) => user.email);
        }

        // filter out existing users
        const inviteEmails = emails.filter(
          (email) => !existingUserEmails.includes(email),
        );

        let validGroups = [];
        if (groupIds && groupIds.length > 0) {
          validGroups = await trx
            .selectFrom('groups')
            .select(['id', 'name'])
            .where('groups.id', 'in', groupIds)
            .where('groups.workspaceId', '=', workspace.id)
            .execute();
        }

        const expiresAt = new Date(
          Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
        );

        const invitesToInsert = inviteEmails.map((email) => ({
          email: email,
          role: role,
          token: nanoIdGen(16),
          workspaceId: workspace.id,
          invitedById: authUser.id,
          groupIds: validGroups?.map((group: Partial<Group>) => group.id),
          expiresAt,
        }));

        if (invitesToInsert.length < 1) {
          return;
        }

        invites = await trx
          .insertInto('workspaceInvitations')
          .values(invitesToInsert)
          .onConflict((oc) => oc.columns(['email', 'workspaceId']).doNothing())
          .returningAll()
          .execute();
      });
    } catch (err) {
      this.logger.error(`createInvitation - ${err}`);
      throw new BadRequestException(
        'An error occurred while processing the invitations.',
      );
    }

    // do not send code to do nothing users
    if (invites) {
      invites.forEach((invitation: WorkspaceInvitation) => {
        this.sendInvitationMail(
          invitation.id,
          invitation.email,
          invitation.token,
          authUser.name,
          workspace.hostname,
        );
      });

      // Audit log for each invitation created
      for (const invitation of invites) {
        this.auditService.log({
          event: AuditEvent.WORKSPACE_INVITE_CREATED,
          resourceType: AuditResource.WORKSPACE_INVITATION,
          resourceId: invitation.id,
          changes: {
            after: {
              email: invitation.email,
              role: invitation.role,
            },
          },
          metadata: {
            groupIds: invitation.groupIds,
          },
        });
      }
    }
  }

  // Creates an email-less "join link" invitation. Unlike createInvitation this
  // captures no email and sends no mail: it inserts a single invitation row with
  // email = null, and the accepting user supplies their own email at signup.
  // Single-use (the row is deleted on accept) and expiry are shared with the
  // email-based flow.
  async createJoinLink(
    dto: CreateJoinLinkDto,
    workspace: Workspace,
    authUser: User,
  ): Promise<{
    invitationId: string;
    inviteLink: string;
    expiresAt: Date | null;
    role: string;
  }> {
    const { role, groupIds } = dto;

    if (isAdminActingOnOwner(authUser.role, role)) {
      throw new ForbiddenException();
    }

    let invitation: WorkspaceInvitation;

    try {
      await executeTx(this.db, async (trx) => {
        let validGroups = [];
        if (groupIds && groupIds.length > 0) {
          validGroups = await trx
            .selectFrom('groups')
            .select(['id', 'name'])
            .where('groups.id', 'in', groupIds)
            .where('groups.workspaceId', '=', workspace.id)
            .execute();
        }

        const expiresAt = new Date(
          Date.now() + INVITATION_EXPIRY_DAYS * 24 * 60 * 60 * 1000,
        );

        // email is null: Postgres treats NULLs as distinct in the
        // unique(email, workspace_id) constraint, so many join links may coexist.
        invitation = await trx
          .insertInto('workspaceInvitations')
          .values({
            email: null,
            role,
            token: nanoIdGen(16),
            workspaceId: workspace.id,
            invitedById: authUser.id,
            groupIds: validGroups?.map((group: Partial<Group>) => group.id),
            expiresAt,
          })
          .returningAll()
          .executeTakeFirstOrThrow();
      });
    } catch (err) {
      this.logger.error(`createJoinLink - ${err}`);
      throw new BadRequestException(
        'An error occurred while creating the join link.',
      );
    }

    this.auditService.log({
      event: AuditEvent.WORKSPACE_INVITE_CREATED,
      resourceType: AuditResource.WORKSPACE_INVITATION,
      resourceId: invitation.id,
      changes: {
        after: {
          email: null,
          role: invitation.role,
        },
      },
      metadata: {
        groupIds: invitation.groupIds,
        joinLink: true,
      },
    });

    const inviteLink = await this.buildInviteLink({
      invitationId: invitation.id,
      inviteToken: invitation.token,
      hostname: workspace.hostname,
    });

    return {
      invitationId: invitation.id,
      inviteLink,
      expiresAt: invitation.expiresAt,
      role: invitation.role,
    };
  }

  async acceptInvitation(
    dto: AcceptInviteDto,
    workspace: Workspace,
  ): Promise<{
    authToken?: string;
    requiresLogin?: boolean;
    message?: string;
  }> {
    const invitation = await this.db
      .selectFrom('workspaceInvitations')
      .selectAll()
      .where('id', '=', dto.invitationId)
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();

    if (!invitation) {
      throw new BadRequestException('Invitation not found');
    }

    if (dto.token !== invitation.token) {
      throw new BadRequestException('Invalid invitation token');
    }

    if (invitation.expiresAt && new Date(invitation.expiresAt) < new Date()) {
      throw new BadRequestException('This invite link has expired');
    }

    validateSsoEnforcement(workspace);

    // Email-based invites carry the email; join links (email = null) take the
    // email the accepting user supplies at signup.
    const email = invitation.email ?? dto.email?.trim();
    if (!email) {
      throw new BadRequestException(
        'An email address is required to accept this invitation.',
      );
    }
    validateAllowedEmail(email, workspace);

    // For join links, guard against an email that already belongs to a member
    // so the failure surfaces a clear message instead of a raw constraint error.
    if (!invitation.email) {
      const existingUser = await this.db
        .selectFrom('users')
        .select(['id'])
        .where('email', '=', email)
        .where('workspaceId', '=', workspace.id)
        .executeTakeFirst();

      if (existingUser) {
        throw new BadRequestException(
          'A user with this email already exists in the workspace.',
        );
      }
    }

    let newUser: User;

    try {
      await executeTx(this.db, async (trx) => {
        newUser = await this.userRepo.insertUser(
          {
            name: dto.name,
            email: email,
            emailVerifiedAt: new Date(),
            password: dto.password,
            role: invitation.role,
            invitedById: invitation.invitedById,
            workspaceId: workspace.id,
          },
          trx,
          { pageEditMode: getWorkspaceDefaultPageEditMode(workspace) },
        );

        // add user to default group
        await this.groupUserRepo.addUserToDefaultGroup(
          newUser.id,
          workspace.id,
          trx,
        );

        if (invitation.groupIds && invitation.groupIds.length > 0) {
          // Ensure the groups are valid
          const validGroups = await trx
            .selectFrom('groups')
            .select(['id', 'name'])
            .where('groups.id', 'in', invitation.groupIds)
            .where('groups.workspaceId', '=', workspace.id)
            .execute();

          if (validGroups && validGroups.length > 0) {
            const groupUsersToInsert = validGroups.map((group) => ({
              userId: newUser.id,
              groupId: group.id,
            }));

            // add user to groups specified during invite
            await trx
              .insertInto('groupUsers')
              .values(groupUsersToInsert)
              .onConflict((oc) => oc.columns(['userId', 'groupId']).doNothing())
              .execute();
          }
        }

        // delete invitation record
        await trx
          .deleteFrom('workspaceInvitations')
          .where('id', '=', invitation.id)
          .execute();
      });
    } catch (err: any) {
      this.logger.error(`acceptInvitation - ${err}`);
      if (err.message.includes('unique constraint')) {
        throw new BadRequestException('Invitation already accepted');
      }
      throw new BadRequestException(
        'Failed to accept invitation. An error occurred.',
      );
    }

    if (!newUser) {
      return;
    }

    // notify the inviter
    const invitedByUser = await this.userRepo.findById(
      invitation.invitedById,
      workspace.id,
    );

    if (invitedByUser) {
      const emailTemplate = InvitationAcceptedEmail({
        invitedUserName: newUser.name,
        invitedUserEmail: newUser.email,
      });

      await this.mailService.sendToQueue({
        to: invitedByUser.email,
        subject: `${newUser.name} has accepted your Docmost invite`,
        template: emailTemplate,
      });
    }

    this.auditService.log({
      event: AuditEvent.USER_CREATED,
      resourceType: AuditResource.USER,
      resourceId: newUser.id,
      changes: {
        after: {
          name: newUser.name,
          email: newUser.email,
          role: invitation.role,
        },
      },
      metadata: {
        source: 'invitation',
        invitationId: invitation.id,
      },
    });

    if (this.environmentService.isCloud()) {
      await this.billingQueue.add(QueueJob.STRIPE_SEATS_SYNC, {
        workspaceId: workspace.id,
      });
    }

    if (workspace.enforceMfa) {
      return {
        requiresLogin: true,
      };
    }

    const authToken = await this.sessionService.createSessionAndToken(newUser);
    return { authToken };
  }

  async resendInvitation(
    invitationId: string,
    workspace: Workspace,
  ): Promise<void> {
    const invitation = await this.db
      .selectFrom('workspaceInvitations')
      .selectAll()
      .where('id', '=', invitationId)
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();

    if (!invitation) {
      throw new BadRequestException('Invitation not found');
    }

    const invitedByUser = await this.userRepo.findById(
      invitation.invitedById,
      workspace.id,
    );

    await this.sendInvitationMail(
      invitation.id,
      invitation.email,
      invitation.token,
      invitedByUser.name,
      workspace.hostname,
    );

    this.auditService.log({
      event: AuditEvent.WORKSPACE_INVITE_RESENT,
      resourceType: AuditResource.WORKSPACE_INVITATION,
      resourceId: invitation.id,
      metadata: {
        email: invitation.email,
        role: invitation.role,
      },
    });
  }

  async revokeInvitation(
    invitationId: string,
    workspaceId: string,
  ): Promise<void> {
    const invitation = await this.db
      .selectFrom('workspaceInvitations')
      .select(['id', 'email', 'role'])
      .where('id', '=', invitationId)
      .where('workspaceId', '=', workspaceId)
      .executeTakeFirst();

    await this.db
      .deleteFrom('workspaceInvitations')
      .where('id', '=', invitationId)
      .where('workspaceId', '=', workspaceId)
      .execute();

    if (invitation) {
      this.auditService.log({
        event: AuditEvent.WORKSPACE_INVITE_REVOKED,
        resourceType: AuditResource.WORKSPACE_INVITATION,
        resourceId: invitation.id,
        changes: {
          before: {
            email: invitation.email,
            role: invitation.role,
          },
        },
      });
    }
  }

  async getInvitationLinkById(
    invitationId: string,
    workspace: Workspace,
  ): Promise<{ inviteLink: string; expiresAt: Date | null }> {
    const invitation = await this.db
      .selectFrom('workspaceInvitations')
      .select(['token', 'expiresAt'])
      .where('id', '=', invitationId)
      .where('workspaceId', '=', workspace.id)
      .executeTakeFirst();

    if (!invitation) {
      throw new NotFoundException('Invitation not found');
    }

    const inviteLink = await this.buildInviteLink({
      invitationId,
      inviteToken: invitation.token,
      hostname: workspace.hostname,
    });

    return { inviteLink, expiresAt: invitation.expiresAt };
  }

  async buildInviteLink(opts: {
    invitationId: string;
    inviteToken: string;
    hostname?: string;
  }): Promise<string> {
    const { invitationId, inviteToken, hostname } = opts;
    return `${this.domainService.getUrl(hostname)}/invites/${invitationId}?token=${inviteToken}`;
  }

  async sendInvitationMail(
    invitationId: string,
    inviteeEmail: string,
    inviteToken: string,
    invitedByName: string,
    hostname?: string,
  ): Promise<void> {
    const inviteLink = await this.buildInviteLink({
      invitationId,
      inviteToken,
      hostname,
    });

    const emailTemplate = InvitationEmail({
      inviteLink,
    });

    await this.mailService.sendToQueue({
      to: inviteeEmail,
      subject: `${invitedByName} invited you to Docmost`,
      template: emailTemplate,
    });
  }
}
