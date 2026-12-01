import { UserRole } from "@/types/erp";

export interface DemoUser {
  id: string;
  fullName: string;
  role: UserRole;
  preferredLang: "en" | "fa" | "ps";
}

export const DEMO_USERS: Record<string, DemoUser> = {
  "owner@heratsalt.af": {
    id: "usr-01",
    fullName: "Abdul Hameed Faizi",
    role: "MINE_OWNER",
    preferredLang: "fa",
  },
  "ops@heratsalt.af": {
    id: "usr-02",
    fullName: "Eng. Ahmadullah Noori",
    role: "SITE_OPS_MANAGER",
    preferredLang: "fa",
  },
  "kanta@heratsalt.af": {
    id: "usr-03",
    fullName: "Fardin Ahmadi",
    role: "WEIGHBRIDGE_CLERK",
    preferredLang: "fa",
  },
  "warehouse@heratsalt.af": {
    id: "usr-04",
    fullName: "Eng. Jawid Sadat",
    role: "WAREHOUSE_OFFICER",
    preferredLang: "fa",
  },
  "finance@heratsalt.af": {
    id: "usr-05",
    fullName: "Mirwais Sultani",
    role: "FINANCE_OFFICER",
    preferredLang: "en",
  },
  "hse@heratsalt.af": {
    id: "usr-06",
    fullName: "Dr. Zabiullah Rahimi",
    role: "HSE_COMPLIANCE_OFFICER",
    preferredLang: "ps",
  },
};
