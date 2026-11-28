import { z } from 'zod';

export const AuthResponseSchema = z.object({
  token: z.string().min(1),
});

export type AuthResponse = z.infer<typeof AuthResponseSchema>;
