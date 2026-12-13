declare module 'pg' {
  export class Pool {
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
