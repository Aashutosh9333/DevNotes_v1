import { z } from "zod";

/**
 * Optional URL field that, when non-empty, must be an absolute
 * http(s) URL. Blocks javascript:/data:/protocol-relative values
 * from being stored and later rendered as hrefs.
 */
export const httpUrlField = (max = 500) =>
  z
    .string()
    .trim()
    .max(max)
    .refine(
      (value) => {
        if (value === "") return true;
        try {
          const url = new URL(value);
          return url.protocol === "http:" || url.protocol === "https:";
        } catch {
          return false;
        }
      },
      { message: "Must be a valid http(s) URL" },
    );
