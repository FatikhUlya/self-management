'use client';

// Dev only: the sign-in screen, which local mode never shows.
import { notFound } from 'next/navigation';
import { LoginPage } from '@/components/auth/LoginPage';

const fail = async () => ({ error: { message: 'Invalid login credentials' } });

export default function DevLoginPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <LoginPage onLogin={fail} onRegister={async () => ({ error: null })} />;
}
