import { z } from "zod";

const optionalText = (max: number) =>
  z.preprocess(
    (value) => value === "" ? null : value,
    z.string().trim().max(max).nullable().optional(),
  );

const addressFields = z.object({
  label: z.string().trim().min(2).max(80),
  contactName: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(
    /^(?:\+91[- ]?)?[6-9]\d{9}$/,
    "Enter a valid Indian mobile number.",
  ),
  email: z.preprocess(
    (value) => value === "" ? null : value,
    z.string().trim().email().max(254).nullable().optional(),
  ),
  line1: z.string().trim().min(3).max(200),
  line2: optionalText(200),
  landmark: optionalText(120),
  city: z.string().trim().min(2).max(100),
  state: z.string().trim().min(2).max(100),
  pincode: z.string().trim().regex(
    /^\d{6}$/,
    "PIN code must contain exactly 6 digits.",
  ),
  gstin: z.preprocess(
    (value) => value === "" ? null : value,
    z.string().trim().toUpperCase()
      .regex(
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
        "Enter a valid GSTIN.",
      )
      .nullable()
      .optional(),
  ),
  shiprocketPickupLocation: optionalText(80),
});

export const createPickupAddressSchema = addressFields.extend({
  isDefault: z.boolean().optional().default(false),
  isActive: z.boolean().optional().default(true),
});

export const updatePickupAddressSchema = addressFields.partial().extend({
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  "Provide at least one field to update.",
);
