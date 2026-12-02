'use client';

import type { ReactNode } from 'react';
import { PageHeader as UiPageHeader } from '@/components/ui/PageHeader';

/** @deprecated Old pages only. Use components/ui/PageHeader. Removed when the last old page is rebuilt. */
export function PageHeader({
  title,
  subtitle,
  back,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  back?: string;
  actions?: ReactNode;
  stamp?: boolean;
  className?: string;
}) {
  return <UiPageHeader title={title} description={subtitle} back={back} actions={actions} className={className ?? 'mb-6'} />;
}
