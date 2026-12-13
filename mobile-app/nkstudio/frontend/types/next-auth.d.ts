import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface User {
    studioId?: string;
    slug?: string;
    planType?: string;
  }
  interface Session {
    user: {
      id: string;
      studioId: string;
      slug: string;
      planType: string;
    } & DefaultSession["user"];
  }
}
