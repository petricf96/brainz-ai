import { z } from "zod";

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email")
    .max(320, "Email is too long"),
  password: z
    .string()
    .min(1, "Password is required")
    .min(10, "Password must be at least 10 characters")
    .max(1024, "Password is too long"),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const registerSchema = z.object({
  displayName: z
    .string()
    .trim()
    .min(1, "Name is required")
    .max(120, "Name must be at most 120 characters"),
  email: z
    .string()
    .trim()
    .min(1, "Email is required")
    .email("Enter a valid email")
    .max(320, "Email is too long"),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .max(1024, "Password is too long"),
});

export type RegisterFormValues = z.infer<typeof registerSchema>;
