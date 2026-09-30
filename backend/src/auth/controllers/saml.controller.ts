import {
  Controller,
  Post,
  Get,
  Put,
  Delete,
  Body,
  Param,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Inject,
  ServiceUnavailableException,
} from '@nestjs/common';

import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { Public } from '../decorators/public.decorator';
import {
  CreateSAMLConfigDto,
  UpdateSAMLConfigDto,
  TestSAMLConfigDto,
} from '../dto/saml.dto';
import {
  SAML_CONFIG_READER_TOKEN,
  SAML_CONFIG_WRITER_TOKEN,
} from '../constants/auth.tokens';
import {
  ISAMLConfigReader,
  ISAMLConfigWriter,
} from '../interfaces/saml.interfaces';
import { SAMLConfigService } from '../services/strategies/saml/saml-config.service';
import { SAMLAuthenticator } from '../services/strategies/saml/saml.authenticator';

@Controller('auth/saml')
export class SAMLController {
  constructor(
    @Inject(SAML_CONFIG_READER_TOKEN)
    private readonly configReader: ISAMLConfigReader,
    @Inject(SAML_CONFIG_WRITER_TOKEN)
    private readonly configWriter: ISAMLConfigWriter,
    private readonly samlAuthenticator: SAMLAuthenticator,
    // Concrete only for the admin-side metadata helper (outside the ISP).
    private readonly samlConfigService: SAMLConfigService,
  ) {}

  // ── Public SAML callbacks ────────────────────────────────────────────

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

  // ── Admin endpoints (authenticated) ──────────────────────────────────

  @UseGuards(JwtAuthGuard)
  @Post('configs')
  async createConfig(
    @Request() req: { user: { userId: string } },
    @Body() dto: CreateSAMLConfigDto,
  ) {
    return this.configWriter.createOrUpdate(null, dto, req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Put('configs/:id')
  async updateConfig(
    @Param('id') id: string,
    @Request() req: { user: { userId: string } },
    @Body() dto: UpdateSAMLConfigDto,
  ) {
    return this.configWriter.createOrUpdate(id, dto, req.user.userId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('configs')
  async listConfigs() {
    return this.configReader.list();
  }

  @UseGuards(JwtAuthGuard)
  @Get('configs/:id')
  async getConfig(@Param('id') id: string) {
    return this.configReader.getById(id);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('configs/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteConfig(@Param('id') id: string) {
    await this.configWriter.delete(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('configs/:id/activate')
  async activateConfig(@Param('id') id: string) {
    return this.configWriter.activate(id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('configs/test')
  async testConfig(@Body() dto: TestSAMLConfigDto) {
    return this.samlAuthenticator.testConfig(dto.configId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('configs/:id/metadata')
  async getMetadata(@Param('id') id: string) {
    const config = await this.configReader.getById(id);
    const metadata = this.samlConfigService.generateMetadata(config);
    return { metadata };
  }

  @UseGuards(JwtAuthGuard)
  @Get('active-config')
  async getActiveConfig() {
    return this.configReader.getActive();
  }
}
