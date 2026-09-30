import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { Public } from '../decorators/public.decorator';

@Controller('auth/saml')
export class SAMLController {
  // No protocol-verified identity boundary exists here. Keep login and the
  // callback unavailable until D-02 / P6-13 establish trusted federation.
  @Public()
  @Get('login/:configId')
  initiateLogin(): never {
    throw new ServiceUnavailableException('SAML authentication is unavailable');
  }

  @Public()
  @Post('callback/:configId')
  handleCallback(): never {
    throw new ServiceUnavailableException('SAML authentication is unavailable');
  }

  // Existing configuration contracts lack actor/tenant scope. Deny every
  // operation, including metadata and activation, rather than expose secrets
  // or invent configuration privileges while federation remains contained.
  @UseGuards(JwtAuthGuard)
  @Post('configs')
  createConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Put('configs/:id')
  updateConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Get('configs')
  listConfigs(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Get('configs/:id')
  getConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Delete('configs/:id')
  deleteConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Post('configs/:id/activate')
  activateConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Post('configs/test')
  testConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Get('configs/:id/metadata')
  getMetadata(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }

  @UseGuards(JwtAuthGuard)
  @Get('active-config')
  getActiveConfig(): never {
    throw new ServiceUnavailableException('SAML configuration is unavailable');
  }
}
