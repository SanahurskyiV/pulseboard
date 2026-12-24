import { Navigate } from 'react-router';
import { Logo } from '@/components/logo';
import { ErrorState, PageLoader } from '@/components/states';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { CreateWorkspaceForm } from './create-workspace-form';
import { UserMenu } from './user-menu';
import { useWorkspaces } from './workspace-queries';

/** Goes to the first workspace, or helps to create one. */
export function HomePage() {
  const { data, error, refetch } = useWorkspaces();
  if (data?.[0]) return <Navigate to={`/w/${data[0].id}`} replace />;
  if (error) return <ErrorState error={error} onRetry={() => void refetch()} />;
  if (!data) return <PageLoader />;

  return (
    <>
      <header className="flex h-14 items-center justify-between px-4">
        <Logo />
        <UserMenu />
      </header>
      <main className="mx-auto max-w-sm p-4 pt-16">
        <Card>
          <CardHeader>
            <CardTitle>
              <h1 className="text-lg">Create your first workspace</h1>
            </CardTitle>
            <CardDescription>
              Or ask a colleague to add you to theirs by your email.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <CreateWorkspaceForm />
          </CardContent>
        </Card>
      </main>
    </>
  );
}
