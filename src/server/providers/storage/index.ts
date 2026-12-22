import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { AwsClient } from 'aws4fetch';

/**
 * Private object storage (invoice PDFs, later review photos). Keys look like "invoices/2026-27/VN-2026-000001.pdf".
 * `local` writes under ./storage (gitignored) for dev; `s3` targets Cloudflare R2 (or any S3 API) in production,
 * because Vercel's filesystem is read-only.
 */
export interface StorageProvider {
  readonly name: string;
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<Uint8Array | null>;
}

const safeKey = (key: string) => {
  if (!/^[\w./-]+$/.test(key) || key.includes('..')) throw new Error(`invalid storage key: ${key}`);
  return key;
};

class LocalStorage implements StorageProvider {
  readonly name = 'local';
  constructor(private readonly root = path.join(process.cwd(), 'storage')) {}
  async put(key: string, body: Uint8Array) {
    const file = path.join(this.root, safeKey(key));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, body);
  }
  async get(key: string) {
    try {
      return new Uint8Array(await readFile(path.join(this.root, safeKey(key))));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }
}

class S3Storage implements StorageProvider {
  readonly name = 's3';
  private readonly client: AwsClient;
  private readonly base: string;
  constructor() {
    const need = (n: string) => {
      const v = process.env[n];
      if (!v) throw new Error(`${n} is not set`);
      return v;
    };
    this.client = new AwsClient({
      accessKeyId: need('S3_ACCESS_KEY_ID'),
      secretAccessKey: need('S3_SECRET_ACCESS_KEY'),
      region: process.env.S3_REGION || 'auto',
      service: 's3',
    });
    this.base = `${need('S3_ENDPOINT').replace(/\/$/, '')}/${need('S3_BUCKET')}`;
  }
  async put(key: string, body: Uint8Array, contentType: string) {
    const res = await this.client.fetch(`${this.base}/${safeKey(key)}`, {
      method: 'PUT',
      body: body as BodyInit,
      headers: { 'content-type': contentType },
    });
    if (!res.ok) throw new Error(`storage put failed: ${res.status}`);
  }
  async get(key: string) {
    const res = await this.client.fetch(`${this.base}/${safeKey(key)}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`storage get failed: ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}

/** In-memory store for tests. */
export class MemoryStorage implements StorageProvider {
  readonly name = 'memory';
  readonly files = new Map<string, Uint8Array>();
  async put(key: string, body: Uint8Array) {
    this.files.set(safeKey(key), body);
  }
  async get(key: string) {
    return this.files.get(key) ?? null;
  }
}

let instance: StorageProvider | undefined;
export function getStorage(): StorageProvider {
  instance ??= process.env.STORAGE_DRIVER === 's3' ? new S3Storage() : new LocalStorage();
  return instance;
}
export function setStorage(s: StorageProvider | undefined): void {
  instance = s;
}
