'use client';

// Public privacy policy, required by Google for the OAuth consent screen.
// Opens without an account and without the app frame.
import { Card } from '@/components/ui/Card';
import { useT } from '@/lib/i18n/context';
import type { TranslationKey } from '@/lib/i18n/id';

const SECTIONS: { title: TranslationKey; body: TranslationKey }[] = [
  { title: 'privacy_about_title', body: 'privacy_about_body' },
  { title: 'privacy_google_title', body: 'privacy_google_body' },
  { title: 'privacy_storage_title', body: 'privacy_storage_body' },
  { title: 'privacy_sharing_title', body: 'privacy_sharing_body' },
  { title: 'privacy_revoke_title', body: 'privacy_revoke_body' },
];

export default function PrivacyPage() {
  const t = useT();
  return (
    <main id="main" className="mx-auto w-full max-w-2xl space-y-5 px-4 py-8 md:py-12">
      <header className="space-y-1">
        <h1 className="font-display text-title text-fg">{t('privacy_title')}</h1>
        <p className="text-sm text-fg-muted">{t('privacy_updated')}</p>
      </header>
      {SECTIONS.map((s) => (
        <Card key={s.title} className="space-y-2">
          <h2 className="text-title-sm text-fg">{t(s.title)}</h2>
          <p className="text-sm text-fg-muted">{t(s.body)}</p>
        </Card>
      ))}
    </main>
  );
}
