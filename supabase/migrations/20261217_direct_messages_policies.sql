CREATE TABLE IF NOT EXISTS public.direct_messages (
  id uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  sender_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  receiver_id uuid REFERENCES public.profiles(id) ON DELETE CASCADE NOT NULL,
  content text NOT NULL,
  is_read boolean DEFAULT false NOT NULL,
  created_at timestamp with time zone DEFAULT timezone('utc'::text, now()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_dm_conversation ON public.direct_messages (sender_id, receiver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_receiver_unread ON public.direct_messages (receiver_id, is_read, created_at DESC);

ALTER TABLE public.direct_messages ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'direct_messages' AND policyname = 'dm_select_own'
  ) THEN
    CREATE POLICY dm_select_own ON public.direct_messages
      FOR SELECT USING (auth.uid() = sender_id OR auth.uid() = receiver_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'direct_messages' AND policyname = 'dm_insert_sender'
  ) THEN
    CREATE POLICY dm_insert_sender ON public.direct_messages
      FOR INSERT WITH CHECK (auth.uid() = sender_id);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'direct_messages' AND policyname = 'dm_update_receiver'
  ) THEN
    CREATE POLICY dm_update_receiver ON public.direct_messages
      FOR UPDATE USING (auth.uid() = receiver_id) WITH CHECK (auth.uid() = receiver_id);
  END IF;
END $$;

DO $$ BEGIN ALTER PUBLICATION supabase_realtime ADD TABLE public.direct_messages; EXCEPTION WHEN OTHERS THEN NULL; END $$;

NOTIFY pgrst, 'reload schema';

ALTER TABLE public.direct_messages
  ADD COLUMN IF NOT EXISTS sender_scope text NOT NULL DEFAULT 'personal',
  ADD COLUMN IF NOT EXISTS sender_business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS receiver_scope text NOT NULL DEFAULT 'personal',
  ADD COLUMN IF NOT EXISTS receiver_business_id uuid REFERENCES public.businesses(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS idx_dm_sender_scope ON public.direct_messages (sender_id, sender_scope, sender_business_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dm_receiver_scope ON public.direct_messages (receiver_id, receiver_scope, receiver_business_id, is_read, created_at DESC);
NOTIFY pgrst, 'reload schema';
