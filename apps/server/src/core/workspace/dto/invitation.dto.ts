import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { InviteUserRole } from '../../../common/helpers/types/permission';
import { NoUrls } from '../../../common/validators/no-urls.validator';

export class InviteUserDto {
  @IsArray()
  @ArrayMaxSize(50, {
    message: 'you cannot invite more than 50 users at a time',
  })
  @ArrayMinSize(1)
  @IsEmail({}, { each: true })
  emails: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25, {
    message: 'you cannot add invited users to more than 25 groups at a time',
  })
  @ArrayMinSize(0)
  @IsUUID('all', { each: true })
  groupIds: string[];

  @IsEnum(InviteUserRole)
  role: string;
}

// Join link: an email-less invitation. No emails[] and no email is sent; the
// accepting user supplies their own email at signup.
export class CreateJoinLinkDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(25, {
    message: 'you cannot add invited users to more than 25 groups at a time',
  })
  @ArrayMinSize(0)
  @IsUUID('all', { each: true })
  groupIds: string[];

  @IsEnum(InviteUserRole)
  role: string;
}

export class InvitationIdDto {
  @IsUUID()
  invitationId: string;
}

export class AcceptInviteDto extends InvitationIdDto {
  @MinLength(2)
  @MaxLength(60)
  @IsString()
  @NoUrls()
  name: string;

  @MinLength(8)
  @IsString()
  password: string;

  @IsNotEmpty()
  @IsString()
  token: string;

  // Only used for join-link (email-less) invitations, where the joiner
  // supplies their own email. Ignored when the invitation already has an email.
  @IsOptional()
  @IsEmail()
  email?: string;
}

export class RevokeInviteDto extends InvitationIdDto {}
