// Validation rules for accounts, shared by the server (authoritative) and the client (instant feedback).
import { z } from 'zod';

export const USERNAME_PATTERN = /^[A-Za-z0-9_.-]+$/;
export const PASSWORD_MIN = 8;
/** bcrypt only uses the first 72 bytes of a password, so longer ones are rejected rather than truncated. */
export const PASSWORD_MAX_BYTES = 72;

export const usernameSchema = z
  .string()
  .trim()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(USERNAME_PATTERN, 'Username may contain only letters, digits, dot, dash and underscore');

export const emailSchema = z
  .string()
  .trim()
  .max(254, 'E-mail is too long')
  .email('Enter a valid e-mail address');

export const passwordSchema = z
  .string()
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters`)
  .refine(
    (p) => new TextEncoder().encode(p).length <= PASSWORD_MAX_BYTES,
    'Password is too long (max 72 bytes)',
  );

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  /** Username or e-mail address. */
  login: z.string().trim().min(1, 'Enter your username or e-mail').max(254),
  password: z.string().min(1, 'Enter your password').max(1024),
});
export type LoginInput = z.infer<typeof loginSchema>;

const currentPassword = z.string().min(1, 'Enter your current password').max(1024);

export const changeUsernameSchema = z.object({ username: usernameSchema, currentPassword });
export const changeEmailSchema = z.object({ email: emailSchema, currentPassword });
export const changePasswordSchema = z.object({ currentPassword, newPassword: passwordSchema });

/** The user as the API returns it. Never contains the password hash. */
export interface PublicUser {
  id: number;
  username: string;
  email: string;
  emailVerified: boolean;
  createdAt: string;
  /** URL of the uploaded profile picture (served only to its owner), or null. */
  avatarUrl: string | null;
}

/** Error body of every failed API call. `fields` holds per-field validation messages. */
export interface ApiError {
  error: string;
  code?: string;
  fields?: Record<string, string>;
}

const tokenSchema = z.string().min(10, 'Missing or invalid link').max(100, 'Missing or invalid link');

export const verifyEmailSchema = z.object({ token: tokenSchema });
export const resendVerificationSchema = z.object({
  login: z.string().trim().min(1, 'Enter your username or e-mail').max(254),
});
export const forgotPasswordSchema = z.object({ email: emailSchema });
export const resetPasswordSchema = z.object({ token: tokenSchema, password: passwordSchema });
