import Image from "next/image";
import { cn } from "@/lib/utils";

type Props = {
  image?: string | null;
  initials: string;
  size?: number;
  className?: string;
  alt?: string;
};

/**
 * Round avatar. If `image` is present, renders it. Otherwise shows the
 * initials over the Slotly blue brand gradient with a warm logo accent.
 */
export function Avatar({
  image,
  initials,
  size = 40,
  className,
  alt = "",
}: Props) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-full bg-gradient-to-br from-[#5B8CFF] via-[#315CF6] to-[#1D4ED8] text-white shadow-sm",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {image ? (
        <Image
          src={image}
          alt={alt}
          fill
          sizes={`${size}px`}
          className="object-cover"
          unoptimized
        />
      ) : (
        <div
          className="grid h-full w-full place-items-center font-semibold"
          style={{ fontSize: Math.round(size * 0.4) }}
        >
          {initials}
        </div>
      )}
    </div>
  );
}
