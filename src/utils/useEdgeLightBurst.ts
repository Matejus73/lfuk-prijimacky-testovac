import { useCallback, useState } from 'react';

export function useEdgeLightBurst() {
  const [burstKey, setBurstKey] = useState(0);
  const triggerBurst = useCallback(() => {
    setBurstKey((prev) => prev + 1);
  }, []);
  return { burstKey, triggerBurst };
}
