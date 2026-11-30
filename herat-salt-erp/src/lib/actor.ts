import { UserRole } from "@/types/erp";

export interface StoreActor {
  id: string;
  email: string;
  name: string;
  role: UserRole;
}
