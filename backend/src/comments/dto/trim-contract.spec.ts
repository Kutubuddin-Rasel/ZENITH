import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateCommentDto } from './create-comment.dto';
import { CreateLabelDto } from '../../taxonomy/dto/create-label.dto';
import { CreateComponentDto } from '../../taxonomy/dto/create-component.dto';
import { PaginationQueryDto } from '../../taxonomy/dto/pagination-query.dto';

const transforms = [
  {
    name: 'comment',
    run: (value: unknown) =>
      plainToInstance(CreateCommentDto, { content: value }).content,
  },
  {
    name: 'label',
    run: (value: unknown) =>
      plainToInstance(CreateLabelDto, { name: value }).name,
  },
  {
    name: 'component',
    run: (value: unknown) =>
      plainToInstance(CreateComponentDto, { name: value }).name,
  },
  {
    name: 'search',
    run: (value: unknown) =>
      plainToInstance(PaginationQueryDto, { search: value }).search,
  },
];

describe.each(transforms)('$name trim contract', ({ run }) => {
  it.each([
    ['whitespace', '  value  ', 'value'],
    ['empty', '', ''],
    ['zero', 0, 0],
    ['false', false, false],
    ['null', null, null],
    ['undefined', undefined, undefined],
  ])('preserves %s semantics', (_label, input, expected) => {
    expect(run(input)).toBe(expected);
  });
});

it('retains comment HTML sanitization after trimming', () => {
  const dto = plainToInstance(CreateCommentDto, {
    content: '  <script>bad()</script><b>safe</b>  ',
  });
  expect(dto.content).toBe('<b>safe</b>');
});

it('retains validation of non-string label names', () => {
  expect(validateSync(plainToInstance(CreateLabelDto, { name: 0 }))).toEqual(
    expect.arrayContaining([expect.objectContaining({ property: 'name' })]),
  );
});

it('retains numeric pagination conversion and defaults', () => {
  const dto = plainToInstance(PaginationQueryDto, {
    page: '2',
    limit: '10',
    search: '  text  ',
  });
  expect(dto).toEqual({ page: 2, limit: 10, search: 'text' });
  expect(new PaginationQueryDto().limit).toBe(50);
});
