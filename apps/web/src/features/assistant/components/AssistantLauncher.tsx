import { Link, useLocation } from "react-router";
import { MessageCircle } from "lucide-react";
import { Can } from "@/features/auth/permissions";

export function AssistantLauncher() {
  const location = useLocation();
  if (location.pathname === "/assistant") return null;
  return (
    <Can permission="assistant">
      <Link
        to="/assistant"
        aria-label="Open assistant"
        className="fixed end-4 bottom-24 z-40 flex size-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:bottom-6"
      >
        <MessageCircle className="size-5" aria-hidden />
      </Link>
    </Can>
  );
}
