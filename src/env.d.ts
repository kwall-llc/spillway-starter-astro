/// <reference types="astro/client" />
/// <reference types="@spillway-cms/astro/client" />

declare namespace App {
  interface Locals {
    /** The member signed in on this request (src/middleware.ts, README.md Members), or null. */
    member?: import('@spillway-cms/client/members').MemberSession | null;
  }
}
