import { UserRole } from "@/types/erp";

/** Shared demo password is `herat2026`. The hash is scrypt, not a sentinel. */
export const DEMO_PASSWORD_HASH =
  "scrypt:c36b7970d65c5dc641e4649e2d58b789:2dbdf04b7c71df147548f7eabbde404c928a284f5cc114459aabf5e8f0b4c2998d145d81c6add8a93578c43c1bc7e9f52071f16fa770b2dbfa58fdc37f458df5";

export interface DemoUser {
  id: string;
  fullName: string;
  role: UserRole;
  preferredLang: "en" | "fa" | "ps";
}

export const DEMO_USERS: Record<string, DemoUser> = {
  "owner@heratsalt.af": {
    id: "usr-01",
    fullName: "Haji Abdul Rahim (MD)",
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
