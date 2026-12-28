import "next-auth"

declare module "next-auth" {
  interface Session {
    id_token?: string
    error?: string
  }
  interface User {
    /** Set by the demo's named sign-in only (lib/demo-api.ts). */
    demo_token?: string
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    id_token?: string
    refresh_token?: string
    expires_at?: number
    error?: string
  }
}
