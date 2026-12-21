import { memo } from 'react';

interface WorkspaceSkeletonProps {
  variant?: 'page' | 'workspace';
}

export const WorkspaceSkeleton = memo(function WorkspaceSkeleton({
  variant = 'page',
}: WorkspaceSkeletonProps) {
  if (variant === 'workspace') {
    return (
      <div className="workspace-skeleton" aria-busy="true" aria-label="Loading workspace">
        <div className="workspace-skeleton-main">
          <div className="workspace-skeleton-tabs">
            <span className="skeleton-surface skeleton-pill h-9 w-28" />
            <span className="skeleton-surface skeleton-pill h-9 w-24" />
          </div>
          <div className="workspace-skeleton-card">
            <span className="skeleton-surface skeleton-line h-5 w-4/5" />
            <span className="skeleton-surface skeleton-line h-5 w-3/5" />
            <div className="mt-4 flex flex-col gap-3">
              <span className="skeleton-surface skeleton-line h-12 w-full rounded-xl" />
              <span className="skeleton-surface skeleton-line h-12 w-full rounded-xl" />
              <span className="skeleton-surface skeleton-line h-12 w-full rounded-xl" />
              <span className="skeleton-surface skeleton-line h-12 w-full rounded-xl" />
            </div>
          </div>
        </div>
        <div className="workspace-skeleton-side">
          <span className="skeleton-surface skeleton-line h-4 w-3/4" />
          <span className="skeleton-surface skeleton-line h-9 w-full rounded-lg" />
          <span className="skeleton-surface skeleton-line h-14 w-full rounded-xl" />
          <span className="skeleton-surface skeleton-line h-14 w-full rounded-xl" />
          <span className="skeleton-surface skeleton-line h-14 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="page-skeleton" aria-busy="true" aria-label="Loading page">
      <div className="page-skeleton-inner">
        <span className="skeleton-surface skeleton-line h-14 w-64 max-w-full rounded-xl" />
        <span className="skeleton-surface skeleton-line h-5 w-96 max-w-full" />
        <span className="skeleton-surface skeleton-line h-12 w-48 rounded-lg" />
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <span className="skeleton-surface h-40 w-full rounded-xl" />
          <span className="skeleton-surface h-40 w-full rounded-xl" />
          <span className="skeleton-surface h-40 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
});
