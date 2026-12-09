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

export type UserUpdate = Partial<
  Pick<User, "login" | "full_name" | "email" | "position">
>;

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

  async updateUser(id: string, changes: UserUpdate) {
    const response = await api.put<User>(`/admin/users/${id}`, changes);
    return response.data;
  },
};
