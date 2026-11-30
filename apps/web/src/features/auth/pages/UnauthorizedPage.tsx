import { Link } from "react-router";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";

export function UnauthorizedPage() {
  return (
    <div className="mx-auto w-full px-4 py-8 sm:px-6 lg:px-8">
      <div className="rounded-xl border bg-white p-6">
        <div className="flex flex-col items-center py-16 text-center">
          <LockKeyhole className="size-6 text-primary" aria-hidden />
          <h1 className="mt-3 text-xl font-semibold">You do not have access</h1>
          <p className="mt-1 max-w-md text-sm text-muted-foreground">
            Your role does not include permission for this area.
          </p>
          <Button asChild variant="outline" className="mt-6 h-11 rounded-lg">
            <Link to="/overview">Back to overview</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
