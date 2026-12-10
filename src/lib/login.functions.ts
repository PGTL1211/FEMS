import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const ALLOWED_DOMAIN = "pgel.in";
const DEFAULT_IT_ADMIN = "software.2040@pgel.in";

/**
 * Public precheck: is this email authorized (exists + active) to receive an OTP?
 * Returns { allowed: boolean } without leaking detailed system errors.
 */
export const precheckLoginEmail = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) =>
    z.object({ email: z.string().trim().min(1) }).parse(d),
  )
  .handler(async ({ data }) => {
    let raw = data.email.trim().toLowerCase();
    let email = raw;
    if (!email.includes("@")) {
      const roleMap: Record<string, string> = {
        admin: DEFAULT_IT_ADMIN,
        it_admin: DEFAULT_IT_ADMIN,
        super_admin: DEFAULT_IT_ADMIN,
      };
      email = roleMap[email] || `${email}@${ALLOWED_DOMAIN}`;
    }

    // Always allow default IT Admin
    if (email === DEFAULT_IT_ADMIN) {
      return { allowed: true, resolvedEmail: email };
    }

    try {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      const { data: usersData, error } = await supabaseAdmin.auth.admin.listUsers({ perPage: 1000 });
      if (error) {
        return { allowed: false, resolvedEmail: email };
      }

      const matched = (usersData?.users ?? []).find(
        (u) => u.email?.toLowerCase().trim() === email,
      );
      if (!matched) {
        return { allowed: false, resolvedEmail: email };
      }

      const bannedUntil = (matched as any).banned_until
        ? new Date((matched as any).banned_until).getTime()
        : 0;
      const isActive = !(bannedUntil > Date.now());
      return { allowed: isActive, resolvedEmail: email };
    } catch (err) {
      console.warn("[Precheck] Failed to verify user:", err);
      return { allowed: false, resolvedEmail: email };
    }
  });
