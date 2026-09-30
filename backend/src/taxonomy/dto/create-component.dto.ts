// src/taxonomy/dto/create-component.dto.ts
import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

import { TrimString } from '../../common/decorators/safe-transform.decorators';

/**
 * CreateComponentDto - Component creation validation
 *
 * SECURITY (Phase 2): Prevents UX DoS via:
 * - MaxLength(100): Prevents layout-breaking long names
 * - Trim: Normalizes whitespace to prevent duplicates
 */
export class CreateComponentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @TrimString()
  name: string;
}
