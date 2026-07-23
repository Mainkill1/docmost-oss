import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { API_SCOPES_KEY } from './api-scope.decorator';
import { ApiKeyScopeValue } from '../api-key/api-key.constants';

@Injectable()
export class ApiScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest();
    const apiKey = request.user?.apiKey;
    if (!apiKey) {
      throw new UnauthorizedException('A /api/v1 bearer API key is required');
    }

    const required = this.reflector.getAllAndOverride<ApiKeyScopeValue[]>(
      API_SCOPES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required?.length) {
      return true;
    }

    const scopes = new Set(apiKey.scopes || []);
    if (required.some((scope) => !scopes.has(scope))) {
      throw new ForbiddenException('API key scope is not sufficient');
    }

    return true;
  }
}
