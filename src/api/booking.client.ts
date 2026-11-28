import type { APIRequestContext, APIResponse } from '@playwright/test';
import { HttpClient, type QueryParams } from './http-client';
import { AuthResponseSchema } from './models/auth';
import {
  CreateBookingResponseSchema,
  type Booking,
  type CreateBookingResponse,
} from './models/booking';

export interface BookingAuth {
  username: string;
  password: string;
}

export class BookingClient {
  private readonly http: HttpClient;

  constructor(
    request: APIRequestContext,
    baseURL: string,
    private readonly credentials?: BookingAuth,
  ) {
    this.http = new HttpClient(request, baseURL);
  }

  authRaw(username: string, password: string): Promise<APIResponse> {
    return this.http.post('/auth', { data: { username, password } });
  }

  async auth(username?: string, password?: string): Promise<string> {
    const user = username ?? this.credentials?.username;
    const pass = password ?? this.credentials?.password;
    if (user === undefined || pass === undefined) {
      throw new Error('BookingClient.auth requires credentials');
    }
    const response = await this.authRaw(user, pass);
    if (!response.ok()) {
      throw new Error(`POST /auth failed with status ${response.status()}`);
    }
    const parsed = AuthResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error(`POST /auth returned no token: ${parsed.error.message}`);
    }
    return parsed.data.token;
  }

  ping(): Promise<APIResponse> {
    return this.http.get('/ping');
  }

  createRaw(body: unknown): Promise<APIResponse> {
    return this.http.post('/booking', { data: body });
  }

  async create(booking: Booking): Promise<{ id: number; body: CreateBookingResponse }> {
    const response = await this.createRaw(booking);
    if (!response.ok()) {
      throw new Error(`POST /booking failed with status ${response.status()}`);
    }
    const body = CreateBookingResponseSchema.parse(await response.json());
    return { id: body.bookingid, body };
  }

  get(id: number): Promise<APIResponse> {
    return this.http.get(`/booking/${id}`);
  }

  list(query?: QueryParams): Promise<APIResponse> {
    return this.http.get('/booking', query ? { params: query } : {});
  }

  update(id: number, booking: Booking, token: string): Promise<APIResponse> {
    return this.http.put(`/booking/${id}`, {
      headers: BookingClient.tokenHeader(token),
      data: booking,
    });
  }

  patch(id: number, partial: Partial<Booking>, token: string): Promise<APIResponse> {
    return this.http.patch(`/booking/${id}`, {
      headers: BookingClient.tokenHeader(token),
      data: partial,
    });
  }

  remove(id: number, token: string): Promise<APIResponse> {
    return this.http.delete(`/booking/${id}`, {
      headers: BookingClient.tokenHeader(token),
    });
  }

  private static tokenHeader(token: string): Record<string, string> {
    return { Cookie: `token=${token}` };
  }
}
