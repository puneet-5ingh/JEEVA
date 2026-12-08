import { z } from "zod";

export const pincode = z.string().regex(/^[1-9][0-9]{5}$/, "Enter a valid 6-digit PIN code");
export const indianMobile = z.string().regex(/^[6-9][0-9]{9}$/, "Enter a valid 10-digit mobile number");
export const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const email = z.string().trim().toLowerCase().email().max(254);
export const password = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(128)
  .refine((v) => /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v), "Mix upper, lower case and a digit");
