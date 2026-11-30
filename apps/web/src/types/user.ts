export type Role = "investor" | "broker" | "analyst" | "admin";

export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
}
