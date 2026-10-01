import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Invite } from './entities/invite.entity';
import { AbstractInviteRepository } from './repositories/abstract/invite.repository.abstract';
import { PostgresInviteRepository } from './repositories/postgres/postgres-invite.repository';
import { InviteQueryService } from './services/invite-query.service';
import { INVITE_QUERY_TOKEN } from './constants/invites.tokens';

// Existing provider ownership only. No controllers or Projects dependency:
// Projects can read invites without a Projects ↔ Invites command-module cycle.
@Module({
  imports: [TypeOrmModule.forFeature([Invite])],
  providers: [
    { provide: AbstractInviteRepository, useClass: PostgresInviteRepository },
    { provide: INVITE_QUERY_TOKEN, useClass: InviteQueryService },
  ],
  // Repository is shared only with the sibling command module; it stays
  // absent from the public TypeScript barrel and Projects consumes the token.
  exports: [AbstractInviteRepository, INVITE_QUERY_TOKEN],
})
export class InvitesQueryModule {}
