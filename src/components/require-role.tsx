import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldAlert, ArrowLeft, Loader2 } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useSession } from "@/hooks/useSession";
import { useRole, roleLabel, type AppRole } from "@/hooks/useRole";

export function RequireRole({
  allowedRoles,
  children,
}: {
  allowedRoles: AppRole[];
  children: ReactNode;
}) {
  const { user, loading: sessionLoading } = useSession();
  const { data: role, isLoading: roleLoading } = useRole(user?.id, user?.email);

  if (sessionLoading || roleLoading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh] text-slate-500 gap-2 text-sm font-medium">
        <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
        Verifying permissions...
      </div>
    );
  }

  if (!role || !allowedRoles.includes(role)) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Card className="max-w-md w-full p-8 text-center space-y-4 border-rose-200 bg-white shadow-sm">
          <div className="mx-auto w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="text-xl font-bold text-slate-900">Access Denied</h2>
            <p className="text-sm text-slate-600">
              Your current role (<span className="font-semibold">{roleLabel(role)}</span>) does not have permission to access this module.
            </p>
          </div>
          <Button asChild variant="outline" className="gap-2 font-semibold">
            <Link to="/">
              <ArrowLeft className="h-4 w-4" />
              Return to Dashboard
            </Link>
          </Button>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
