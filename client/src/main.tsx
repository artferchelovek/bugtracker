import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import "./styles/material-typography.css";
import { BrowserRouter, Route, Routes } from "react-router";
import MainPage from "./Pages/MainPage/MainPage.tsx";
import ProtectedRoute from "./logic/ProtectedRoute.tsx";
import AuthPage from "./Pages/AuthPage/AuthPage.tsx";
import ForgotPasswordPage from "./Pages/AuthPage/ForgotPasswordPage.tsx";
import RegistrationPage from "./Pages/AuthPage/RegistrationPage.tsx";
import ResetPasswordPage from "./Pages/AuthPage/ResetPasswordPage.tsx";
import TestPage from "./Pages/TestPage/TestPage.tsx";
import TicketsPage from "./Pages/TicketsPage/TicketsPage.tsx";
import AuthProvider from "./logic/AuthProvider.tsx";
import AdminRouteGuard from "./logic/AdminRouteGuard.tsx";
import AdminPage from "./Pages/AdminPage/AdminPage.tsx";
import CreateTicketPage from "./Pages/CreateTicketPage/CreateTicketPage.tsx";
import TicketDetailsPage from "./Pages/TicketDetailsPage/TicketDetailsPage.tsx";
import ProfilePage from "./Pages/ProfilePage/ProfilePage.tsx";
import GitHubPullRequestsPage from "./Pages/GitHubPullRequestsPage/GitHubPullRequestsPage.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <AdminRouteGuard>
          <Routes>
            <Route path={"/login"} element={<AuthPage />} />
            <Route path="/registration" element={<RegistrationPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path={"/test"} element={<TestPage />} />

            <Route element={<ProtectedRoute />}>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/github/pull-requests" element={<GitHubPullRequestsPage />} />
              <Route path={"/"} element={<MainPage />} />
              <Route path={"/tickets"}>
                <Route index element={<TicketsPage />} />
                <Route path={"add"} element={<CreateTicketPage />} />
                <Route
                  path=":projectId/:ticketId"
                  element={<TicketDetailsPage />}
                />
              </Route>
            </Route>
            <Route element={<ProtectedRoute adminOnly />}>
              <Route path={"/admin"} element={<AdminPage />} />
            </Route>
          </Routes>
        </AdminRouteGuard>
      </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
