import { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  hasPendingLogout,
  restoreSession,
  retryLogoutRevocation,
} from '../store/slices/authSlice';

// Restores the persisted session once at startup so refreshes keep the profile and role.
export default function AuthBootstrap({ children }) {
  const dispatch = useDispatch();
  const initialized = useSelector((s) => s.auth.initialized);
  const requested = useRef(false);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    // A pending explicit logout is never auto-restored; retry revocation instead.
    if (hasPendingLogout()) dispatch(retryLogoutRevocation());
    if (!initialized) dispatch(restoreSession());
  }, [dispatch, initialized]);

  return children;
}
