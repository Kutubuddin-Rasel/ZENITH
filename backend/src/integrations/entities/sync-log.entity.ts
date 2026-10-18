export const SYNC_LOG_PUBLIC_FIELDS = [
  'id',
  'integrationId',
  'operation',
  'status',
  'startedAt',
  'completedAt',
  'createdAt',
] as const;
import {
  PublicFields,
  initializePublicView,
} from '../../common/serialization/public-view';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  CreateDateColumn,
} from 'typeorm';
import { Integration } from './integration.entity';

export enum SyncOperation {
  FULL_SYNC = 'full_sync',
  INCREMENTAL_SYNC = 'incremental_sync',
  WEBHOOK_SYNC = 'webhook_sync',
  MANUAL_SYNC = 'manual_sync',
  TEST_CONNECTION = 'test_connection',
}

export enum SyncStatus {
  QUEUED = 'queued',
  RUNNING = 'running',
  SUCCESS = 'success',
  FAILED = 'failed',
  PARTIAL = 'partial',
}

export interface SyncDetails {
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsDeleted: number;
  errorsCount: number;
  errors: Array<{
    message: string;
    recordId?: string;
    timestamp: Date;
  }>;
  duration: number;
  metadata: Record<string, unknown>;
}

@Entity('integration_sync_logs')
@PublicFields(SYNC_LOG_PUBLIC_FIELDS)
export class SyncLog {
  constructor() {
    initializePublicView(this);
  }

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  integrationId: string;

  @ManyToOne(() => Integration, (integration) => integration.syncLogs)
  integration: Integration;

  @Column({
    type: 'enum',
    enum: SyncOperation,
  })
  operation: SyncOperation;

  @Column({
    type: 'enum',
    enum: SyncStatus,
  })
  status: SyncStatus;

  @Column('jsonb', { nullable: true })
  details: SyncDetails | null;

  @Column({ type: 'text', nullable: true })
  error: string | null;

  @Column({ type: 'timestamp' })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
