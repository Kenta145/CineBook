import { cn } from "../cn";

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("rounded-md bg-muted motion-safe:animate-pulse", className)} />
);
