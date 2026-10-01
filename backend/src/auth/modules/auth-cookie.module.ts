import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CookieService } from '../services/cookie.service';

// Leaf ownership permits guard consumers to import cookies without importing
// AuthCoreModule back through its Invites/Notifications dependency graph.
@Module({
  imports: [ConfigModule],
  providers: [CookieService],
  exports: [CookieService],
})
export class AuthCookieModule {}
