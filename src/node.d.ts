// Just the Node APIs src/worker.ts uses: the plugin ships no node_modules for @types/node.
declare const process: { env: Record<string, string | undefined> }

declare module 'node:child_process' {
  interface ChildProcess {
    on(event: 'error', listener: (e: Error) => void): this
    unref(): void
  }
  export function spawn(file: string, args: string[], options: { detached?: boolean; stdio?: 'ignore'; windowsHide?: boolean }): ChildProcess
  export function execFile(
    file: string,
    args: string[],
    options: { timeout?: number; windowsHide?: boolean },
    callback: (error: Error | null, stdout: string) => void
  ): ChildProcess
}

declare module 'node:fs/promises' {
  interface FileHandle {
    stat(): Promise<{ size: number }>
    read(buffer: Uint8Array, offset: number, length: number, position: number): Promise<{ bytesRead: number }>
    close(): Promise<void>
  }
  export function open(path: string, flags: string): Promise<FileHandle>
}
