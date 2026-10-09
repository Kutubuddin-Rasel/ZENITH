import type { OnboardingProgress } from '../../../onboarding/entities/onboarding-progress.entity';
import { User } from '../../../users/entities/user.entity';

/**
 * Step 2 — DIP injection token that encapsulates the `User` entity for the
 * auth module. Concrete TypeORM implementation lives in
 * `auth/repositories/concrete/postgres-auth-user.repository.ts`.
 *
 * Narrow pre-tenant credential lookup and fresh registration bootstrap.
 * Ordinary user-directory access uses the scoped UserRepository.
 */
export abstract class AuthUserRepository {
  /** Pre-tenant registration: provision only the freshly created identity and its initial progress. */
  abstract provisionRegistration(
    seed: Partial<User>,
    progress: Partial<OnboardingProgress>,
    workspaceName?: string,
  ): Promise<User>;

  /** Lookup by primary key. Resolves to `null` when no row exists. */
  abstract findById(id: string): Promise<User | null>;

  /** Lookup by email. Caller is responsible for any case normalisation. */
  abstract findByEmail(email: string): Promise<User | null>;

  /**
   * Factory — returns an unsaved entity instance seeded with `partial`.
   * No I/O. Callers must `save` to persist.
   */
  abstract create(seed: Partial<User>): User;

  /** Persist (insert or update) the supplied entity. */
  abstract save(user: User): Promise<User>;
}
