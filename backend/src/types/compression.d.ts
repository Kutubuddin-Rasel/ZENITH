// CommonJS callable export and attached filter in installed compression.
declare module 'compression' {
  import { Request, RequestHandler, Response } from 'express';
  function compression(): RequestHandler;
  namespace compression {
    function filter(req: Request, res: Response): boolean;
  }
  export = compression;
}
