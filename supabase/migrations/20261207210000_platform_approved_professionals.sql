-- Lista de profissionais pré-aprovados para acesso ao painel e papel professional em user_roles.

CREATE TABLE public.approved_professionals (
  email text PRIMARY KEY,
  full_name text,
  active boolean NOT NULL DEFAULT true,
  invited_by uuid REFERENCES auth.users (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.normalize_approved_professional_email()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.email := lower(trim(NEW.email));
  RETURN NEW;
END;
$$;

CREATE TRIGGER approved_professionals_normalize_email
  BEFORE INSERT OR UPDATE ON public.approved_professionals
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_approved_professional_email();

CREATE TRIGGER approved_professionals_updated
  BEFORE UPDATE ON public.approved_professionals
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at_column();

INSERT INTO public.approved_professionals (email, full_name, active)
VALUES
  ('caio.correa.goulart@gmail.com', 'Caio Correa Goulart', true),
  ('jlgoulart@gmail.com', 'Jorge Goulart', true)
ON CONFLICT (email) DO UPDATE
SET full_name = EXCLUDED.full_name, active = true, updated_at = now();

CREATE OR REPLACE FUNCTION public.is_platform_owner()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(trim(coalesce(auth.jwt() ->> 'email', ''))) IN (
    'caio.correa.goulart@gmail.com',
    'jlgoulart@gmail.com'
  );
$$;

CREATE OR REPLACE FUNCTION public.guard_platform_owner_approval()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.email IN ('caio.correa.goulart@gmail.com', 'jlgoulart@gmail.com') THEN
      RAISE EXCEPTION 'Não é permitido remover os donos da plataforma.';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.email IN ('caio.correa.goulart@gmail.com', 'jlgoulart@gmail.com') AND NEW.active = false THEN
    RAISE EXCEPTION 'Não é permitido suspender os donos da plataforma.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER approved_professionals_guard_owners
  BEFORE UPDATE OR DELETE ON public.approved_professionals
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_platform_owner_approval();

ALTER TABLE public.approved_professionals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "platform owners manage approved professionals"
  ON public.approved_professionals
  FOR ALL
  TO authenticated
  USING (public.is_platform_owner())
  WITH CHECK (public.is_platform_owner());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.approved_professionals TO authenticated;
GRANT ALL ON public.approved_professionals TO service_role;

REVOKE EXECUTE ON FUNCTION public.is_platform_owner() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_platform_owner() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sync_professional_role(_email text, _active boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _norm text := lower(trim(_email));
  _uid uuid;
BEGIN
  IF NOT public.is_platform_owner() THEN
    RAISE EXCEPTION 'Acesso negado.';
  END IF;

  SELECT id INTO _uid
  FROM auth.users
  WHERE lower(trim(email)) = _norm;

  IF _uid IS NULL THEN
    RETURN;
  END IF;

  IF _norm IN ('caio.correa.goulart@gmail.com', 'jlgoulart@gmail.com') THEN
    IF _active THEN
      INSERT INTO public.user_roles (user_id, role)
      VALUES (_uid, 'professional'::public.app_role)
      ON CONFLICT (user_id, role) DO NOTHING;
    END IF;
    RETURN;
  END IF;

  IF _active THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (_uid, 'professional'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles
    WHERE user_id = _uid AND role = 'professional'::public.app_role;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_professional_role(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.sync_professional_role(text, boolean) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, full_name, email)
  VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.email)
  ON CONFLICT (id) DO NOTHING;

  IF EXISTS (
    SELECT 1
    FROM public.approved_professionals
    WHERE email = lower(trim(NEW.email)) AND active = true
  ) THEN
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'professional'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    INSERT INTO public.user_roles (user_id, role)
    VALUES (NEW.id, 'student'::public.app_role)
    ON CONFLICT (user_id, role) DO NOTHING;
    UPDATE public.patients
    SET user_id = NEW.id
    WHERE user_id IS NULL AND lower(email) = lower(NEW.email);
  END IF;

  RETURN NEW;
END;
$$;

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'professional'::public.app_role
FROM auth.users u
INNER JOIN public.approved_professionals ap
  ON ap.email = lower(trim(u.email)) AND ap.active = true
ON CONFLICT (user_id, role) DO NOTHING;