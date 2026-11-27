import { signIn } from '../../api/services/auth';
import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';

import { AuthLayout } from '../../components/layout/AuthLayout';
import { FormField } from '../../components/ui/FormField';
import { FormNotice, type Notice } from '../../components/ui/FormNotice';
import { apiErrorMessage } from '../../api/errors';
import { setCurrentUser } from '../../state/profile';
import { setSessionUser, clearSessionCache } from '../../state/session';
import { queryClient } from '../../state/queryClient';
import { getAccessibleDestination } from '../../state/access';
import {
  fetchNotifications,
  notificationQueryKey,
} from '../../api/services/notifications';
import { applyServerErrors } from '../../lib/form';
import { signInSchema, type SignInValues } from '../../lib/validation';

export default function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const from: unknown = location.state?.from;
  const [notice, setNotice] = useState<Notice | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const submit = async (values: SignInValues) => {
    setNotice(null);

    try {
      const data = await signIn(values);
      clearSessionCache();
      setCurrentUser(data);
      setSessionUser(data);
      void queryClient
        .fetchQuery({
          queryKey: notificationQueryKey,
          queryFn: () => fetchNotifications(),
          staleTime: 0,
        })
        .catch(() => {
          // Notification loading must not block sign-in navigation.
        });
      navigate(getAccessibleDestination(data, from), { replace: true });
    } catch (error) {
      applyServerErrors<SignInValues>(error, setError);
      setNotice({
        type: 'error',
        text: apiErrorMessage(
          error,
          'Unable to sign in. Check your email and password.',
        ),
      });
    }
  };

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to continue your learning journey"
    >
      <form
        className="grid gap-[18px]"
        onSubmit={handleSubmit(submit)}
        noValidate
      >
        <FormField
          label="Email"
          name="email"
          type="email"
          placeholder="you@example.com"
          register={register}
          errors={errors}
        />
        <FormField
          label="Password"
          name="password"
          type="password"
          placeholder="••••••••"
          register={register}
          errors={errors}
        />

        <Link
          to="/auth/forgot-password"
          className="justify-self-end text-[13px] font-bold text-brand"
        >
          Forgot password?
        </Link>

        <FormNotice notice={notice} />

        <button
          className="h-[49px] rounded-lg border-0 bg-brand font-bold text-white transition hover:bg-brand-dark disabled:cursor-wait disabled:opacity-60"
          type="submit"
          disabled={isSubmitting}
        >
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </AuthLayout>
  );
}
