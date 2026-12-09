import { api } from "./api.ts";

export interface User {
  id: string;
  login: string;
  github_login?: string | null;
  full_name: string;
  email: string;
  position: string;
  role: "Tester" | "Admin" | "Developer";
  is_active: boolean;
  registered_by_login: string | null;
}

interface RegistrationInput {
  token: string;
  first_name: string;
  last_name: string;
  login: string;
  position: string;
  password: string;
}

export function isAdmin(user: User | null | undefined) {
  return typeof user?.role === "string" && user.role.toLowerCase() === "admin";
}

let pendingMe: { token: string | null; promise: Promise<User> } | null = null;

export const auth = {
  async completeRegistration(input: RegistrationInput) {
    await api.post("/auth/complete-registration", input);
  },
  async forgotPassword(email: string) {
    await api.post("/auth/forgot-password", { email });
  },
  async resetPassword(token: string, password: string) {
    await api.post("/auth/reset-password", { token, password });
  },
  login: async (login: string, password: string) => {
    const response = await api.post<{ token: string }>("/auth/login", {
      login,
      password,
    });
    localStorage.setItem("accessToken", response.data.token);
  },
  me: () => {
    const token = localStorage.getItem("accessToken");

    if (pendingMe?.token === token) {
      return pendingMe.promise;
    }

    const promise = api
      .get<User>("/auth/me")
      .then((response) => {
        const user = response.data;
        if (typeof user.role !== "string") {
          throw new Error("Ответ /auth/me не содержит роль пользователя");
        }

        return user;
      });
    pendingMe = { token, promise };
    void promise.then(
      () => {
        if (pendingMe?.promise === promise) pendingMe = null;
      },
      () => {
        if (pendingMe?.promise === promise) pendingMe = null;
      },
    );

    return promise;
  },

  logout: () => {
    localStorage.removeItem("accessToken");
  },
};
