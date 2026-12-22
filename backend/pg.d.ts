declare module 'pg' {
  export interface PoolClient {
    on(event: 'error', handler: (error: NodeJS.ErrnoException) => void): this
    query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
    release(destroy?: boolean): void
  }

  export class Pool {
    on(event: 'connect', handler: (client: PoolClient) => void): this
    connect(): Promise<PoolClient>
    constructor(options: {
      connectionString: string
      enableChannelBinding: boolean
      max: number
      connectionTimeoutMillis: number
      idleTimeoutMillis: number
    })
    query(text: string, params?: unknown[]): Promise<{ rows: Record<string, unknown>[] }>
    on(event: 'error', handler: (error: NodeJS.ErrnoException) => void): this
    end(): Promise<void>
  }
}
