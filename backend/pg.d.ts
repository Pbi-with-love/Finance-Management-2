declare module 'pg' {
  export interface PoolClient {
    query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
    release(): void
  }

  export class Pool {
    connect(): Promise<PoolClient>
    constructor(options: {
      connectionString: string
      enableChannelBinding: boolean
      max: number
      connectionTimeoutMillis: number
      idleTimeoutMillis: number
    })
    query(text: string): Promise<{ rows: Record<string, unknown>[] }>
    on(event: 'error', handler: (error: NodeJS.ErrnoException) => void): this
    end(): Promise<void>
  }
}
