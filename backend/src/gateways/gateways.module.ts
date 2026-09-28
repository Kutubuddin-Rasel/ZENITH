import { Module, Global } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BoardsModule } from '../boards/boards.module';
import { BoardGateway } from './board.gateway';
import { WsSessionStore } from './ws-session.store';
import { WsJwtGuard } from './guards/ws-jwt.guard';
import { WsExceptionFilter } from './filters/ws-exception.filter';

// SOLID Refactor (issues Step 2b): capability-owner side of the issues →
// realtime inversion. The `IssueBroadcastPort` contract is issues-owned;
// binding the adapter in this @Global module lets issues fan board events out
// without injecting `BoardGateway`/`BoardRepository` directly.
import { IssueBroadcastPort } from '../issues';
import { IssueBroadcastAdapter } from './adapters/issue-broadcast.adapter';

import { CacheModule } from '../cache/cache.module';
/**
 * GatewaysModule
 *
 * Global module providing WebSocket infrastructure:
 * - BoardGateway: Real-time board updates (JWT-protected)
 * - BOARD_ACCESS_TOKEN: Boards-owned room authorization (IDOR prevention)
 * - WsSessionStore: Redis-backed room subscription tracking (reconnect recovery)
 * - WsExceptionFilter: Structured error responses for WS clients
 * - WsJwtGuard: Handshake-level JWT validation
 *
 * BoardsModule exports the existing access provider; authorization and its
 * repository dependencies stay owned by Boards.
 */
@Global()
@Module({
  imports: [
    ConfigModule,
    BoardsModule,
    JwtModule.registerAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (cfg: ConfigService) => ({
        secret: cfg.get<string>('JWT_SECRET'),
        signOptions: { expiresIn: '1h' },
      }),
    }),
    CacheModule,
  ],
  providers: [
    BoardGateway,
    WsSessionStore,
    WsJwtGuard,
    WsExceptionFilter,
    { provide: IssueBroadcastPort, useClass: IssueBroadcastAdapter },
  ],
  exports: [BoardGateway, WsSessionStore, IssueBroadcastPort],
})
export class GatewaysModule {}
