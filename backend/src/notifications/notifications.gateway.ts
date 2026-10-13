import { RecipientVisibilityService } from './services/recipient-visibility.service';
// src/notifications/notifications.gateway.ts
import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
} from '@nestjs/websockets';
import { Server, Socket, DefaultEventsMap } from 'socket.io';
import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AccessTokenClaims,
  ITokenVerifier,
  TOKEN_VERIFIER_TOKEN,
} from '../auth';
import { AppConfig } from '../config/app.config';
import { RealtimeTransportPort } from './ports/realtime-transport.port';

interface NotificationSocketData {
  user?: AccessTokenClaims;
  accessToken?: string;
}
type NotificationSocket = Socket<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  NotificationSocketData
>;
type NotificationServer = Server<
  DefaultEventsMap,
  DefaultEventsMap,
  DefaultEventsMap,
  NotificationSocketData
>;

/**
 * Notifications WebSocket Gateway
 *
 * SECURITY (Phase 1): JWT-based authentication
 * - Token verification before room join
 * - userId extracted from verified JWT (not client input)
 * - Immediate disconnect on auth failure
 *
 * Enterprise Features:
 * - CORS origins configured via RedisIoAdapter (centralized)
 * - Redis adapter support for horizontal scaling
 * - User-based room management for targeted notifications
 */
@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: true, // Fallback - actual CORS configured in RedisIoAdapter
    credentials: true,
  },
})
export class NotificationsGateway
  extends RealtimeTransportPort
  implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit
{
  private readonly logger = new Logger(NotificationsGateway.name);

  @WebSocketServer() server: NotificationServer;

  constructor(
    private readonly configService: ConfigService,
    private readonly visibility: RecipientVisibilityService,
    @Inject(TOKEN_VERIFIER_TOKEN) private readonly verifier: ITokenVerifier,
  ) {
    super();
  }

  /**
   * Log gateway initialization with configured origins
   */
  afterInit(server: NotificationServer) {
    server.use((socket, next) => {
      const token: unknown = socket.handshake.auth?.token;
      const header = socket.handshake.headers.authorization;
      if (token === undefined && header === undefined) return next();
      const credential = token ?? header?.replace(/^Bearer\s+/i, '');
      if (typeof credential !== 'string')
        return next(new Error('Authentication required'));
      void this.verifier
        .verifyAccess(credential)
        .then((user) => {
          socket.data.user = user;
          socket.data.accessToken = credential;
          next();
        })
        .catch(() => next(new Error('Authentication required')));
    });
    const appConfig = this.configService.get<AppConfig>('app');
    const frontendUrl = appConfig?.frontendUrl || 'http://localhost:3001';
    const additionalOrigins = appConfig?.cors?.additionalOrigins || [];
    const origins = [frontendUrl, ...additionalOrigins];

    this.logger.log(
      `Notifications gateway initialized. CORS origins: ${origins.join(', ')}`,
    );
  }

  /**
   * Handle new socket connections
   *
   * SECURITY: Authentication is required via 'authenticate' event
   * Socket must send JWT token, NOT userId
   */
  async handleConnection(socket: NotificationSocket) {
    // Preserve the existing event-based client contract; no private room before auth.
    socket.on('authenticate', (payload: { token?: unknown }) => {
      void this.authenticate(socket, payload?.token);
    });
    socket.use((_packet, next) => {
      if (_packet[0] === 'authenticate') return next();
      void this.validateSocket(socket)
        .then(() => next())
        .catch(() => {
          socket.disconnect(true);
          next(new Error('Authentication required'));
        });
    });
    const token: unknown = socket.handshake.auth?.token;
    const header = socket.handshake.headers.authorization;
    if (token !== undefined || header !== undefined) {
      await this.authenticate(
        socket,
        token ?? header?.replace(/^Bearer\s+/i, ''),
      );
    }
  }

  private async authenticate(
    socket: NotificationSocket,
    token: unknown,
  ): Promise<void> {
    try {
      if (typeof token !== 'string') throw new Error('Invalid credential');
      const user = await this.verifier.verifyAccess(token);
      if (
        socket.data.user &&
        (socket.data.user.userId !== user.userId ||
          socket.data.user.sessionId !== user.sessionId)
      )
        throw new Error('Identity changed');
      if (!socket.connected) return;
      socket.data.user = user;
      socket.data.accessToken = token;
      await socket.join(`user:${user.userId}`);
      socket.emit('authenticated', {
        userId: user.userId,
        socketId: socket.id,
      });
    } catch {
      this.logger.warn('Notification authentication rejected');
      socket.emit('unauthorized', {
        message: 'Authentication failed',
        reason: 'invalid',
      });
      socket.disconnect(true);
    }
  }

  private async validateSocket(socket: {
    data: NotificationSocketData;
  }): Promise<void> {
    const token = socket.data.accessToken;
    if (typeof token !== 'string') throw new Error('Authentication required');
    const user = await this.verifier.verifyAccess(token);
    const prior = socket.data.user;
    if (prior?.userId !== user.userId || prior?.sessionId !== user.sessionId)
      throw new Error('Identity changed');
  }

