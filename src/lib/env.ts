import 'server-only';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim().length === 0) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value.trim();
}

function optionalEnv(name: string, fallback = ''): string {
  const value = process.env[name];
  return value && value.trim().length > 0 ? value.trim() : fallback;
}

export const env = {
  appUrl: () =>
    optionalEnv(
      'NEXT_PUBLIC_APP_URL',
      optionalEnv('NEXT_PUBLIC_SITE_URL', 'https://ourtablo.com')
    ).replace(/\/+$/, ''),
  supabaseUrl: () => requireEnv('NEXT_PUBLIC_SUPABASE_URL'),
  supabaseAnonKey: () => requireEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY'),
  supabaseServiceRoleKey: () => requireEnv('SUPABASE_SERVICE_ROLE_KEY'),
  geminiApiKey: () => requireEnv('GEMINI_API_KEY'),
  geminiModel: () => optionalEnv('GEMINI_MODEL', 'gemini-3.5-flash-lite'),
  twilioAccountSid: () => optionalEnv('TWILIO_ACCOUNT_SID'),
  twilioAuthToken: () => optionalEnv('TWILIO_AUTH_TOKEN'),
  twilioChannel: () =>
    (optionalEnv('TWILIO_CHANNEL', 'sms').toLowerCase() === 'whatsapp' ? 'whatsapp' : 'sms') as
      | 'sms'
      | 'whatsapp',
  twilioPhoneNumber: () => optionalEnv('TWILIO_PHONE_NUMBER'),
  twilioWhatsappNumber: () => optionalEnv('TWILIO_WHATSAPP_NUMBER'),
  resendApiKey: () => optionalEnv('RESEND_API_KEY'),
  resendFromEmail: () => optionalEnv('RESEND_FROM_EMAIL', 'hello@ourtablo.com'),
  cronSecret: () => requireEnv('CRON_SECRET'),
  staffSessionSecret: () => optionalEnv('STAFF_SESSION_SECRET') || optionalEnv('SUPABASE_SERVICE_ROLE_KEY'),
  stripeSecretKey: () => optionalEnv('STRIPE_SECRET_KEY'),
  stripePublishableKey: () => optionalEnv('NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY'),
  stripePriceIdMonthly: () => optionalEnv('STRIPE_PRICE_ID_MONTHLY'),
  stripePriceIdQuarterly: () =>
    optionalEnv('STRIPE_PRICE_ID_QUARTERLY') || optionalEnv('STRIPE_PRICE_ID_ANNUAL'),
  stripePriceIdAnnual: () => optionalEnv('STRIPE_PRICE_ID_ANNUAL'),
  stripeWebhookSecret: () => optionalEnv('STRIPE_WEBHOOK_SECRET'),
  appleWalletPassTypeId: () => optionalEnv('APPLE_WALLET_PASS_TYPE_ID'),
  appleWalletTeamId: () => optionalEnv('APPLE_WALLET_TEAM_ID'),
  appleWalletCertPem: () => optionalEnv('APPLE_WALLET_CERT_PEM'),
  appleWalletKeyPem: () => optionalEnv('APPLE_WALLET_KEY_PEM'),
  superAdminEmails: () =>
    optionalEnv('SUPER_ADMIN_EMAILS', 'oussamaiken03@gmail.com')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
};
