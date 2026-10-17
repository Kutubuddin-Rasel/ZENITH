import {
  Controller,
  Post,
  Get,
  Body,
  Req,
  Query,
  UseGuards,
  ForbiddenException,
  NotImplementedException,
} from '@nestjs/common';
import { BillingService } from './billing.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { JwtRequestUser } from '../auth/types/jwt-request-user.interface';
import { RequireCsrf } from '../security/csrf';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('checkout')
  @UseGuards(JwtAuthGuard)
  @RequireCsrf()
  async createCheckout(
    @Req() req: { user: JwtRequestUser },
    @Body() body: { priceId: string; orgId: string },
  ) {
    this.assertBillingAuthorization(req.user, body.orgId);
    return this.billingService.createCheckoutSession(
      body.orgId,
      body.priceId,
      req.user.userId,
    );
  }

  @Post('portal')
  @UseGuards(JwtAuthGuard)
  @RequireCsrf()
  async createPortal(
    @Req() req: { user: JwtRequestUser },
    @Body() body: { orgId: string },
  ) {
    this.assertBillingAuthorization(req.user, body.orgId);
    return this.billingService.createPortalSession(body.orgId);
  }

  @Get('invoices')
  @UseGuards(JwtAuthGuard)
  async getInvoices(
    @Req() req: { user: JwtRequestUser },
    @Query('orgId') orgId: string,
    @Query('limit') limit?: string,
    @Query('starting_after') startingAfter?: string,
  ) {
    this.assertBillingAuthorization(req.user, orgId);
    return this.billingService.listInvoices(
      orgId,
      Number(limit) || 10,
      startingAfter,
    );
  }

  @Post('webhook')
  handleWebhook(): never {
    throw new NotImplementedException(
      'BILLING_CALLBACK_UNAVAILABLE: Use the authenticated canonical ingress; durable acceptance requires D-17/F4',
    );
  }

  /**
   * Centralized billing authorization check.
   * Validates the requesting user belongs to the target org and holds SuperAdmin privileges.
   *
   * Why isSuperAdmin: No granular `billing:admin` permission exists in the RBAC system yet.
   * isSuperAdmin is the strictest available gate and prevents unauthorized billing operations.
   */
  private assertBillingAuthorization(
    user: JwtRequestUser,
    targetOrgId: string,
  ): void {
    if (!user.organizationId || user.organizationId !== targetOrgId) {
      throw new ForbiddenException('You do not belong to this organization');
    }
    if (!user.isSuperAdmin) {
      throw new ForbiddenException(
        'Billing operations require admin privileges',
      );
    }
  }
}
