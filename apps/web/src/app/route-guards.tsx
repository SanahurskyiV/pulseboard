import { Fragment } from 'react';
import { Navigate, Outlet, useLocation, type Location } from 'react-router';
import { Message, PageLoader } from '@/components/states';
import { Button } from '@/components/ui/button';
import { restoreSession, useSession } from '@/lib/session';

export function SessionGate() {
  const { status } = useSession();
  if (status === 'loading') return <PageLoader />;
  if (status === 'unreachable') {
    return (
      <Message
        title="PulseBoard is not responding"
        text="The server may be starting. Try again in a moment."
      >
        <Button onClick={() => void restoreSession()}>Try again</Button>
      </Message>
    );
  }
  return <Outlet />;
}

export function SignedInOnly() {
  const session = useSession();
  const location = useLocation();
  if (session.status !== 'signed-in') return <Navigate to="/login" replace state={location} />;
  // The key throws away all component state when another user signs in.
  return (
    <Fragment key={session.user.id}>
      <Outlet />
    </Fragment>
  );
}

export function SignedOutOnly() {
  const { status } = useSession();
  const cameFrom = useLocation().state as Location | null;
  return status === 'signed-in' ? <Navigate to={cameFrom ?? '/'} replace /> : <Outlet />;
}
