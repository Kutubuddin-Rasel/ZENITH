import {
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { UnitAuthority } from '../../../test/harness/unit-authorization';
import { RecipientVisibilityService } from './recipient-visibility.service';

describe('RecipientVisibilityService release authority', () => {
  let authority: UnitAuthority;
  let visibility: RecipientVisibilityService;
  beforeEach(() => {
    authority = new UnitAuthority();
    visibility = new RecipientVisibilityService(authority);
  });
  it('binds all supplied resources to the same project using current C3 authority', async () => {
    expect(
      await visibility.canReceive('reader', {
        projectId: 'p',
        issueId: 'i',
        boardId: 'b',
      }),
    ).toBe(true);
    expect(authority.authorizeRecipient).toHaveBeenCalledWith(
      'issues:view',
      [
        { kind: 'project', id: 'p' },
        { kind: 'issue', id: 'i' },
        { kind: 'board', id: 'b' },
      ],
      'reader',
    );
    expect(authority.authorizeRecipient).toHaveBeenCalledWith(
      'boards:view',
      expect.any(Array),
      'reader',
    );
  });
  it.each([
    {},
    { projectId: 'p', issueId: 4 },
    { projectId: 'p', watcher: 'true' },
  ])('denies unbound or malformed recipient context %j', async (context) => {
    expect(await visibility.canReceive('reader', context)).toBe(false);
    expect(authority.authorizeRecipient).not.toHaveBeenCalled();
  });
  it('skips forbidden recipients and propagates unavailable authority', async () => {
    authority.authorizeRecipient.mockRejectedValueOnce(
      new ForbiddenException(),
    );
    expect(await visibility.canReceive('reader', { projectId: 'p' })).toBe(
      false,
    );
    authority.authorizeRecipient.mockRejectedValueOnce(
      new ServiceUnavailableException(),
    );
    await expect(
      visibility.canReceive('reader', { projectId: 'p' }),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
  it('rechecks subscriptions instead of trusting a stored watcher audience', async () => {
    authority.hasCurrentWatchSubscription.mockResolvedValue(false);
    expect(
      await visibility.canReceive('reader', {
        projectId: 'p',
        issueId: 'i',
        watcher: true,
      }),
    ).toBe(false);
    expect(authority.hasCurrentWatchSubscription).toHaveBeenCalledWith(
      'reader',
      'p',
      'i',
    );
  });
  it('requires sender authority independently of recipient eligibility', async () => {
    authority.authorize.mockRejectedValue(new ForbiddenException());
    await expect(
      visibility.assertSender({ projectId: 'p' }, 'sender'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(authority.authorizeRecipient).not.toHaveBeenCalled();
  });
});
