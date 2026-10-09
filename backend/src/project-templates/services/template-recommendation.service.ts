import { TenantRepository, TenantRepositoryFactory } from '../../core/tenant';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not } from 'typeorm';
import {
  ProjectTemplate,
  ProjectCategory,
  ProjectMethodology,
} from '../entities/project-template.entity';
import { UserPreferences } from '../../user-preferences/entities/user-preferences.entity';
import { CACHE_STORE_TOKEN } from '../../cache/constants/cache.tokens';
import { ICacheStore } from '../../cache/interfaces/cache.interfaces';
export interface RecommendationContext {
  userId: string;
  projectType?: string;
  teamSize?: number;
  experienceLevel?: string;
  previousTemplates?: string[];
  industry?: string;
  methodology?: ProjectMethodology;
}

export interface TemplateRecommendation {
  template: ProjectTemplate;
  score: number;
  reasons: string[];
  confidence: 'low' | 'medium' | 'high';
}

@Injectable()
export class TemplateRecommendationService {
  private readonly preferencesRepo: TenantRepository<UserPreferences>;
  // Cache TTL: 5 minutes for template recommendations
  private readonly CACHE_TTL = 300;

  constructor(
    @InjectRepository(ProjectTemplate)
    private templateRepo: Repository<ProjectTemplate>,
    @InjectRepository(UserPreferences)
    preferencesRepo: Repository<UserPreferences>,
    private readonly tenantRepositoryFactory: TenantRepositoryFactory,
    @Optional()
    @Inject(CACHE_STORE_TOKEN)
    private readonly cacheStore?: ICacheStore,
  ) {
    this.preferencesRepo = tenantRepositoryFactory.create(
      preferencesRepo,
      'organizationId',
    );
  }

  /**
   * Get personalized template recommendations based on user context
   * Optimized with caching and pre-filtered SQL queries
   */
  async getRecommendations(
    context: RecommendationContext,
  ): Promise<TemplateRecommendation[]> {
    // Try to get from cache first
    const cacheKey = `template_recommendations:${context.userId}:${context.industry || 'all'}:${context.methodology || 'all'}`;

    if (this.cacheStore) {
      const cached =
        await this.cacheStore.get<TemplateRecommendation[]>(cacheKey);
      if (cached) {
        return cached;
      }
    }

    const userPreferences = await this.preferencesRepo.findOne({
      where: { userId: context.userId },
    });

    // Optimized query: pre-filter and limit in SQL using indexes
    const queryBuilder = this.templateRepo
      .createQueryBuilder('template')
      .where('template.isActive = :active', { active: true });

    // Pre-filter by category if specified (uses IDX_template_recommendation index)
    if (context.industry) {
      queryBuilder.andWhere(
        '(template.category = :category OR template.category = :custom)',
        { category: context.industry, custom: ProjectCategory.CUSTOM },
      );
    }

    // Pre-filter by methodology if specified
    if (context.methodology) {
      queryBuilder.andWhere(
        '(template.methodology = :methodology OR template.methodology = :hybrid)',
        { methodology: context.methodology, hybrid: ProjectMethodology.HYBRID },
      );
    }

    // Order by usage count (popular templates first) and limit early for performance
    const templates = await queryBuilder
      .orderBy('template.usageCount', 'DESC')
      .take(15) // Limit early - we only need top 5, get 15 for scoring
      .getMany();

    // Score each template
    const recommendations = templates.map((template) => {
      const { score, reasons } = this.calculateRecommendationScore(
        template,
        context,
        userPreferences || undefined,
      );

      return {
        template,
        score,
        reasons,
        confidence: this.calculateConfidence(score, reasons.length),
      };
    });

    // Sort by score and return top 5 recommendations
    const result = recommendations
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);

    if (this.cacheStore) {
      await this.cacheStore.set(cacheKey, result, { ttl: this.CACHE_TTL });
    }

