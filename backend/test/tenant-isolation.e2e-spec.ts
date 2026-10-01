/**
 * Tenant Isolation E2E Test - "Red Team" Verification
 *
 * Characterizes TenantRepository with real entities in an officially migrated
 * isolated PostgreSQL fixture. This is application scoping, not RLS certification.
 */

import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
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
    }).compile();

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

    // Setup test data
    await setupTestData();
  }, 60000);

  afterAll(async () => {
    try {
      if (dataSource?.isInitialized && projectInTenantA) {
        await projectRepo.delete(projectInTenantA.id);
      }
      if (dataSource?.isInitialized && tenantA)
        await orgRepo.delete(tenantA.id);
      if (dataSource?.isInitialized && tenantB)
        await orgRepo.delete(tenantB.id);
    } finally {
      await app?.close();
    }
  });

  async function setupTestData() {
    // Create Tenant A (Acme Corp)
    tenantA = orgRepo.create({ name: 'Acme Corp' });
    tenantA = await orgRepo.save(tenantA);

    // Create Tenant B (Globex Corp)
    tenantB = orgRepo.create({ name: 'Globex Corp' });
    tenantB = await orgRepo.save(tenantB);

    // Create Project in Tenant A
    projectInTenantA = projectRepo.create({
      name: `Secret Acme Project ${TEST_RUN_ID}`,
      key: `ACME-${TEST_RUN_ID}`,
      organizationId: tenantA.id,
      isArchived: false,
    });
    projectInTenantA = await projectRepo.save(projectInTenantA);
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
      // NOTE: Must use .andWhere() to preserve the tenant filter
      // Using .where() would OVERWRITE the pre-applied tenant filter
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
    it('should allow bypass for admin operations', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Admin operation with bypass enabled
      const allProjects = await runAsTenant(tenantB.id, async () => {
        // Enable bypass (simulating admin context)
        tenantContext.enableBypass(
          'Tenant isolation test: explicit cross-tenant read',
          'system:tenant-isolation-e2e',
        );

        try {
          return await tenantProjectRepo.find();
        } finally {
          // IMPORTANT: Always disable bypass after use
          tenantContext.disableBypass(
            'Tenant isolation test: restore tenant filtering',
            'system:tenant-isolation-e2e',
          );
        }
      });

      // With bypass, can see all tenants' data
      expect(allProjects.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('No Tenant Context', () => {
    it('characterizes the known fail-open behavior without tenant context (P0-C1 debt)', async () => {
      const tenantProjectRepo = tenantRepoFactory.create(
        projectRepo,
        'organizationId',
      );

      // Run without setting tenant (e.g., system background job)
      const allProjects = await clsService.run(async () => {
        // Note: Not setting TENANT_ID_KEY
        return tenantProjectRepo.find();
      });

      // Without tenant context, no filter is applied
      expect(allProjects.length).toBeGreaterThanOrEqual(1);
    });
  });
});
