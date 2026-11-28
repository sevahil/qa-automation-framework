import type { APIRequestContext, APIResponse } from '@playwright/test';

export type QueryParams = Record<string, string | number | boolean>;

export interface RequestOptions {
  headers?: Record<string, string>;
  params?: QueryParams;
  data?: unknown;
}

export class HttpClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly baseURL: string,
  ) {}

  get(path: string, options: RequestOptions = {}): Promise<APIResponse> {
    return this.request.get(this.url(path), this.build(options));
  }

  post(path: string, options: RequestOptions = {}): Promise<APIResponse> {
    return this.request.post(this.url(path), this.build(options));
  }

  put(path: string, options: RequestOptions = {}): Promise<APIResponse> {
    return this.request.put(this.url(path), this.build(options));
  }

  patch(path: string, options: RequestOptions = {}): Promise<APIResponse> {
    return this.request.patch(this.url(path), this.build(options));
  }

  delete(path: string, options: RequestOptions = {}): Promise<APIResponse> {
    return this.request.delete(this.url(path), this.build(options));
  }

  private url(path: string): string {
    const base = this.baseURL.replace(/\/+$/, '');
    return `${base}${path.startsWith('/') ? path : `/${path}`}`;
  }

  private build(options: RequestOptions): {
    headers: Record<string, string>;
    params?: QueryParams;
    data?: unknown;
  } {
    return {
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...(options.params ? { params: options.params } : {}),
      ...(options.data !== undefined ? { data: options.data } : {}),
    };
  }
}
