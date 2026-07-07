'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../lib/firebaseClient';
import {
  resolveAdminAccess,
  type AdminAccessState,
} from '../lib/adminAccess';

const defaultState: AdminAccessState = {
  status: 'loading',
  uid: null,
  canUseTestTools: false,
  authSource: null,
};

const AdminAccessContext = createContext<AdminAccessState>(defaultState);

export function AdminAccessProvider({ children }: { children: React.ReactNode }) {
  const [access, setAccess] = useState<AdminAccessState>(defaultState);

  useEffect(() => {
    let active = true;

    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        setAccess({ status: 'unauthorized', uid: null, canUseTestTools: false, authSource: null });
        return;
      }

      setAccess({ status: 'loading', uid: user.uid });
      const resolved = await resolveAdminAccess();
      if (active) {
        setAccess(resolved);
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  return (
    <AdminAccessContext.Provider value={access}>{children}</AdminAccessContext.Provider>
  );
}

export function useAdminAccess() {
  return useContext(AdminAccessContext);
}
