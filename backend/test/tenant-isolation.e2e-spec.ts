import { setupDatabase, closeSetupDatabase } from './harness/setup-database';
import { TenantDataSource } from '../src/database/tenant-data-source';
/**
 * Tenant Isolation E2E Test - "Red Team" Verification
 *
 * Characterizes TenantRepository with real entities in an officially migrated
 * isolated PostgreSQL fixture. This is application scoping, not RLS certification.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException, INestApplication } from '@nestjs/common';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { ClsModule, ClsService } from 'nestjs-cls';

// Tenant infrastructure
import { TenantModule, TenantRepositoryFactory } from 'src/core/tenant';
// Internal-only imports — integration tests legitimately drive the
// concrete CLS-backed context to exercise bypass / direct setters.
// Application code MUST NOT import from this path (use the
// segregated tokens in `core/tenant` instead).
import {
  TenantContext,
  TENANT_ID_KEY,
} from 'src/core/tenant/tenant-context.service';

import { randomUUID } from 'crypto';
import { Organization as TestOrganization } from '../src/organizations/entities/organization.entity';
import { Project as TestProject } from '../src/projects/entities/project.entity';
import { requirePostgres } from './harness/dependencies';
const TEST_RUN_ID = randomUUID();

/**
 * TEST SCENARIO:
 * 1. Create Tenant A (Acme Corp) and Tenant B (Globex Corp)
 * 2. Create a Project under Tenant A
 * 3. Simulate request from User in Tenant B
 * 4. Assert: TenantRepository returns null/empty (NOT the data)
 */
