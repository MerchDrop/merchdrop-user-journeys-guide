-- Backend hardening:
--   1. Custom shipping quote status ('quote_pending') & guest account / idempotency columns on orders
--   2. payment_attempts table (1 order -> many Paystack attempts)
--   3. email_outbox table (audit log, dedupe, exponential retries) + pg_cron worker
--   4. Atomic stock & coupon RPCs (decrement + restore + redeem + refund)
--   5. Auth/role fixes (setup_user_profile display_name & RBAC, is_super_admin active status)
--   6. Server-validated artist payout RPCs & admin payout processing RPCs
--   7. Return request email outbox notifications

-- 1. Order status check & columns -------------------------------------------
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_status_check;
ALTER TABLE public.orders ADD CONSTRAINT orders_status_check CHECK (status IN (
  'quote_pending','payment_pending','payment_failed','payment_received','processing','ready_for_pickup',
  'assigned_to_carrier','picked_up','on_the_way','delivered','completed','cancelled','refunded'
));

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS auto_create_account BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS account_email TEXT,
  ADD COLUMN IF NOT EXISTS stock_decremented_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS coupon_redeemed_at TIMESTAMPTZ;

-- 2. Payment attempts (1 order -> many Paystack references) -----------------
CREATE TABLE IF NOT EXISTS public.payment_attempts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id     UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  reference    TEXT NOT NULL UNIQUE,
  amount_kobo  INTEGER NOT NULL,
  status       TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','succeeded','failed','abandoned')),
  provider     TEXT NOT NULL DEFAULT 'paystack',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS payment_attempts_order_idx
  ON public.payment_attempts (order_id, created_at DESC);

ALTER TABLE public.payment_attempts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view payment attempts" ON public.payment_attempts;
CREATE POLICY "Admins can view payment attempts"
ON public.payment_attempts FOR SELECT
USING (public.is_admin());

INSERT INTO public.payment_attempts (order_id, reference, amount_kobo, status, provider, created_at, completed_at)
SELECT
  id,
  payment_reference,
  GREATEST(ROUND(COALESCE(total_amount, 0) * 100)::INTEGER, 0),
  CASE
    WHEN payment_status = 'paid' THEN 'succeeded'
    WHEN payment_status = 'failed' THEN 'failed'
    ELSE 'pending'
  END,
  COALESCE(payment_provider, 'paystack'),
  created_at,
  paid_at
FROM public.orders
WHERE payment_reference IS NOT NULL
ON CONFLICT (reference) DO NOTHING;

-- 3. Email outbox (reliable delivery, deduplication, retries, audit log) ----
CREATE TABLE IF NOT EXISTS public.email_outbox (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient           TEXT NOT NULL,
  template            TEXT NOT NULL,
  subject             TEXT NOT NULL,
  html                TEXT NOT NULL,
  dedupe_key          TEXT UNIQUE,
  related_order_id    UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  status              TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  attempts            INTEGER NOT NULL DEFAULT 0,
  max_attempts        INTEGER NOT NULL DEFAULT 5,
  next_attempt_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_error          TEXT,
  provider_message_id TEXT,
  sent_at             TIMESTAMPTZ,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS email_outbox_due_idx
  ON public.email_outbox (next_attempt_at)
  WHERE status IN ('pending','failed');

ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view email outbox" ON public.email_outbox;
CREATE POLICY "Admins can view email outbox"
ON public.email_outbox FOR SELECT
USING (public.is_admin());

-- 4. Atomic inventory & coupon RPCs (service_role only) ---------------------
DROP FUNCTION IF EXISTS public.decrement_stock_for_order(UUID);
CREATE OR REPLACE FUNCTION public.decrement_stock_for_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_already TIMESTAMPTZ;
  v_oversold BOOLEAN := false;
BEGIN
  SELECT stock_decremented_at INTO v_already
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  IF v_already IS NOT NULL THEN
    RETURN true;
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM (
      SELECT product_id, SUM(quantity)::int AS qty
      FROM public.order_items
      WHERE order_id = p_order_id
      GROUP BY product_id
    ) q
    JOIN public.products p ON p.id = q.product_id
    WHERE p.stock IS NOT NULL AND p.stock < q.qty
  ) INTO v_oversold;

  UPDATE public.products p
  SET stock = GREATEST(p.stock - q.qty, 0)
  FROM (
    SELECT product_id, SUM(quantity)::int AS qty
    FROM public.order_items
    WHERE order_id = p_order_id
    GROUP BY product_id
  ) q
  WHERE p.id = q.product_id
    AND p.stock IS NOT NULL;

  UPDATE public.orders
  SET stock_decremented_at = now()
  WHERE id = p_order_id;

  RETURN NOT v_oversold;
