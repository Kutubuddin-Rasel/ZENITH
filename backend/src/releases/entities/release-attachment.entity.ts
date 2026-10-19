import {
  PublicFields,
  initializePublicView,
} from '../../common/serialization/public-view';
import {
  RELEASE_ATTACHMENT_PUBLIC_FIELDS,
  releaseAttachmentResponse,
} from '../dto/release-attachment-response.dto';
// src/releases/entities/release-attachment.entity.ts
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Release } from './release.entity';
import { User } from '../../users/entities/user.entity';

@PublicFields(RELEASE_ATTACHMENT_PUBLIC_FIELDS, releaseAttachmentResponse)
@Entity({ name: 'release_attachments' })
export class ReleaseAttachment {
  constructor() {
    initializePublicView(this);
  }
  toJSON() {
    return releaseAttachmentResponse(this);
  }

  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  releaseId: string;

  @ManyToOne(() => Release, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'releaseId' })
  release: Release;

  @Column()
  uploaderId: string;

  @ManyToOne(() => User, { onDelete: 'SET NULL' })
  @JoinColumn({ name: 'uploaderId' })
  uploader: User;

  @Column()
  filename: string;

  @Column()
  filepath: string;

  @Column({ nullable: true })
  mimeType?: string;

  @Column({ type: 'bigint', nullable: true })
  fileSize?: number;

  @CreateDateColumn()
  createdAt: Date;
}
