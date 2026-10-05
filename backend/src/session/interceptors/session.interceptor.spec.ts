import { Reflector } from '@nestjs/core';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host';
import { of } from 'rxjs';
import { Test } from '@nestjs/testing';
import { SessionInterceptor } from './session.interceptor';
import {
  SESSION_QUERY_TOKEN,
  SESSION_COMMAND_TOKEN,
  SESSION_LIFECYCLE_TOKEN,
} from '../constants/session.tokens';
import { Session, SessionStatus } from '../entities/session.entity';
import { User } from '../../users/entities/user.entity';

describe('Optional enterprise session interceptor ownership', () => {
  it.each([
    'valid',
    'foreign',
    'expired',
    'locked',
    'inactive',
    'organization',
    'version',
  ])(
    'checks %s against authenticated subject before activity',
    async (state) => {
      const session = Object.assign(new Session(), {
        sessionId: 'session',
        userId: state === 'foreign' ? 'other' : 'owner',
        status:
          state === 'inactive'
            ? SessionStatus.TERMINATED
            : SessionStatus.ACTIVE,
        isLocked: state === 'locked',
        expiresAt: new Date(state === 'expired' ? 0 : Date.now() + 60000),
        user: Object.assign(new User(), {
          organizationId: state === 'organization' ? 'other-org' : 'org',
          passwordVersion: state === 'version' ? 4 : 3,
        }),
      });
      const activity = jest.fn(() => Promise.resolve());
      const module = await Test.createTestingModule({
        providers: [
          SessionInterceptor,
          Reflector,
          {
            provide: SESSION_QUERY_TOKEN,
            useValue: { getSession: () => Promise.resolve(session) },
          },
          {
            provide: SESSION_COMMAND_TOKEN,
            useValue: { updateSessionActivity: activity },
          },
          {
            provide: SESSION_LIFECYCLE_TOKEN,
            useValue: { terminateSession: () => Promise.resolve() },
          },
        ],
      }).compile();
      const context = new ExecutionContextHost(
        [
          {
            user: {
              userId: 'owner',
              organizationId: 'org',
              passwordVersion: 3,
            },
            headers: { 'x-session-id': 'session' },
          },
        ],
        SessionInterceptor,
        SessionInterceptor,
      );
      const next = { handle: jest.fn(() => of('accepted')) };
      const call = module.get(SessionInterceptor).intercept(context, next);
      if (state === 'valid') {
        await expect(call).resolves.toBeDefined();
        expect(activity).toHaveBeenCalled();
      } else {
        await expect(call).rejects.toThrow();
        expect(activity).not.toHaveBeenCalled();
        expect(next.handle).not.toHaveBeenCalled();
      }
    },
  );
});
