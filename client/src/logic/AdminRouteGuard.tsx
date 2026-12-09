import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "./authContext.ts";
import { isAdmin } from "./auth.ts";

const publicAccountPaths = new Set([
  "/registration",
  "/forgot-password",
  "/reset-password",
]);

export default function AdminRouteGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname } = useLocation();

  if (loading) return null;

  if (
    isAdmin(user) &&
    pathname !== "/admin" &&
    !publicAccountPaths.has(pathname.replace(/\/$/, ""))
  ) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
