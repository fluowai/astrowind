// eslint-disable-next-line @typescript-eslint/triple-slash-reference
/// <reference path="../.astro/types.d.ts" />
/// <reference types="astro/client" />
/// <reference types="vite/client" />
/// <reference types="../vendor/integration/types.d.ts" />

declare namespace App {
  interface Locals {
    requestId: string;
    user: {
      id: string;
      email: string;
      name: string;
    } | null;
    workspace: {
      id: string;
      name: string;
      slug: string;
      planId: string;
      billingStatus: string;
    } | null;
    role: 'owner' | 'admin' | 'member' | null;
    sessionId: string | null;
    csrfToken: string | null;
    customDomainPageSlug: string | null;
  }
}
