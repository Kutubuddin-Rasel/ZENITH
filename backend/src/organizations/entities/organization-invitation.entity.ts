export const ORGANIZATION_INVITATION_PUBLIC_FIELDS = [
  'id',
  'email',
  'organizationId',
  'role',
  'invitedById',
  'status',
  'expiresAt',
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
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Organization } from './organization.entity';
import { User } from '../../users/entities/user.entity';

export enum InvitationStatus {
  PENDING = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  EXPIRED = 'EXPIRED',
}

@Entity('organization_invitations')
@PublicFields(ORGANIZATION_INVITATION_PUBLIC_FIELDS)
export class OrganizationInvitation {
  constructor() {
    initializePublicView(this);
  }

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  email: string;

  @Column()
  organizationId: string;

  @ManyToOne(() => Organization, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'organizationId' })
  organization: Organization;

  @Column({ unique: true })
  token: string;

  @Column()
  role: string; // e.g., 'Developer', 'ProjectLead'

  @Column()
  invitedById: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'invitedById' })
  invitedBy: User;

  @Column({
    type: 'enum',
    enum: InvitationStatus,
    default: InvitationStatus.PENDING,
  })
  status: InvitationStatus;

  @Column()
  expiresAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
