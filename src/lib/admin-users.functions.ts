import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const roleEnum = z.enum(["it_admin", "hod", "operator"]);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data, error } = await ctx.supabase.rpc("has_role", {
    _user_id: ctx.userId,
    _role: "it_admin",
  });
  if (error) throw new Error("Authorization failed");
  if (!data) throw new Error("Forbidden: IT Admin only");
}

export const listAdminUsers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [usersRes, profilesRes, rolesRes] = await Promise.all([
      supabaseAdmin.auth.admin.listUsers({ perPage: 1000 }),
      supabaseAdmin.from("profiles").select("id, full_name, email, created_at"),
      supabaseAdmin.from("user_roles").select("user_id, role"),
    ]);
    if (usersRes.error) throw new Error(usersRes.error.message);
    if (rolesRes.error) throw new Error(rolesRes.error.message);

    const profileMap = new Map<string, { full_name: string | null; email: string | null; created_at: string }>();
    (profilesRes.data ?? []).forEach((p) => {
      profileMap.set(p.id, p);
    });

    const roleMap = new Map<string, string>();
    (rolesRes.data ?? []).forEach((r) => {
      const cur = roleMap.get(r.user_id);
      const pri = (x: string) => (x === "it_admin" ? 1 : x === "hod" ? 2 : 3);
      if (!cur || pri(r.role) < pri(cur)) roleMap.set(r.user_id, r.role);
    });

    return (usersRes.data?.users ?? [])
      .map((u) => {
        const prof = profileMap.get(u.id);
        const bannedUntil = (u as any).banned_until ? new Date((u as any).banned_until).getTime() : 0;
        const isBanned = bannedUntil > Date.now();
        return {
          id: u.id,
          full_name: prof?.full_name ?? (u.user_metadata?.full_name as string | undefined) ?? u.email ?? null,
          email: u.email ?? prof?.email ?? null,
          active: !isBanned,
          created_at: prof?.created_at ?? u.created_at,
          role: roleMap.get(u.id) ?? null,
        };
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  });

export const createAdminUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      email: z.string().trim().toLowerCase().email(),
      full_name: z.string().trim().min(1).max(120),
      role: roleEnum,
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      email_confirm: true,
      user_metadata: { full_name: data.full_name },
    });
    if (error) throw new Error(error.message);
    const uid = created.user!.id;
    // handle_new_user trigger creates profile + a default role. Overwrite role.
    const { error: delErr } = await supabaseAdmin.from("user_roles").delete().eq("user_id", uid);
    if (delErr) throw new Error(delErr.message);
    const { error: insErr } = await supabaseAdmin.from("user_roles").insert({ user_id: uid, role: data.role });
    if (insErr) throw new Error(insErr.message);
    await supabaseAdmin.from("profiles").upsert({ id: uid, full_name: data.full_name, email: data.email });
    return { id: uid };
  });

export const updateAdminUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) =>
    z.object({
      id: z.string().uuid(),
      full_name: z.string().trim().min(1).max(120).optional(),
      role: roleEnum.optional(),
      active: z.boolean().optional(),
    }).parse(d),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.full_name !== undefined || data.active !== undefined) {
      const authPatch: { user_metadata?: { full_name: string }; ban_duration?: string } = {};
      if (data.full_name !== undefined) {
        authPatch.user_metadata = { full_name: data.full_name };
        await supabaseAdmin.from("profiles").update({ full_name: data.full_name }).eq("id", data.id);
      }
      if (data.active !== undefined) {
        authPatch.ban_duration = data.active ? "none" : "876000h";
      }
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.id, authPatch);
      if (error) throw new Error(error.message);
    }
    if (data.role !== undefined) {
      await supabaseAdmin.from("user_roles").delete().eq("user_id", data.id);
      const { error } = await supabaseAdmin.from("user_roles").insert({ user_id: data.id, role: data.role });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  });

export const deleteAdminUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.id === context.userId) throw new Error("You cannot delete your own account");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