END;
$$;

CREATE OR REPLACE FUNCTION public.restore_stock_for_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_decremented TIMESTAMPTZ;
BEGIN
  SELECT stock_decremented_at INTO v_decremented
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_decremented IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.products p
  SET stock = p.stock + q.qty
  FROM (
    SELECT product_id, SUM(quantity)::int AS qty
    FROM public.order_items
    WHERE order_id = p_order_id
    GROUP BY product_id
  ) q
  WHERE p.id = q.product_id
    AND p.stock IS NOT NULL;

  UPDATE public.orders
  SET stock_decremented_at = NULL
  WHERE id = p_order_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.redeem_coupon_for_order(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_redeemed TIMESTAMPTZ;
  v_updated BOOLEAN := false;
BEGIN
  SELECT coupon_code, coupon_redeemed_at INTO v_code, v_redeemed
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_code IS NULL OR v_redeemed IS NOT NULL THEN
    RETURN true;
  END IF;

  WITH u AS (
    UPDATE public.coupons
    SET used_count = used_count + 1
    WHERE code = upper(v_code)
      AND (usage_limit IS NULL OR used_count < usage_limit)
    RETURNING 1
  )
  SELECT EXISTS (SELECT 1 FROM u) INTO v_updated;

  IF v_updated THEN
    UPDATE public.orders
    SET coupon_redeemed_at = now()
    WHERE id = p_order_id;
  END IF;

  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.refund_coupon_for_order(p_order_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_code TEXT;
  v_redeemed TIMESTAMPTZ;
BEGIN
  SELECT coupon_code, coupon_redeemed_at INTO v_code, v_redeemed
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_code IS NULL OR v_redeemed IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.coupons
  SET used_count = GREATEST(used_count - 1, 0)
  WHERE code = upper(v_code);

  UPDATE public.orders
  SET coupon_redeemed_at = NULL
  WHERE id = p_order_id;
END;
$$;

REVOKE ALL ON FUNCTION public.decrement_stock_for_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.decrement_stock_for_order(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.restore_stock_for_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_stock_for_order(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.redeem_coupon_for_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.redeem_coupon_for_order(UUID) TO service_role;

REVOKE ALL ON FUNCTION public.refund_coupon_for_order(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_coupon_for_order(UUID) TO service_role;

-- 5. Fix Auth & Role SQL bugs -----------------------------------------------
CREATE OR REPLACE FUNCTION public.setup_user_profile(
  _display_name text DEFAULT NULL::text,
  _user_type app_role DEFAULT 'user'::app_role
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id uuid;
  _user_email text;
  _result jsonb := '{}';
BEGIN
  _user_id := auth.uid();
  IF _user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required: Please log in to continue' USING ERRCODE = 'P0001';
  END IF;

  SELECT email INTO _user_email
  FROM auth.users
  WHERE id = _user_id;

  IF _user_email IS NULL THEN
    RAISE EXCEPTION 'User email not found in auth system' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.profiles (id, email, display_name)
  VALUES (_user_id, _user_email, COALESCE(NULLIF(trim(_display_name), ''), _user_email))
  ON CONFLICT (id)
  DO UPDATE SET
    email = EXCLUDED.email,
    display_name = COALESCE(
      NULLIF(trim(_display_name), ''),
      NULLIF(trim(profiles.display_name), ''),
      EXCLUDED.email
    ),
    updated_at = now();

  _result := jsonb_set(_result, '{profile_created}', 'true');

  -- Never allow self-assigning privileged roles ('admin', 'moderator', 'artist', 'designer').
  -- Artist/designer signups are provisioned by handle_new_user() as 'pending'.
  IF NOT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id) THEN
    INSERT INTO public.user_roles (user_id, role, status)
    VALUES (_user_id, 'user'::app_role, 'active'::role_status)
    ON CONFLICT (user_id, role) DO NOTHING;

    _result := jsonb_set(_result, '{role_created}', '"user"');
  ELSE
    _result := jsonb_set(_result, '{role_exists}', 'true');
  END IF;

  RETURN _result;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_super_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    JOIN public.user_roles ur ON p.id = ur.user_id
    WHERE p.id = auth.uid()
      AND p.email = 'merchdrop.live@gmail.com'
      AND ur.role = 'admin'
      AND ur.status = 'active'::public.role_status
  );
$$;

-- 6. Server-validated Artist Payouts & Admin Payout Processing RPCs ----------
DROP POLICY IF EXISTS "Artists can request own payouts" ON public.payouts;

CREATE OR REPLACE FUNCTION public.request_artist_payout(p_amount NUMERIC, p_payment_method TEXT)
RETURNS public.payouts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_artist_id UUID;
  v_revenue NUMERIC := 0;
  v_reserved NUMERIC := 0;
  v_available NUMERIC := 0;
  v_fee NUMERIC := 0;
  v_payout public.payouts;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id INTO v_artist_id
  FROM public.artist_profiles
  WHERE user_id = auth.uid() AND status = 'approved'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Approved artist profile required to request a payout';
  END IF;

  IF p_amount IS NULL OR p_amount < 50 THEN
    RAISE EXCEPTION 'Minimum payout amount is 50';
  END IF;

  IF p_payment_method IS NULL OR p_payment_method NOT IN ('bank_transfer', 'paypal', 'stripe') THEN
    RAISE EXCEPTION 'Invalid payment method';
  END IF;

  SELECT COALESCE(SUM(i.total_price), 0) INTO v_revenue
  FROM public.order_items i
  JOIN public.orders o ON o.id = i.order_id
  WHERE i.artist_id = v_artist_id
    AND o.paid_at IS NOT NULL
    AND o.status NOT IN ('cancelled', 'refunded');

  SELECT COALESCE(SUM(amount), 0) INTO v_reserved
  FROM public.payouts
  WHERE artist_id = v_artist_id
    AND status IN ('pending', 'processing', 'completed');

  v_available := GREATEST(v_revenue - v_reserved, 0);

  IF p_amount > v_available THEN
    RAISE EXCEPTION 'Requested amount exceeds available balance';
  END IF;

  v_fee := ROUND(p_amount * 0.025, 2);

  INSERT INTO public.payouts (
    artist_id,
    amount,
    net_amount,
    processing_fee,
    currency,
    payment_method,
    status
  )
  VALUES (
    v_artist_id,
    ROUND(p_amount, 2),
    ROUND(p_amount - v_fee, 2),
    v_fee,
    'NGN',
    p_payment_method,
    'pending'
  )
  RETURNING * INTO v_payout;

  RETURN v_payout;
END;
$$;

REVOKE ALL ON FUNCTION public.request_artist_payout(NUMERIC, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.request_artist_payout(NUMERIC, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_admin_payouts()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN COALESCE((
    SELECT jsonb_agg(row ORDER BY row->>'created_at' DESC)
    FROM (
      SELECT jsonb_build_object(
        'id', p.id,
        'artist_id', p.artist_id,
        'artist_name', COALESCE(ap.artist_name, pr.display_name, 'Artist'),
        'artist_email', pr.email,
        'amount', p.amount,
        'net_amount', p.net_amount,
        'processing_fee', p.processing_fee,
        'currency', COALESCE(p.currency, 'NGN'),
        'status', COALESCE(p.status, 'pending'),
        'payment_method', p.payment_method,
        'payment_reference', p.payment_reference,
        'processed_at', p.processed_at,
        'created_at', p.created_at
      ) AS row
      FROM public.payouts p
      LEFT JOIN public.artist_profiles ap ON ap.id = p.artist_id
      LEFT JOIN public.profiles pr ON pr.id = ap.user_id
    ) t
  ), '[]'::jsonb);
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_payouts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_payouts() TO authenticated;

CREATE OR REPLACE FUNCTION public.process_artist_payout(
  p_payout_id UUID,
  p_status TEXT,
  p_reference TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_payout public.payouts;
  v_artist_name TEXT;
  v_artist_email TEXT;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('completed', 'failed') THEN
    RAISE EXCEPTION 'Invalid payout status';
  END IF;

  UPDATE public.payouts
  SET
    status = p_status,
    payment_reference = COALESCE(NULLIF(trim(p_reference), ''), payment_reference),
    processed_at = now(),
    updated_at = now()
  WHERE id = p_payout_id
    AND status IN ('pending', 'processing')
  RETURNING * INTO v_payout;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Payout not found or already processed';
  END IF;

  SELECT COALESCE(ap.artist_name, pr.display_name, 'Artist'), pr.email
  INTO v_artist_name, v_artist_email
  FROM public.artist_profiles ap
  LEFT JOIN public.profiles pr ON pr.id = ap.user_id
  WHERE ap.id = v_payout.artist_id;

  RETURN jsonb_build_object(
    'id', v_payout.id,
    'artist_id', v_payout.artist_id,
    'amount', v_payout.amount,
    'net_amount', v_payout.net_amount,
    'status', v_payout.status,
    'payment_reference', v_payout.payment_reference,
    'processed_at', v_payout.processed_at,
    'artist_name', v_artist_name,
    'artist_email', v_artist_email
  );
END;
$$;

REVOKE ALL ON FUNCTION public.process_artist_payout(UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.process_artist_payout(UUID, TEXT, TEXT) TO authenticated;

-- 7. Return request email outbox notifications & email-worker cron ----------
CREATE OR REPLACE FUNCTION public.request_return(p_order_id UUID, p_token UUID, p_reason TEXT)
RETURNS TEXT LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o public.orders;
  v_clean_reason TEXT;
  v_admin_email TEXT;
BEGIN
  SELECT * INTO o FROM public.orders WHERE id = p_order_id
    AND (view_token = p_token OR (auth.uid() IS NOT NULL AND user_id = auth.uid()));
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF o.return_requested_at IS NOT NULL THEN RETURN 'already_requested'; END IF;
  IF o.status <> 'delivered' OR o.delivered_at < now() - interval '7 days' THEN RETURN 'not_eligible'; END IF;
  IF length(trim(coalesce(p_reason, ''))) < 3 THEN RETURN 'reason_required'; END IF;

  v_clean_reason := left(trim(p_reason), 1000);

  UPDATE public.orders
  SET return_requested_at = now(), return_reason = v_clean_reason, needs_attention = true
  WHERE id = o.id;

  IF o.customer_email IS NOT NULL AND o.customer_email <> '' THEN
    INSERT INTO public.email_outbox (recipient, template, subject, html, dedupe_key, related_order_id)
    VALUES (
      o.customer_email,
      'return_requested_customer',
      'Return request received for order ' || o.order_number,
      '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111">'
        || '<h2>Return request received</h2>'
        || '<p style="color:#666">Order ' || o.order_number || '</p>'
        || '<p>We received your return request and our team will reply with next steps shortly.</p>'
        || '<p style="background:#f6f6f6;padding:12px;border-radius:6px">'
        || replace(replace(replace(v_clean_reason, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
        || '</p></div>',
      'order:' || o.id::text || ':return_customer',
      o.id
    )
    ON CONFLICT (dedupe_key) DO NOTHING;
  END IF;

  FOR v_admin_email IN
    SELECT DISTINCT pr.email
    FROM public.user_roles ur
    JOIN public.profiles pr ON pr.id = ur.user_id
    WHERE ur.role = 'admin'
      AND ur.status = 'active'::public.role_status
      AND pr.email IS NOT NULL
      AND pr.email <> ''
  LOOP
    INSERT INTO public.email_outbox (recipient, template, subject, html, dedupe_key, related_order_id)
    VALUES (
      v_admin_email,
      'return_requested_admin',
      'Return requested: Order ' || o.order_number,
      '<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#111">'
        || '<h2>Customer return request</h2>'
        || '<p>Order <strong>' || o.order_number || '</strong> (' || COALESCE(o.customer_email, 'no email') || ') requested a return.</p>'
        || '<p style="background:#f6f6f6;padding:12px;border-radius:6px">'
        || replace(replace(replace(v_clean_reason, '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
        || '</p></div>',
      'order:' || o.id::text || ':return_admin:' || v_admin_email,
      o.id
    )
    ON CONFLICT (dedupe_key) DO NOTHING;
  END LOOP;

  RETURN 'ok';
END;
$$;

SELECT cron.unschedule('email-worker') WHERE EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'email-worker');
SELECT cron.schedule('email-worker', '*/2 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://fnipjjcqlpklyuaduwml.supabase.co/functions/v1/email-worker',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'cron_secret')
    ),
    body := '{}'::jsonb
  );
$cron$);