  private async emitAuthorized(
    room: string | undefined,
    event: string,
    payload: unknown,
    recipientId: string,
    protectedPayload = true,
  ): Promise<void> {
    try {
      const sockets = await (
        room ? this.server.in(room) : this.server
      ).fetchSockets();
      for (const socket of sockets) {
        try {
          await this.validateSocket(socket);
          if (socket.data.user?.userId !== recipientId) continue;
          if (
            protectedPayload &&
            !(await this.canRelease(recipientId, payload))
          )
            continue;
          socket.emit(event, payload);
        } catch {
          socket.disconnect(true);
        }
      }
    } catch {
      this.logger.warn('Notification delivery unavailable');
    }
  }

  private async canRelease(userId: string, payload: unknown): Promise<boolean> {
    if (!payload || typeof payload !== 'object') return false;
    return this.visibility.canReceive(
      userId,
      (payload as Record<string, unknown>).context,
    );
  }

  handleDisconnect(socket: NotificationSocket) {
    // Socket.io automatically handles room cleanup on disconnect
    // Redis adapter syncs this across all instances
    this.logger.debug(`Socket disconnected: ${socket.id}`);
  }

  /** Send a notification to a user (fire-and-forget, legacy) */
  async sendToUser(userId: string, payload: unknown): Promise<void> {
    // Emit to the room - Redis adapter broadcasts to all instances
    await this.emitAuthorized(
      `user:${userId}`,
      'notification',
      payload,
      userId,
    );
  }

  /**
   * SECURITY (Phase 5): Send notification with delivery confirmation
   *
   * At-Least-Once semantics:
   * - 2000ms timeout for mobile latency tolerance
   * - Client must ACK to confirm receipt
   * - Calls onDeliveryResult callback with status
   */
  async sendToUserWithAck(
    userId: string,
    notificationId: string,
    payload: unknown,
    onDeliveryResult: (
      notifId: string,
      delivered: boolean,
      reason?: 'denied',
    ) => Promise<void>,
  ): Promise<void> {
    if (!(await this.canRelease(userId, payload))) {
      await onDeliveryResult(notificationId, false, 'denied');
      return;
    }
    const ACK_TIMEOUT_MS = 2000;

    try {
      // Get all sockets in user's room
      const sockets = await this.server.in(`user:${userId}`).fetchSockets();

      if (sockets.length === 0) {
        // No connected sockets - mark as failed
        this.logger.warn(
          `WebSocket delivery failed for user ${userId}. No connected sockets. Queueing fallback...`,
        );
        await onDeliveryResult(notificationId, false);
        return;
      }

      // Emit with ACK to all sockets in the room
      let delivered = false;

      for (const socket of sockets) {
        try {
          await this.validateSocket(socket);
          if (
            socket.data.user?.userId !== userId ||
            !(await this.canRelease(userId, payload))
          )
            continue;
          // Use timeout-based emit with callback
          await new Promise<void>((resolve, reject) => {
            const timeout = setTimeout(() => {
              reject(new Error('ACK timeout'));
            }, ACK_TIMEOUT_MS);

            socket.emit('notification', payload, (ack: boolean) => {
              clearTimeout(timeout);
              if (ack) {
                delivered = true;
                resolve();
              } else {
                reject(new Error('Client NAK'));
              }
            });
          });

          // If any socket ACKs, consider it delivered
          if (delivered) break;
        } catch {
          // Continue to next socket
          this.logger.debug(`Socket ${socket.id} failed to ACK`);
        }
      }

      if (delivered) {
        this.logger.debug(
          `Notification ${notificationId} delivered to user ${userId}`,
        );
        await onDeliveryResult(notificationId, true);
      } else {
        this.logger.warn(
          `WebSocket delivery failed for user ${userId}. Queueing fallback...`,
        );
        await onDeliveryResult(notificationId, false);
      }
    } catch {
      this.logger.error('Notification delivery unavailable');
      await onDeliveryResult(notificationId, false);
    }
  }

  /** Send deletion event to a user */
  sendDeletionToUser(userId: string, notificationIds: string[]) {
    void this.emitAuthorized(
      `user:${userId}`,
      'notification_deleted',
      {
        notificationIds,
      },
      userId,
      false,
    );
  }

  /** Send update event to a user */
  async sendUpdateToUser(userId: string, payload: unknown): Promise<void> {
    await this.emitAuthorized(
      `user:${userId}`,
      'notification_updated',
      payload,
      userId,
    );
  }

  /** Broadcast to all connected users (e.g., maintenance notice) */
  broadcastToAll(_event: string, _payload: unknown) {
    this.logger.warn(
      'Notification broadcast unavailable: audience policy is not approved',
    );
  }

  /** Get count of connected sockets in a user's room */
  async getUserConnectionCount(userId: string): Promise<number> {
    const sockets = await this.server.in(`user:${userId}`).fetchSockets();
    return sockets.length;
  }
}
