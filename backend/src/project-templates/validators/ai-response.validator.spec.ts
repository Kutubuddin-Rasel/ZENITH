import { AIResponseValidator } from './ai-response.validator';

const validator = new AIResponseValidator();
it('removes every C0 control and DEL', () => {
  const controls = Array.from({ length: 32 }, (_, index) =>
    String.fromCharCode(index),
  ).join('');
  expect(
    validator.sanitizeString(`a${controls}b${String.fromCharCode(127)}c`),
  ).toBe('abc');
});
it('retains C1 characters, internal whitespace and surrogate pairs', () => {
  const c1 = Array.from({ length: 32 }, (_, index) =>
    String.fromCharCode(128 + index),
  ).join('');
  expect(validator.sanitizeString(`a${c1}  b😀c`)).toBe(`a${c1}  b😀c`);
});
it('retains trim-before-truncate ordering', () => {
  expect(validator.sanitizeString(`  ${'x'.repeat(1001)}  `)).toBe(
    'x'.repeat(1000),
  );
});
it('retains UTF-16 length semantics at the truncation boundary', () => {
  expect(validator.sanitizeString(`${'x'.repeat(999)}😀`)).toBe(
    'x'.repeat(999) + '\ud83d',
  );
});
it.each([0, false, null, undefined, {}, []])(
  'returns null for non-string %p',
  (value: unknown) => {
    expect(validator.sanitizeString(value)).toBeNull();
  },
);
