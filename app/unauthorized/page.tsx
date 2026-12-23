"use client"

import { signOut } from "next-auth/react"
import { Button } from "@317/ui-common/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@317/ui-common/components/ui/empty"
import { ShieldX } from "lucide-react"

export default function UnauthorizedPage() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ShieldX />
          </EmptyMedia>
          <EmptyTitle>You can&apos;t use this account</EmptyTitle>
          <EmptyDescription>
            The cadet portal only works with a squadron account, one ending @317atc.co.uk.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={() => signOut({ callbackUrl: "/login" })}>
            Sign out and try again
          </Button>
        </EmptyContent>
      </Empty>
    </div>
  )
}
