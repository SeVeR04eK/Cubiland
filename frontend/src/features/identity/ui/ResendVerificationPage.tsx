import { Mail } from 'lucide-react';
import { useLocation } from 'react-router';

import { AuthPage } from './AuthPage';
import { ResendVerificationForm } from './ResendVerificationForm';
import { VerificationCard } from './VerificationCard';
import styles from './VerificationCard.module.css';

/** Router state the sign-in screen passes to /resend-verification. */
export interface ResendVerificationLocationState {
  email?: string;
}

/** Requests a new verification link without registering again. */
export function ResendVerificationPage() {
  const location = useLocation();
  const email = (location.state as ResendVerificationLocationState | null)?.email;

  return (
    <AuthPage
      title="Verify your email"
      subtitle="Request a new link to verify your account."
      className={styles.page}
    >
      <VerificationCard
        icon={<Mail size={28} strokeWidth={1.7} />}
        title="Request a new link"
        instructions="Enter the email address you used to register, then open the latest link."
      >
        <ResendVerificationForm initialEmail={email} />
      </VerificationCard>
    </AuthPage>
  );
}
