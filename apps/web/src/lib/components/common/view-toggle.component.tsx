'use client';

import * as React from 'react';
import { Tabs } from '@/lib/ui/tabs.ui';

export function ViewToggle({
  mode,
  onChange,
}: {
  mode: 'list' | 'map';
  onChange: (mode: 'list' | 'map') => void;
}) {
  return (
    <Tabs
      value={mode}
      onValueChange={(v) => onChange(v as 'list' | 'map')}
      tabs={[
        { value: 'list', label: 'List view' },
        { value: 'map', label: 'Map view' },
      ]}
    />
  );
}
