-- Super-Admin Boss Panel Controls & Platform Broadcast Banner

ALTER TABLE public.restaurants
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz,
  ADD COLUMN IF NOT EXISTS billing_source text NOT NULL DEFAULT 'stripe';

CREATE TABLE IF NOT EXISTS public.platform_settings (
  key text PRIMARY KEY,
  value text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.platform_settings (key, value)
VALUES ('broadcast_message', '')
ON CONFLICT (key) DO NOTHING;

ALTER TABLE public.platform_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.platform_settings FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Authenticated can read platform_settings" ON public.platform_settings;
CREATE POLICY "Authenticated can read platform_settings"
  ON public.platform_settings
  FOR SELECT
  TO authenticated
  USING (true);

GRANT SELECT ON TABLE public.platform_settings TO authenticated;
GRANT ALL ON TABLE public.platform_settings TO service_role;
