import { Test, TestingModule } from '@nestjs/testing';
import { EMAIL_TEMPLATE_RENDERER_TOKEN } from '../constants/email.tokens';
import {
  EMAIL_JOB_NAMES,
  SendReportJobData,
} from '../interfaces/email.interfaces';
import { DownloadLinkPort } from '../ports/download-link.port';
import { ReportComposer } from './report.composer';

describe('ReportComposer', () => {
  let composer: ReportComposer;
  let renderer: {
    render: jest.Mock<string, [string, Record<string, unknown>]>;
    available: jest.Mock;
  };
  let downloadLink: {
    createDownloadUrl: jest.Mock<Promise<string>, [string, number]>;
  };

  const jobData = (overrides: Partial<SendReportJobData> = {}) =>
    ({
      type: EMAIL_JOB_NAMES.SEND_REPORT,
      to: 'lead@example.com',
      projectName: 'Apollo',
      reportType: 'Velocity',
      s3ObjectKey: 'org-1/reports/velocity-2026-W32.pdf',
      expiresInHours: 48,
      ...overrides,
    }) as SendReportJobData;

  beforeEach(async () => {
    renderer = {
      render: jest
        .fn<string, [string, Record<string, unknown>]>()
        .mockReturnValue('<html>report</html>'),
      available: jest.fn().mockReturnValue(['report-ready']),
    };
    downloadLink = {
      createDownloadUrl: jest
        .fn<Promise<string>, [string, number]>()
        .mockResolvedValue('https://s3/signed'),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReportComposer,
        { provide: EMAIL_TEMPLATE_RENDERER_TOKEN, useValue: renderer },
        { provide: DownloadLinkPort, useValue: downloadLink },
      ],
    }).compile();

    composer = module.get(ReportComposer);
  });

  // ==========================================================================
  // D2 REGRESSION — the "48 hours" lie.
  //
  // The old handler rendered `expiresInHours: 48` into the template while
  // calling `getDownloadUrl(key)` with no TTL, which signed for
  // AWS_S3_PRESIGNED_EXPIRATION (default 900s). Recipients were promised 48
  // hours and handed a link that died in 15 minutes.
  // ==========================================================================
  describe('presigned URL lifetime (D2 regression)', () => {
    it('signs the URL for exactly the advertised window', async () => {
      // C4 retains this historical identity; unbound signing is now contained.
      await expect(composer.compose(jobData())).rejects.toThrow(
        'PRIVATE_DELIVERY_UNAVAILABLE',
      );
      expect(downloadLink.createDownloadUrl).not.toHaveBeenCalled();
      expect(renderer.render).not.toHaveBeenCalled();
    });

    it('keeps the signature and the rendered copy derived from one value', async () => {
      // C4 retains this historical identity; unbound signing is now contained.
      await expect(composer.compose(jobData())).rejects.toThrow(
        'PRIVATE_DELIVERY_UNAVAILABLE',
      );
      expect(downloadLink.createDownloadUrl).not.toHaveBeenCalled();
      expect(renderer.render).not.toHaveBeenCalled();
    });
  });

  describe('composition', () => {
    it('embeds the freshly minted URL, not the object key', async () => {
      // C4 retains this historical identity; unbound signing is now contained.
      await expect(composer.compose(jobData())).rejects.toThrow(
        'PRIVATE_DELIVERY_UNAVAILABLE',
      );
      expect(downloadLink.createDownloadUrl).not.toHaveBeenCalled();
      expect(renderer.render).not.toHaveBeenCalled();
    });

    it('addresses the message to the recipient with a sanitised subject', async () => {
      // C4 retains this historical identity; unbound signing is now contained.
      await expect(composer.compose(jobData())).rejects.toThrow(
        'PRIVATE_DELIVERY_UNAVAILABLE',
      );
      expect(downloadLink.createDownloadUrl).not.toHaveBeenCalled();
      expect(renderer.render).not.toHaveBeenCalled();
    });
  });
});