describe('Tenant Isolation (Red Team Test)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let projectRepo: Repository<TestProject>;
  let fixture: DataSource;
  let orgRepo: Repository<TestOrganization>;
  let tenantContext: TenantContext;
  let tenantRepoFactory: TenantRepositoryFactory;
  let clsService: ClsService;

  // Test data
  let tenantA: TestOrganization;
  let tenantB: TestOrganization;
  let projectInTenantA: TestProject;

  // Never fall back to the application's database; only owned fixture rows are written.
  const testDbUrl = process.env.TEST_DATABASE_URL;

  beforeAll(async () => {
    await requirePostgres();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [
        // CLS for request-scoped context
        ClsModule.forRoot({
          global: true,
          middleware: { mount: true },
        }),
        // Real production entities in the officially migrated isolated database.
        TypeOrmModule.forRoot({
          type: 'postgres',
          url: testDbUrl,
          entities: [TestProject, TestOrganization],
          synchronize: false, // Schema must come from the official migration path.
          logging: false,
        }),
        TypeOrmModule.forFeature([TestProject, TestOrganization]),
        TenantModule,
      ],
    })
      .overrideProvider(DataSource)
      .useFactory({
        inject: [ClsService],
        factory: (cls: ClsService) =>
          new TenantDataSource(
            {
              type: 'postgres',
              url: testDbUrl,
              entities: [TestProject, TestOrganization],
              synchronize: false,
              logging: false,
            },
            new TenantContext(cls),
          ).initialize(),
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    dataSource = moduleFixture.get<DataSource>(DataSource);
    projectRepo = moduleFixture.get<Repository<TestProject>>(
      getRepositoryToken(TestProject),
    );
    orgRepo = moduleFixture.get<Repository<TestOrganization>>(
      getRepositoryToken(TestOrganization),
    );
    tenantContext = moduleFixture.get<TenantContext>(TenantContext);
    tenantRepoFactory = moduleFixture.get<TenantRepositoryFactory>(
      TenantRepositoryFactory,
    );
    clsService = moduleFixture.get<ClsService>(ClsService);

    fixture = await setupDatabase(app);
    // Setup test data
    await setupTestData();
  }, 60000);

  afterAll(async () => {
    try {
      if (dataSource?.isInitialized && projectInTenantA) {
        await fixture.getRepository(TestProject).delete(projectInTenantA.id);
      }
      if (dataSource?.isInitialized && tenantA)
        await fixture.getRepository(TestOrganization).delete(tenantA.id);
      if (dataSource?.isInitialized && tenantB)
        await fixture.getRepository(TestOrganization).delete(tenantB.id);
    } finally {
      await closeSetupDatabase(app);
      await app?.close();
    }
  });

  async function setupTestData() {
    // Create Tenant A (Acme Corp)
    tenantA = orgRepo.create({ name: 'Acme Corp' });
    tenantA = await fixture.getRepository(TestOrganization).save(tenantA);

    // Create Tenant B (Globex Corp)
    tenantB = orgRepo.create({ name: 'Globex Corp' });
    tenantB = await fixture.getRepository(TestOrganization).save(tenantB);

    // Create Project in Tenant A
    projectInTenantA = projectRepo.create({
      name: `Secret Acme Project ${TEST_RUN_ID}`,
      key: `ACME-${TEST_RUN_ID}`,
      organizationId: tenantA.id,
      isArchived: false,
    });
    projectInTenantA = await fixture
      .getRepository(TestProject)
      .save(projectInTenantA);
  }

  /**
   * Helper to run code within a CLS context with a specific tenant
   */
  async function runAsTenant<T>(
    tenantId: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    return clsService.run(async () => {
      clsService.set(TENANT_ID_KEY, tenantId);
      return fn();
    });
  }

  // ============================================================
  // TEST CASES
  // ============================================================

  describe('TenantRepository.find()', () => {
    it('should return projects for the current tenant only', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Run as Tenant A - should see the project
      const projectsAsA = await runAsTenant(tenantA.id, async () => {
        return tenantProjectRepo.find();
      });

      expect(projectsAsA).toHaveLength(1);
      expect(projectsAsA[0].name).toBe(`Secret Acme Project ${TEST_RUN_ID}`);
    });

    it('should return EMPTY array when querying as different tenant (RED TEAM)', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Run as Tenant B - should NOT see Tenant A's project
      const projectsAsB = await runAsTenant(tenantB.id, async () => {
        return tenantProjectRepo.find();
      });

      // CRITICAL ASSERTION: No data leakage!
      expect(projectsAsB).toHaveLength(0);
    });
  });

  describe('TenantRepository.findOne()', () => {
    it('should return project for the owning tenant', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Run as Tenant A - should find the project
      const projectAsA = await runAsTenant(tenantA.id, async () => {
        return tenantProjectRepo.findOne({
          where: { id: projectInTenantA.id },
        });
      });

      expect(projectAsA).not.toBeNull();
      expect(projectAsA?.name).toBe(`Secret Acme Project ${TEST_RUN_ID}`);
    });

    it("should return NULL when accessing another tenant's data by ID (RED TEAM)", async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // ATTACK SCENARIO: Tenant B tries to access Tenant A's project by ID
      const projectAsB = await runAsTenant(tenantB.id, async () => {
        return tenantProjectRepo.findOne({
          where: { id: projectInTenantA.id },
        });
      });

      // CRITICAL ASSERTION: Cannot access by direct ID!
      expect(projectAsB).toBeNull();
    });
  });

  describe('TenantRepository.count()', () => {
    it('should only count entities in current tenant', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Tenant A count
      const countA = await runAsTenant(tenantA.id, async () => {
        return tenantProjectRepo.count();
      });
      expect(countA).toBe(1);

      // Tenant B count
      const countB = await runAsTenant(tenantB.id, async () => {
        return tenantProjectRepo.count();
      });
      expect(countB).toBe(0);
    });
  });

  describe('TenantRepository.createQueryBuilder()', () => {
    it('should auto-inject tenant filter in QueryBuilder (use .andWhere)', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Run as Tenant B with QueryBuilder
      // SQL assembly preserves tenant scope after caller composition.
      const projectsAsB = await runAsTenant(tenantB.id, async () => {
        return tenantProjectRepo
          .createQueryBuilder('project')
          .andWhere('project.name LIKE :name', { name: '%Acme%' })
          .getMany();
      });

      // Even with explicit name filter, tenant filter should prevent access
      expect(projectsAsB).toHaveLength(0);
    });

    it('should allow mixing tenant filter with other conditions', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Run as Tenant A with additional filter
      const projectsAsA = await runAsTenant(tenantA.id, async () => {
        return tenantProjectRepo
          .createQueryBuilder('project')
          .andWhere('project.isArchived = :archived', { archived: false })
          .getMany();
      });

      expect(projectsAsA).toHaveLength(1);
    });
  });

  describe('Bypass Functionality', () => {
    it('refuses an unapproved admin bypass and retains tenant scope', async () => {
      const repo = tenantRepoFactory.create(projectRepo, 'organizationId');
      await runAsTenant(tenantB.id, async () => {
        expect(() =>
          tenantContext.enableBypass(
            'legacy admin request',
            'system:tenant-isolation-e2e',
          ),
        ).toThrow(ForbiddenException);
        expect(tenantContext.isBypassEnabled()).toBe(false);
        expect(await repo.find()).toEqual([]);
      });
    });
  });

  describe('No Tenant Context', () => {
    it('denies an ordinary read with missing tenant context', async () => {
      const repo = tenantRepoFactory.create(projectRepo, 'organizationId');
      await expect(clsService.run(() => repo.find())).rejects.toThrow(
        ForbiddenException,
      );
    });
  });
});
