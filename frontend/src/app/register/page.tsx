'use client';

import React from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter } from 'next/navigation';
import { useDispatch } from 'react-redux';
import { TrendingUp, Mail, Lock, User, AlertTriangle, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useRegister, useLogin } from '@/services/authApi';
import { setCredentials } from '@/store/authSlice';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';

const registerSchema = z
  .object({
    firstName: z.string().min(1, 'First name is required'),
    lastName: z.string().min(1, 'Last name is required'),
    email: z.string().email('Please enter a valid email address'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

export default function RegisterPage() {
  const router = useRouter();
  const dispatch = useDispatch();
  const { mutate: register, isPending: isRegistering, error: registerError } = useRegister();
  const { mutate: login, isPending: isLoggingIn } = useLogin();

  const isPending = isRegistering || isLoggingIn;

  const {
    register: formRegister,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = (data: RegisterFormData) => {
    register(
      {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        password: data.password,
      },
      {
        onSuccess: () => {
          login(
            { email: data.email, password: data.password },
            {
              onSuccess: (authResponse) => {
                dispatch(
                  setCredentials({
                    accessToken: authResponse.accessToken,
                    refreshToken: authResponse.refreshToken,
                    user: authResponse.user,
                  })
                );
                router.push('/');
              },
            }
          );
        },
      }
    );
  };

  return (
    <div className="flex min-h-[calc(100vh-56px)] items-center justify-center bg-[#EAF4FC]/45 px-4 py-10">
      <div className="w-full max-w-md space-y-6">
        <div className="flex items-center justify-center gap-2.5">
          <TrendingUp className="h-6 w-6 text-[#1457D9]" />
          <span className="text-xl font-semibold tracking-tight text-[#10202E]">
            AI Trend Explorer
          </span>
        </div>

        <Card className="p-2 shadow-sm">
          <CardHeader className="text-center">
            <CardTitle className="text-2xl">Create an account</CardTitle>
            <p className="text-sm text-[#526575]">Start exploring AI trends today</p>
          </CardHeader>

          <CardContent className="space-y-5">
            {registerError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <p>{(registerError as Error).message}</p>
              </div>
            )}

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#10202E]">First name</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
                    <Input
                      {...formRegister('firstName')}
                      type="text"
                      autoComplete="given-name"
                      placeholder="John"
                      className="h-10 pl-9"
                    />
                  </div>
                  {errors.firstName && (
                    <p className="text-xs text-red-600">{errors.firstName.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-[#10202E]">Last name</label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
                    <Input
                      {...formRegister('lastName')}
                      type="text"
                      autoComplete="family-name"
                      placeholder="Doe"
                      className="h-10 pl-9"
                    />
                  </div>
                  {errors.lastName && (
                    <p className="text-xs text-red-600">{errors.lastName.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#10202E]">Email</label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
                  <Input
                    {...formRegister('email')}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="h-10 pl-9"
                  />
                </div>
                {errors.email && (
                  <p className="text-xs text-red-600">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#10202E]">Password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
                  <Input
                    {...formRegister('password')}
                    type="password"
                    autoComplete="new-password"
                    placeholder="Min 8 chars, 1 uppercase, 1 number"
                    className="h-10 pl-9"
                  />
                </div>
                {errors.password && (
                  <p className="text-xs text-red-600">{errors.password.message}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-sm font-medium text-[#10202E]">Confirm password</label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#526575]" />
                  <Input
                    {...formRegister('confirmPassword')}
                    type="password"
                    autoComplete="new-password"
                    placeholder="••••••••"
                    className="h-10 pl-9"
                  />
                </div>
                {errors.confirmPassword && (
                  <p className="text-xs text-red-600">{errors.confirmPassword.message}</p>
                )}
              </div>

              <Button type="submit" disabled={isPending} className="h-10 w-full">
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{isRegistering ? 'Creating account…' : 'Signing in…'}</span>
                  </>
                ) : (
                  <span>Create account</span>
                )}
              </Button>
            </form>

            <p className="text-center text-sm text-[#526575]">
              Already have an account?{' '}
              <Link href="/login" className="font-semibold text-[#1457D9] hover:underline">
                Sign in
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
