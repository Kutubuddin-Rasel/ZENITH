import { BadRequestException } from '@nestjs/common';

// Node 22 loads the installed ESM detector without TypeScript rewriting import().
const detector = process.getBuiltinModule('module').createRequire(__filename)(
  'file-type',
) as typeof import('file-type');

/** A signature is only evidence for the policy validator, never acceptance. */
export async function detectFileContent(
  bytes: Buffer,
): Promise<string | undefined> {
  try {
    return (await detector.fileTypeFromBuffer(bytes))?.mime;
  } catch {
    throw new BadRequestException('File content rejected');
  }
}
