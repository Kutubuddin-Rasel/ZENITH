/** Native Node 22 WebSocket speaks the installed Engine.IO/Socket.IO protocol. */
export class FixtureSocket {
  private readonly frames: string[] = [];
  private readonly listeners = new Set<() => void>();
  private constructor(
    private readonly socket: WebSocket,
    readonly namespace: string,
  ) {
    socket.addEventListener('message', (event) => {
      const frame = String(event.data);
      if (frame === '2') socket.send('3');
      this.frames.push(frame);
      this.listeners.forEach((listener) => listener());
    });
    socket.addEventListener('close', () => {
      this.frames.push('CLOSED');
      this.listeners.forEach((listener) => listener());
    });
  }
  static async open(url: string, namespace: string, token?: string) {
    const socket = new WebSocket(
      `${url.replace(/^http/, 'ws')}/socket.io/?EIO=4&transport=websocket`,
    );
    const client = new FixtureSocket(socket, namespace);
    await client.wait((frame) => frame.startsWith('0'));
    socket.send(
      `40${namespace},${JSON.stringify(token === undefined ? {} : { token })}`,
    );
    return client;
  }
  wait(predicate: (frame: string) => boolean, timeout = 3000): Promise<string> {
    return new Promise((resolve, reject) => {
      const check = () => {
        const index = this.frames.findIndex(predicate);
        if (index >= 0) {
          const [frame] = this.frames.splice(index, 1);
          cleanup();
          resolve(frame);
        }
      };
      const timer = setTimeout(() => {
        cleanup();
        reject(new Error(`Socket protocol timeout: ${this.namespace}`));
      }, timeout);
      const cleanup = () => {
        clearTimeout(timer);
        this.listeners.delete(check);
      };
      this.listeners.add(check);
      check();
    });
  }
  admission(): Promise<string> {
    return this.wait(
      (frame) =>
        frame.startsWith(`40${this.namespace},`) ||
        frame.startsWith(`44${this.namespace},`) ||
        frame === 'CLOSED',
    );
  }
  event(name: string, payload: unknown): void {
    this.socket.send(`42${this.namespace},${JSON.stringify([name, payload])}`);
  }
  received(name: string): Promise<string> {
    return this.wait((frame) =>
      frame.startsWith(`42${this.namespace},["${name}"`),
    );
  }
  rejected(): Promise<string> {
    return this.wait(
      (frame) => frame === 'CLOSED' || frame.startsWith(`41${this.namespace}`),
    );
  }
  close(): void {
    this.socket.close();
  }
}
