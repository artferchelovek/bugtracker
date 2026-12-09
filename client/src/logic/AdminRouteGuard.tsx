import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router";
import { useAuth } from "./authContext.ts";
import { isAdmin } from "./auth.ts";

const publicAccountPaths = new Set([
  "/registration",
  "/forgot-password",
  "/reset-password",
  "/profile",
]);

export default function AdminRouteGuard({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const { pathname, search } = useLocation();

  if (loading) return null;

  const githubResult = new URLSearchParams(search).get("github_link");
  if (user && githubResult && pathname.replace(/\/$/, "") !== "/profile") {
    return (
      <Navigate
        to={{
          pathname: "/profile",
          search: new URLSearchParams({ github_link: githubResult }).toString(),
        }}
        replace
      />
    );
  }

  if (
    isAdmin(user) &&
    pathname !== "/admin" &&
    !publicAccountPaths.has(pathname.replace(/\/$/, ""))
  ) {
    return <Navigate to="/admin" replace />;
  }

  return children;
}
