import { cn } from "@/lib/utils";

export default function Logo({ className, alt = "PropHunta", ...props }: React.ImgHTMLAttributes<HTMLImageElement>) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src="/prophunta-logo.png"
      alt={alt}
      className={cn("h-10 w-10 rounded-md object-cover", className)}
      {...props}
    />
  );
}
