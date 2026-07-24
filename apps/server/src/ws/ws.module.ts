import { Global, Module } from '@nestjs/common';
import { WsGateway } from './ws.gateway';
import { WsService } from './ws.service';
import { WsTreeService } from './ws-tree.service';
import { TokenModule } from '../core/auth/token.module';
import { BaseRealtimeService } from './base-realtime.service';

@Global()
@Module({
  imports: [TokenModule],
  providers: [WsGateway, WsService, WsTreeService, BaseRealtimeService],
  exports: [WsGateway, WsService, WsTreeService, BaseRealtimeService],
})
export class WsModule {}
