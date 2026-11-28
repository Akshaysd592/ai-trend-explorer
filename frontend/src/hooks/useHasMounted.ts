import { useEffect, useState } from 'react';

/**
 * Returns `true` only after the component has mounted on the client.
 * Use this to suppress server-side-rendered output that depends on
 * localStorage / Redux auth state, preventing hydration mismatches.
 */
export function useHasMounted(): boolean {
  const [hasMounted, setHasMounted] = useState(false);
  useEffect(() => {
    setHasMounted(true);
  }, []);
  return hasMounted;
}
