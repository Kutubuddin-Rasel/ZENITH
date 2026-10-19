import {
  Controller,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';

@Controller('users')
export class AvatarController {
  @UseGuards(JwtAuthGuard)
  @Post('me/avatar')
  uploadAvatar(): never {
    // D-15 has no approved avatar formats, scanner or public delivery policy.
    throw new ServiceUnavailableException(
      'FILE_CONTENT_UNAVAILABLE: Approved content and scanner policy is required (D-15)',
    );
  }
}
