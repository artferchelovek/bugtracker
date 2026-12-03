import { api } from "./api.ts";

export interface User {
  id: string;
  login: string;
  full_name: string;
  email: string;
  position: string;
  role: "Tester" | "Admin" | "Developer";
  is_active: boolean;
  registered_by_login: string | null;
}

export function isAdmin(user: User | null | undefined) {
  return typeof user?.role === "string" && user.role.toLowerCase() === "admin";
}

let pendingMe: { token: string | null; promise: Promise<User> } | null = null;

export const auth = {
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
