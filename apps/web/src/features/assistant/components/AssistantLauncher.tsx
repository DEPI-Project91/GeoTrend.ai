import { MessageCircle } from "lucide-react";

export function AssistantLauncher() {
  return (
    <a
      href="https://wa.me/201557776480"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Contact us on WhatsApp"
      className="fixed end-4 bottom-24 z-40 flex size-12 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:bottom-6"
    >
      <MessageCircle className="size-5" aria-hidden />
    </a>
  );
}
