import { cn } from '@/lib/utils';

/** App mark + name. The name hides when compact. */
export function Logo({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent font-pixel text-base text-accent-fg" aria-hidden="true">
        L
      </span>
      {!compact && <span className="text-title-sm text-fg">Life OS</span>}
    </span>
  );
}
