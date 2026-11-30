import { initials } from "@/lib/inbox-view";
import { cn } from "@/lib/utils";

export function PortalAvatar({
  id,
  name,
  email,
  avatarPath,
  imageUrl = null,
  className,
}: {
  id: string;
  name: string;
  email: string;
  avatarPath: string | null;
  imageUrl?: string | null;
  className?: string;
}) {
  const src = avatarPath ? `/files/avatars/${id}?v=${encodeURIComponent(avatarPath)}` : imageUrl;
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={src}
        alt=""
        className={cn("size-8 rounded-full object-cover", className)}
      />
    );
  }
  return (
    <span className={cn("flex size-8 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary", className)}>
      {initials(name, email)}
    </span>
  );
}
