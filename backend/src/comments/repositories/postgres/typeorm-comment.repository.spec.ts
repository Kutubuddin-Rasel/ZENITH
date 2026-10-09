import { TenantRepositoryFactory } from '../../../core/tenant';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comment } from '../../entities/comment.entity';
// src/comments/repositories/postgres/typeorm-comment.repository.spec.ts
import { TypeormCommentRepository } from './typeorm-comment.repository';

describe('TypeormCommentRepository', () => {
  const qb = {
    where: jest.fn().mockReturnThis(),
    andWhere: jest.fn().mockReturnThis(),
    orderBy: jest.fn().mockReturnThis(),
    addOrderBy: jest.fn().mockReturnThis(),
    take: jest.fn().mockReturnThis(),
    leftJoinAndSelect: jest.fn().mockReturnThis(),
    getMany: jest.fn().mockResolvedValue([]),
  };
  const repo = {
    findAndCount: jest.fn().mockResolvedValue([[], 0]),
    createQueryBuilder: jest.fn().mockReturnValue(qb),
  };
  let sut: TypeormCommentRepository;

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        TypeormCommentRepository,
        { provide: TenantRepositoryFactory, useValue: { create: () => repo } },
        { provide: getRepositoryToken(Comment), useValue: repo },
      ],
    }).compile();
    sut = module.get(TypeormCommentRepository);
  });

  it('listOffset delegates to findAndCount with the existing query shape', async () => {
    await sut.listOffset('issue-1', 0, 20);
    expect(repo.findAndCount).toHaveBeenCalledWith({
      where: { issueId: 'issue-1' },
      relations: ['author'],
      order: { createdAt: 'ASC' },
      skip: 0,
      take: 20,
    });
  });

  it('listKeyset applies the (createdAt,id) tuple seek predicate when a cursor is given', async () => {
    const cursor = {
      createdAt: new Date('2026-06-04T10:00:00Z'),
      id: 'c-9',
    };
    await sut.listKeyset('issue-1', 20, cursor);
    expect(qb.andWhere).toHaveBeenCalledWith(
      '(c.createdAt, c.id) > (:cAt, :cId)',
      {
        cAt: cursor.createdAt,
        cId: 'c-9',
      },
    );
    expect(qb.take).toHaveBeenCalledWith(20);
  });
});