    return result;
  }

  /**
   * Get templates by category with smart filtering
   */
  async getTemplatesByCategory(
    category: ProjectCategory,
    context?: RecommendationContext,
  ): Promise<TemplateRecommendation[]> {
    const templates = await this.templateRepo.find({
      where: {
        category,
        isActive: true,
      },
      order: { usageCount: 'DESC' },
    });

    if (!context) {
      return templates.map((template) => ({
        template,
        score: template.usageCount,
        reasons: ['Popular choice'],
        confidence: 'medium' as const,
      }));
    }

    const userPreferences = await this.preferencesRepo.findOne({
      where: { userId: context.userId },
    });

    return templates
      .map((template) => {
        const { score, reasons } = this.calculateRecommendationScore(
          template,
          context,
          userPreferences || undefined,
        );

        return {
          template,
          score,
          reasons,
          confidence: this.calculateConfidence(score, reasons.length),
        };
      })
      .sort((a, b) => b.score - a.score);
  }

  /**
   * Get trending templates based on recent usage
   */
  async getTrendingTemplates(limit: number = 5): Promise<ProjectTemplate[]> {
    return this.templateRepo.find({
      where: { isActive: true },
      order: {
        usageCount: 'DESC',
        createdAt: 'DESC',
      },
      take: limit,
    });
  }

  /**
   * Get templates similar to a given template
   */
  async getSimilarTemplates(
    templateId: string,
    limit: number = 3,
  ): Promise<TemplateRecommendation[]> {
    const baseTemplate = await this.templateRepo.findOne({
      where: { id: templateId },
    });

    if (!baseTemplate) {
      return [];
    }

    const templates = await this.templateRepo.find({
      where: {
        category: baseTemplate.category,
        isActive: true,
        id: Not(templateId), // Exclude the base template
      },
    });

    return templates
      .map((template) => {
        const { score, reasons } = this.calculateSimilarityScore(
          baseTemplate,
          template,
        );

        return {
          template,
          score,
          reasons,
          confidence: this.calculateConfidence(score, reasons.length),
        };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  }

  private calculateRecommendationScore(
    template: ProjectTemplate,
    context: RecommendationContext,
    preferences?: UserPreferences,
  ): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];

    // Base popularity score
    score += Math.min(template.usageCount * 0.1, 20);
    if (template.usageCount > 10) {
      reasons.push('Popular choice');
    }

    // Category match
    if (context.industry && template.category === (context.industry as any)) {
      score += 30;
      reasons.push(`Perfect for ${context.industry} projects`);
    }

    // Methodology match
    if (
      context.methodology &&
      template.methodology === (context.methodology as any)
    ) {
      score += 25;
      reasons.push(`Uses ${context.methodology} methodology`);
    }

    // Team size compatibility
    if (context.teamSize) {
      const templateRoles = template.templateConfig.suggestedRoles.length;
      if (context.teamSize <= 5 && templateRoles <= 5) {
        score += 15;
        reasons.push('Good for small teams');
      } else if (context.teamSize > 5 && templateRoles > 5) {
        score += 15;
        reasons.push('Designed for larger teams');
      }
    }

    // Experience level match
    if (context.experienceLevel) {
      const isAdvanced =
        template.templateConfig.smartDefaults.enableStoryPoints ||
        template.templateConfig.smartDefaults.enableTimeTracking;

      if (context.experienceLevel === 'beginner' && !isAdvanced) {
        score += 20;
        reasons.push('Beginner-friendly');
      } else if (context.experienceLevel === 'advanced' && isAdvanced) {
        score += 20;
        reasons.push('Advanced features included');
      }
    }

    // User preferences match
    if (preferences?.preferences?.learning?.preferredIssueTypes) {
      const commonTypes = template.templateConfig.defaultIssueTypes.filter(
        (type) =>
          preferences.preferences.learning.preferredIssueTypes.includes(type),
      );
      if (commonTypes.length > 0) {
        score += commonTypes.length * 5;
        reasons.push(`Matches your preferred issue types`);
      }
    }

    // Previous template usage
    if (context.previousTemplates?.includes(template.id)) {
      score += 10;
      reasons.push("You've used this before");
    }

    // System template bonus
    if (template.isSystemTemplate) {
      score += 5;
      reasons.push('Verified template');
    }

    return { score, reasons };
  }

  private calculateSimilarityScore(
    baseTemplate: ProjectTemplate,
    template: ProjectTemplate,
  ): { score: number; reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];

    // Same category
    if (baseTemplate.category === template.category) {
      score += 40;
      reasons.push('Same industry');
    }

    // Same methodology
    if (baseTemplate.methodology === template.methodology) {
      score += 30;
      reasons.push('Same methodology');
    }

    // Similar team structure
    const baseRoles = baseTemplate.templateConfig.suggestedRoles.length;
    const templateRoles = template.templateConfig.suggestedRoles.length;
    if (Math.abs(baseRoles - templateRoles) <= 2) {
      score += 15;
      reasons.push('Similar team structure');
    }

    // Similar complexity
    const baseComplex =
      baseTemplate.templateConfig.smartDefaults.enableStoryPoints ||
      baseTemplate.templateConfig.smartDefaults.enableTimeTracking;
    const templateComplex =
      template.templateConfig.smartDefaults.enableStoryPoints ||
      template.templateConfig.smartDefaults.enableTimeTracking;

    if (baseComplex === templateComplex) {
      score += 15;
      reasons.push('Similar complexity level');
    }

    return { score, reasons };
  }

  private calculateConfidence(
    score: number,
    reasonCount: number,
  ): 'low' | 'medium' | 'high' {
    if (score >= 60 && reasonCount >= 3) return 'high';
    if (score >= 40 && reasonCount >= 2) return 'medium';
    return 'low';
  }

  /**
   * Create default system templates
   */
  async createDefaultTemplates(): Promise<void> {
    const count = await this.templateRepo.count({
      where: { isSystemTemplate: true },
    });
    if (count === 0)
      throw new Error(
        'Default templates are missing; apply the database migrations',
      );
  }
}
