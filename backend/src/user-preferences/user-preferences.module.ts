import { CacheModule } from '../cache/cache.module';
import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserPreferences } from './entities/user-preferences.entity';
import { PreferenceHistory } from './entities/preference-history.entity';
import { ProjectTemplate } from '../project-templates/entities/project-template.entity';
import { SmartDefaultsService } from './services/smart-defaults.service';
import { SmartDefaultsController } from './controllers/smart-defaults.controller';
import { UserPreferencesController } from './controllers/user-preferences.controller';
import { ProjectTemplatesModule } from '../project-templates/project-templates.module';

@Module({
  imports: [
    CacheModule,
    TypeOrmModule.forFeature([
      UserPreferences,
      PreferenceHistory,
      ProjectTemplate,
    ]),
    // CYCLE FIX: Use forwardRef to break circular dependency
    forwardRef(() => ProjectTemplatesModule),
  ],
  providers: [SmartDefaultsService],
  controllers: [SmartDefaultsController, UserPreferencesController],
  exports: [SmartDefaultsService],
})
export class UserPreferencesModule {}
