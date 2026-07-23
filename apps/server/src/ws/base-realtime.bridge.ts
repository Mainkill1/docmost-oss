import { Injectable } from '@nestjs/common';
import { Server, Socket } from 'socket.io';

/**
 * Bases (the Notion-style database feature) are deferred to a future release and
 * the proprietary base module is not bundled in this build. This bridge is a
 * no-op stub that preserves the public API consumed by WsGateway so the server
 * compiles and runs without the base realtime service. Base websocket events are
 * simply never recognised or handled.
 */
@Injectable()
export class BaseRealtimeBridge {
  setServer(_server: Server): void {}

  isBaseEvent(_data: any): boolean {
    return false;
  }

  async handleInbound(_client: Socket, _data: any): Promise<void> {}

  async handleDisconnect(_client: Socket): Promise<void> {}
}
