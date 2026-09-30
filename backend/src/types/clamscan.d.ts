// Promise API/options consumed by ZENITH, checked against installed clamscan.
declare module 'clamscan' {
  class NodeClam {
    init(options?: NodeClam.Options): Promise<NodeClam>;
    isInfected(file: string): Promise<NodeClam.ScanResult>;
  }
  namespace NodeClam {
    interface Options {
      removeInfected?: boolean;
      quarantineInfected?: false | string;
      scanLog?: string | null;
      debugMode?: boolean;
      clamdscan?: {
        host?: string;
        port?: number;
        timeout?: number;
        localFallback?: boolean;
        active?: boolean;
      };
      preference?: 'clamdscan' | 'clamscan';
    }
    interface ScanResult {
      file: string;
      isInfected: boolean | null;
      viruses: string[];
    }
  }
  export = NodeClam;
}
