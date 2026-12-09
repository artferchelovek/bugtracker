import { api } from "./api.ts";
import type { User } from "./auth.ts";

export const roleLabels: Record<User["role"], string> = {
  Tester: "Тестировщик",
  Developer: "Разработчик",
  Admin: "Администратор",
};

export interface ICreateUserForm {
  full_name: string;
  login: string;
  password: string;
  role: Exclude<User["role"], "Admin">;
}

export const admin = {
  getUsers: async () => {
    return await api.get<User[]>("/admin/users");
  },

  createUser: async (data: ICreateUserForm) => {
    return await api.post<User>("/admin/users", data);
  },

  async inviteUser(email: string, role: User["role"]) {
    await api.post("/admin/invitations", { email, role });
  },

  async updatePosition(id: string, position: string) {
    const response = await api.put<User>(`/admin/users/${id}`, { position });
    return response.data;
  },
};
