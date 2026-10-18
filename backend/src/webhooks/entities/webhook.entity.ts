export const WEBHOOK_PUBLIC_FIELDS = [
  'id',
  'events',
  'projectId',
  'isActive',
  'lastTriggeredAt',
  'failureCount',
  'createdAt',
  'updatedAt',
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
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Project } from '../../projects/entities/project.entity';
import { WebhookLog } from './webhook-log.entity';

@Entity('webhooks')
@PublicFields(WEBHOOK_PUBLIC_FIELDS)
export class Webhook {
  constructor() {
    initializePublicView(this);
  }

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  url: string;

  @Column()
  secret: string; // For HMAC signature validation

  @Column({ type: 'jsonb', default: '[]' })
  events: string[]; // e.g., ["issue.created", "issue.updated"]

  @Column()
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column({ default: true })
  isActive: boolean;

  @Column({ type: 'timestamp', nullable: true })
  lastTriggeredAt?: Date;

  @Column({ default: 0 })
  failureCount: number;

  @OneToMany(() => WebhookLog, (log) => log.webhook)
  logs?: WebhookLog[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
