import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import * as z from 'zod';
import { FormField } from '@/components/form-field';
import { Logo } from '@/components/logo';
import { FormError } from '@/components/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ApiError, errorMessage } from '@/lib/api-error';
import { signIn } from '@/lib/session';

const loginSchema = z.object({
  name: z.string(),
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Enter your password'),
});

const registerSchema = loginSchema.extend({
  name: z.string().trim().min(1, 'Enter your name').max(100, 'At most 100 characters'),
  password: z.string().min(8, 'At least 8 characters').max(128, 'At most 128 characters'),
});

/** The route guard navigates away as soon as the session appears; this page only signs in. */
export function AuthPage({ mode }: { mode: 'login' | 'register' }) {
  const isNew = mode === 'register';
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(isNew ? registerSchema : loginSchema),
    defaultValues: { name: '', email: '', password: '' },
  });

  const submit = handleSubmit(async ({ name, email, password }) => {
    try {
      await signIn(mode, isNew ? { name, email, password } : { email, password });
    } catch (error) {
      setError('root', { message: explain(error) });
    }
  });

  return (
    <main className="grid min-h-dvh place-items-center p-4">
      <div className="grid w-full max-w-sm gap-6">
        <Logo className="justify-self-center text-xl" />
        <Card>
          <CardHeader>
            <CardTitle>
              <h1 className="text-lg">{isNew ? 'Create your account' : 'Sign in'}</h1>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(event) => void submit(event)} noValidate className="grid gap-4">
              {errors.root && <FormError>{errors.root.message}</FormError>}
              {isNew && (
                <FormField label="Name" error={errors.name?.message}>
                  {(control) => <Input {...control} autoComplete="name" {...register('name')} />}
                </FormField>
              )}
              <FormField label="Email" error={errors.email?.message}>
                {(control) => (
                  <Input {...control} type="email" autoComplete="email" {...register('email')} />
                )}
              </FormField>
              <FormField
                label="Password"
                error={errors.password?.message}
                hint={isNew ? 'At least 8 characters' : undefined}
              >
                {(control) => (
                  <Input
                    {...control}
                    type="password"
                    autoComplete={isNew ? 'new-password' : 'current-password'}
                    {...register('password')}
                  />
                )}
              </FormField>
              <Button type="submit" disabled={isSubmitting}>
                {isNew ? 'Create account' : 'Sign in'}
              </Button>
            </form>
          </CardContent>
        </Card>
        <p className="text-muted-foreground text-center text-sm">
          {isNew ? 'Already have an account?' : 'New here?'}{' '}
          <Link
            to={isNew ? '/login' : '/register'}
            className="text-primary underline-offset-4 hover:underline"
          >
            {isNew ? 'Sign in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  );
}

function explain(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(error);
  if (error.status === 429) return 'Too many attempts. Wait a minute and try again.';
  return error.details.flatMap(({ errors }) => errors).join('. ') || error.message;
}
