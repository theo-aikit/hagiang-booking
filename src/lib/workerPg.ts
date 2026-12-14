import pg from 'pg'

/**
 * `pg` for Cloudflare Workers. A Worker may not use a socket opened by another request, but Payload
 * keeps one pool for the life of the isolate. This pool never keeps a connection: every checkout
 * opens a fresh client and `release()` closes it, inside the same request. Hyperdrive does the real
 * pooling next to the database, so opening a client is cheap.
 *
 * It extends `pg.Pool` so drizzle's `instanceof Pool` check still sends transactions to `connect()`.
 */
class PerRequestPool extends pg.Pool {
  private readonly clientConfig: pg.PoolConfig

  constructor(config: pg.PoolConfig = {}) {
    super(config)
    this.clientConfig = config
  }

  override async connect(): Promise<pg.PoolClient> {
    const client = new pg.Client(this.clientConfig) as pg.Client & { release?: (err?: unknown) => void }
    // A socket error after the request ended must not surface as an unhandled rejection.
    client.on('error', () => {})
    await client.connect()
    client.release = () => {
      void client.end().catch(() => {})
    }
    return client as unknown as pg.PoolClient
  }

  // @ts-expect-error same as connect(): only the promise form is used.
  override async query(...args: Parameters<pg.Pool['query']>) {
    const client = await this.connect()
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return await (client.query as any)(...args)
    } finally {
      client.release()
    }
  }

  override async end(): Promise<void> {}
}

export const workerPg = { ...pg, Pool: PerRequestPool } as unknown as typeof pg
