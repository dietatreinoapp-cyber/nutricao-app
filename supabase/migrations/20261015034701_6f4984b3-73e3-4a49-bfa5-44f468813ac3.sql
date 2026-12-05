CREATE TYPE public.app_role AS ENUM ('professional','student');

CREATE OR REPLACE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$ BEGIN NEW.updated_at = now(); RETURN NEW; END; $$;

CREATE TABLE public.profiles (id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE, full_name text, email text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now());
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated; GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own profile read" ON public.profiles FOR SELECT TO authenticated USING (id = auth.uid());
CREATE POLICY "own profile update" ON public.profiles FOR UPDATE TO authenticated USING (id = auth.uid());

CREATE TABLE public.user_roles (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE, role public.app_role NOT NULL, UNIQUE (user_id, role));
GRANT SELECT ON public.user_roles TO authenticated; GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own roles read" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role) $$;

CREATE TABLE public.patients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  professional_id uuid NOT NULL,
  user_id uuid,
  full_name text NOT NULL,
  email text,
  sex text,
  age integer,
  weight_kg numeric(6,2),
  height_cm numeric(6,2),
  body_fat_pct numeric(5,2),
  activity_level text NOT NULL DEFAULT 'moderado',
  goal text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.patients TO authenticated; GRANT ALL ON public.patients TO service_role;
ALTER TABLE public.patients ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pro manages own patients" ON public.patients FOR ALL TO authenticated USING (professional_id = auth.uid() AND public.has_role(auth.uid(),'professional')) WITH CHECK (professional_id = auth.uid() AND public.has_role(auth.uid(),'professional'));
CREATE POLICY "student reads own record" ON public.patients FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE TRIGGER patients_updated BEFORE UPDATE ON public.patients FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.link_patient_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.user_id IS NULL THEN
    SELECT p.id INTO NEW.user_id FROM public.profiles p JOIN public.user_roles r ON r.user_id = p.id AND r.role = 'student' WHERE lower(p.email) = lower(NEW.email) LIMIT 1;
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER patients_link BEFORE INSERT OR UPDATE OF email ON public.patients FOR EACH ROW EXECUTE FUNCTION public.link_patient_user();

CREATE TABLE public.foods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kcal numeric(8,2) NOT NULL DEFAULT 0,
  carbs numeric(8,2) NOT NULL DEFAULT 0,
  protein numeric(8,2) NOT NULL DEFAULT 0,
  fat numeric(8,2) NOT NULL DEFAULT 0,
  fiber numeric(8,2) NOT NULL DEFAULT 0,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.foods TO authenticated; GRANT ALL ON public.foods TO service_role;
ALTER TABLE public.foods ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auth read foods" ON public.foods FOR SELECT TO authenticated USING (true);
CREATE POLICY "pro insert foods" ON public.foods FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(),'professional') AND created_by = auth.uid());
CREATE POLICY "pro update own foods" ON public.foods FOR UPDATE TO authenticated USING (created_by = auth.uid());
CREATE POLICY "pro delete own foods" ON public.foods FOR DELETE TO authenticated USING (created_by = auth.uid());
CREATE TRIGGER foods_updated BEFORE UPDATE ON public.foods FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.diets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id uuid NOT NULL REFERENCES public.patients(id) ON DELETE CASCADE,
  professional_id uuid NOT NULL,
  name text NOT NULL,
  target_kcal numeric(8,2), target_carbs numeric(8,2), target_protein numeric(8,2), target_fat numeric(8,2), target_fiber numeric(8,2),
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.diets TO authenticated; GRANT ALL ON public.diets TO service_role;
ALTER TABLE public.diets ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER diets_updated BEFORE UPDATE ON public.diets FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.meals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  diet_id uuid NOT NULL REFERENCES public.diets(id) ON DELETE CASCADE,
  name text NOT NULL,
  time_of_day text,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meals TO authenticated; GRANT ALL ON public.meals TO service_role;
ALTER TABLE public.meals ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER meals_updated BEFORE UPDATE ON public.meals FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TABLE public.meal_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  meal_id uuid NOT NULL REFERENCES public.meals(id) ON DELETE CASCADE,
  food_id uuid NOT NULL REFERENCES public.foods(id) ON DELETE RESTRICT,
  grams numeric(8,2) NOT NULL DEFAULT 100,
  position integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.meal_items TO authenticated; GRANT ALL ON public.meal_items TO service_role;
ALTER TABLE public.meal_items ENABLE ROW LEVEL SECURITY;
CREATE TRIGGER meal_items_updated BEFORE UPDATE ON public.meal_items FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE OR REPLACE FUNCTION public.owns_diet(_diet_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.diets WHERE id = _diet_id AND professional_id = auth.uid()) $$;
CREATE OR REPLACE FUNCTION public.can_view_diet(_diet_id uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$ SELECT EXISTS (SELECT 1 FROM public.diets d JOIN public.patients p ON p.id = d.patient_id WHERE d.id = _diet_id AND (d.professional_id = auth.uid() OR p.user_id = auth.uid())) $$;

CREATE POLICY "pro manages own diets" ON public.diets FOR ALL TO authenticated
  USING (professional_id = auth.uid())
  WITH CHECK (professional_id = auth.uid() AND EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.professional_id = auth.uid()));
CREATE POLICY "student reads own diets" ON public.diets FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.patients p WHERE p.id = patient_id AND p.user_id = auth.uid()));

CREATE POLICY "view meals" ON public.meals FOR SELECT TO authenticated USING (public.can_view_diet(diet_id));
CREATE POLICY "pro write meals" ON public.meals FOR INSERT TO authenticated WITH CHECK (public.owns_diet(diet_id));
CREATE POLICY "pro update meals" ON public.meals FOR UPDATE TO authenticated USING (public.owns_diet(diet_id));
CREATE POLICY "pro delete meals" ON public.meals FOR DELETE TO authenticated USING (public.owns_diet(diet_id));

CREATE POLICY "view items" ON public.meal_items FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.can_view_diet(m.diet_id)));
CREATE POLICY "pro write items" ON public.meal_items FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.owns_diet(m.diet_id)));
CREATE POLICY "pro update items" ON public.meal_items FOR UPDATE TO authenticated USING (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.owns_diet(m.diet_id)));
CREATE POLICY "pro delete items" ON public.meal_items FOR DELETE TO authenticated USING (EXISTS (SELECT 1 FROM public.meals m WHERE m.id = meal_id AND public.owns_diet(m.diet_id)));

CREATE OR REPLACE FUNCTION public.handle_new_user() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _role public.app_role;
BEGIN
  _role := CASE WHEN NEW.raw_user_meta_data->>'role' = 'professional' THEN 'professional'::public.app_role ELSE 'student'::public.app_role END;
  INSERT INTO public.profiles (id, full_name, email) VALUES (NEW.id, NEW.raw_user_meta_data->>'full_name', NEW.email);
  INSERT INTO public.user_roles (user_id, role) VALUES (NEW.id, _role);
  IF _role = 'student' THEN
    UPDATE public.patients SET user_id = NEW.id WHERE user_id IS NULL AND lower(email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

INSERT INTO public.foods (name,kcal,carbs,protein,fat,fiber) VALUES
('Arroz branco cozido',128.0,28.1,2.5,0.2,1.6),
('Feijão preto cozido (50% caldo / 50% grão)',80.0,14.0,4.5,0.5,8.4),
('Whey protein concentrado Growth (1 Un. = 30g)',413.0,7.6,80.0,7.0,0.0),
('Ovo cozido (1 Un. = 60g)',146.0,0.6,13.3,9.5,0.0),
('Aveia em flocos / Granola sem açúcar',394.0,66.6,13.9,8.5,9.0),
('Queijo prato (1 Ft. = 20g)',360.0,1.9,22.7,29.1,0.0),
('Queijo muçarela (1 Ft. = 20g)',318.0,2.4,21.6,24.6,0.0),
('Requeijão cremoso (1 Col. de sopa = 30g)',257.0,2.4,9.6,23.4,0.0),
('Requeijão Light (1 Col. de sopa = 30g)',175.0,3.4,11.0,13.0,0.0),
('Doce de leite (1 Col. de sopa = 20g)',306.0,59.5,5.5,6.0,0.0),
('Pasta de amendoim',600.0,21.0,26.0,48.0,6.0),
('Goma de tapioca',228.0,57.0,0.0,0.0,0.0),
('Pão francês / cacetinho (1 un. = 50g)',300.0,58.6,8.0,3.1,2.3),
('Pão de forma / sanduiche',253.0,44.1,12.0,2.7,2.5),
('Pão de forma integral',253.0,49.9,9.4,3.7,6.9),
('Peito de frango grelhado / cozido',159.0,0.0,32.0,2.5,0.0),
('Patinho moído grelhado / cozido',211.0,0.0,36.0,7.5,0.0),
('Atum sólido enlatado',166.0,0.0,26.2,6.0,0.0),
('Lentilha cozida',93.0,16.3,6.3,0.5,7.9),
('Iogurte tradicional (morango)',70.0,9.7,2.7,2.3,0.2),
('Iogurte integral',51.0,1.9,4.1,3.0,0.0),
('Iogurte desnatado',41.0,5.8,3.8,0.3,0.0),
('Pão brioche (1 Un. = 77g)',346.0,46.7,9.7,13.1,1.4),
('Maionese Light (1 Col. de sopa = 10g)',250.0,8.3,0.0,24.1,0.0),
('Morango',30.0,6.8,0.9,0.3,1.7),
('Pêssego',36.0,9.3,0.8,0.0,1.4),
('Abacaxi',48.0,12.3,0.9,0.1,1.0),
('Maçã',56.0,15.2,0.3,0.0,1.3),
('Laranja',51.0,13.0,1.1,0.2,4.0),
('Melancia',33.0,8.1,0.9,0.0,0.1),
('Abacate',96.0,6.0,1.2,8.4,6.3),
('Banana',100.0,26.0,1.1,0.0,2.6),
('Uva',53.0,13.6,0.7,0.2,0.9),
('Melão',29.0,7.5,0.7,0.0,0.3),
('Bergamota / Tangerina',38.0,9.6,0.8,0.1,0.9),
('Mamão formosa / papaia (média)',45.0,11.6,0.8,0.1,1.5),
('Batata inglesa cozida',52.0,11.9,1.2,0.0,1.3),
('Macarrão cozido',158.0,30.8,5.8,0.9,1.8),
('Leite semidesnatado',40.5,5.0,2.9,1.0,0.0),
('Leite integral em pó (1 porção = 26g)',497.0,39.2,25.4,26.9,0.0),
('Clara de ovo cozida (1 un. = 30g)',59.0,0.0,13.4,0.1,0.0),
('Cenoura cozida',30.0,6.7,0.8,0.2,2.6),
('Beterraba cozida',32.0,7.2,1.3,0.1,1.9),
('Couve Flor cozida',19.0,3.9,1.2,0.3,2.1),
('Brocolis cozido',25.0,4.4,2.1,0.5,3.4),
('Moranga cozida',29.0,6.0,0.4,0.8,1.5),
('Rap 10 Fit (1 un. = 40g)',253.0,52.0,7.1,2.1,9.5),
('Tomate in natura',15.0,3.1,1.1,0.2,1.2),
('Paçoca (1 un. = 18g)',487.0,52.4,16.0,26.1,7.3),
('Peito de peru defumando (1 Ft. = 20g)',110.0,3.7,20.0,1.7,0.0),
('Peito de frango defumando (1 Ft. = 20g)',95.0,3.2,17.5,1.2,0.0),
('Azeite de olivia extra-virgem (1 Col. de sopa = 10g)',884.0,0.0,0.0,100.0,0.0),
('Soja, queijo, (Tofu)',64.0,2.1,6.6,4.0,0.8),
('Queijo Cottage',98.0,3.4,11.0,4.3,0.0),
('Proteína Vegetal (suplemento de ervilha)',326.6,0.6,73.3,3.3,3.6),
('Castanha de caju, torrada salgada',570.0,29.1,18.5,46.3,3.7),
('Queijo prato polenghi',356.0,0.7,23.0,29.0,0.0),
('Whey protein Bodyaction',115.0,5.1,21.0,1.2,0.0),
('Creme de Ricota Light',146.6,3.0,11.0,10.0,0.0),
('Leite em pó desnatado (1x porção = 20g)',370.0,55.0,37.5,0.0,0.0),
('Trento Chocolate ao leite (1 Un. 32g)',486.0,63.0,5.8,23.0,3.3),
('óleo de soja (1 Col. de sopa = 10g)',884.0,0.0,0.0,100.0,0.0),
('Batata doce cozida',77.0,18.4,0.6,0.1,2.2),
('Mandioca cozida',125.0,30.1,0.6,0.1,1.6),
('Pão para Hambúrguer Brioche Pullman',264.0,52.0,8.0,3.0,2.8),
('Abobrinha cozida',15.0,3.0,1.1,0.2,1.6),
('Chia',443.0,7.7,16.5,30.7,34.4),
('Quinoa Cozida',354.0,64.2,14.1,6.0,7.0),
('Iogurte natural',57.0,4.7,4.0,2.4,0.0),
('Colageno Hidrolisado',360.0,0.0,90.0,0.0,0.0),
('Cacau em pó',49.0,4.3,5.2,1.2,6.6),
('Suco de laranja natural',45.0,10.4,0.7,0.2,0.2),
('Suco de uva natural',61.6,15.1,0.3,0.0,0.0),
('Leite desnatado',33.5,5.0,2.9,0.5,0.0),
('Farinha de milho, amarela',351.0,79.1,7.2,1.5,5.5),
('Ovo, galinha, cru',143.0,1.6,13.0,8.9,0.0),
('Ameixa seca sem caroço',56.0,13.9,0.8,0.0,2.4),
('Psyllium',480.0,80.0,6.0,2.0,80.0),
('Margarina',630.0,0.0,0.0,70.0,0.0),
('Peito de peru defumando SEARA (1 Ft. = 15g)',110.0,3.3,22.0,1.5,0.0),
('Queijo muçarela Polenghi (1 Ft. = 10g)',277.0,6.7,10.0,23.0,0.0),
('Leite vegetal',12.0,0.4,0.4,1.0,0.0),
('Preoteina de soja texturizada Camil',188.0,23.0,25.0,0.3,4.8),
('Torrada Buducco (1x Porção = 30g / 4 Un.)',113.0,20.0,3.3,2.2,0.8),
('Arroz integral cozido',124.0,26.8,2.6,1.0,2.7),
('Semente de girassol',586.6,74.7,20.6,51.3,8.6),
('YoPro 25g (250 ml por unidade)',74.0,5.8,10.0,1.1,0.0),
('Barra de proteína Integralmedica (45g por unidade)',422.0,44.4,28.8,16.2,4.4),
('Pão de forma Zaffari',255.0,51.0,8.5,1.9,2.4),
('Nutella',542.0,58.0,6.3,31.0,3.0),
('Doce de leite Tirol',306.0,56.0,5.8,6.5,0.0),
('Margarina Qualy',722.0,0.4,0.0,80.0,0.0),
('Farinha Lactea',403.0,73.3,12.6,6.6,2.6),
('Suco de laranja Naturale Zaffari',28.0,6.0,1.0,0.0,0.0),
('Linhaça',534.0,29.0,18.0,42.0,27.0),
('Repolho',17.0,3.9,0.9,0.1,0.1),
('Pasta de atum 217g - 4x 54,2g (1x lata atum 120g / 1/2 milho 85g / 12g maionese light',106.4,3.6,16.5,2.7,2.3),
('Mel de abelha',324.0,80.9,0.17,0.0,0.2),
('Pão Wickbold "De forno" (2 Ft. 66g)',267.0,48.0,9.6,4.1,3.0),
('milho verde em conserva',137.0,28.0,6.6,0.6,3.8),
('Iogurte de morango Nestlé',62.5,10.0,2.2,1.0,0.2),
('Maltodextrina',376.0,94.0,0.0,0.0,0.0),
('Creme de queijo minas Ligth',203.0,3.0,12.0,16.0,0.0),
('Leite zero lactose',42.0,4.6,3.1,1.2,0.0),
('Iogurte Lacfree',34.0,4.8,3.7,0.0,0.0),
('Omega 3 Growth - 2,9g (2 un cápuslas)',620.6,0.0,0.0,68.9,0.0),
('Chocolate 80% cacau',530.0,22.0,8.0,46.0,11.0),
('Achocolatado Nescau',360.0,48.5,13.0,7.5,20.0),
('Whey protein isolado (Growth)',373.33,6.6,86.67,0.0,0.0),
('Iogurte Grego - 1un. 90g',55.0,5.5,8.2,0.0,0.0),
('Iogurte Natural Nestlé 2 igredientes - 1 un. 170g',69.0,4.0,4.0,4.1,0.0),
('Sucrilhos (flocos de milho)',370.0,82.0,7.0,1.0,2.0),
('Leite em pó integral',497.0,39.0,26.0,26.0,0.0),
('Chocolate Hershey’s Ovomaltine',508.0,60.0,5.6,26.8,2.8),
('Torta de bolcacha caseira',229.0,30.0,5.0,10.0,0.0),
('Pão artesano',254.0,51.0,7.5,1.3,2.8),
('Creme de queijo Light',128.0,3.8,8.0,9.0,0.0),
('Lombo Suíno grelhado',210.0,0.0,35.0,7.3,0.0),
('Whey de caixinha 15g prot. (média de diferentes marcas)',145.0,17.0,15.0,1.7,0.0),
('Whey de caixinha 20-25g prot. (média de diferentes marcas)',148.0,11.0,22.0,1.6,0.0),
('YoPro 15g (250 ml por unidade)',182.5,24.0,15.0,2.2,0.0),
('Leite integral 100 ml',58.5,4.8,1.7,3.2,0.0),
('Molho Pesto',482.0,9.8,4.7,46.0,0.0),
('Leite em pó sem lactose',488.0,48.0,16.8,26.4,0.0),
('Iogurte Desnatado Nestlé 2 igredientes (1 un. 160g)',31.0,4.1,3.6,0.0,0.0),
('Chamyto Big (1 un. = 120g)',52.0,10.8,2.2,0.0,0.0),
('Chocolate Hershey’s com Ovomaltine',508.0,64.0,6.0,27.0,0.0),
('Açaí',102.0,21.0,0.5,2.0,1.1),
('Açúcar refinado',387.0,99.6,0.0,0.0,0.0),
('Leite condensado (mix de diferentes marcas)',310.0,55.0,6.5,7.5,0.0),
('Albumina Naturovos',343.0,7.1,78.5,0.3,0.0),
('Mandioquinha (batata-baroa) cozida',95.0,22.0,1.2,0.2,2.3),
('polenghi cheddar light',180.0,8.7,11.3,11.3,0.0),
('Maionese Hellmans''s Churrasco',303.0,6.5,0.6,30.0,0.0),
('Ketchup Tradicional',110.0,26.0,1.0,0.0,0.0),
('Iogurte de mamão Zero',27.0,4.0,2.8,0.0,0.0),
('Gelatina zero (12g)',300.0,26.6,46.6,0.0,0.0),
('Sobrecoxa sem pele na airfeyer',180.0,0.0,24.8,8.2,0.0),
('Pão de hambúrguer Bauducco (50g 1un.)',273.0,44.0,13.0,5.0,2.8),
('Semente de abóbora',560.0,12.5,30.0,47.0,6.0),
('Castanha do Pará (~5g por Un.)',660.0,12.0,14.0,67.0,8.0),
('Açaí Oakberry',82.0,15.0,0.4,2.3,1.8),
('Iogurte Nestlé zero lactose',25.0,3.9,2.7,0.0,0.0),
('Feijão carioca cozido (50% caldo / 50% grão)',65.0,11.0,4.0,0.4,4.0),
('Acém moído cozido',205.0,0.0,26.7,11.0,0.0),
('Iogurte natural integral Frimesa',60.0,5.0,3.1,3.1,0.0),
('Iogurte zero Nestlé',25.0,3.9,2.7,0.0,0.0),
('Polenta cozida',70.0,16.0,1.5,0.3,1.0),
('Pão brioche Wickbold (1un = 80g)',289.0,53.0,11.0,3.7,1.6),
('Geleia light morango (Ritter)',54.0,12.0,0.0,0.0,0.0),
('Whey 100% Black Skull',370.0,21.0,70.0,2.3,0.0),
('Massa de pastel (1x lãmina = 20g)',296.0,46.0,9.3,8.2,1.4),
('Flocos de arroz',269.0,65.0,1.0,0.5,0.6),
('Chocolate ao leite Nestlé (4un. 25g 137 kcal)',548.0,52.0,8.0,33.6,0.0),
('Cappuccino pronto (dose 20g)',450.0,42.5,23.5,20.5,0.0),
('Barra de proteina BOLD 10g prot (1un. 40g)',505.0,35.0,25.0,32.5,3.7),
('Farinha de arroz',364.0,80.0,9.0,1.2,0.0),
('Biscoito de arroz Camil (porção 12 un 25g)',376.67,80.0,2.6,0.6,0.8),
('Magic toast (porção 6un 18,3g)',344.26,71.04,8.74,2.73,0.0),
('Bisnaguinha (3un 50g)',282.0,54.0,9.6,3.2,2.4),
('Bom bom Ouro branco (1un 20g)',535.0,60.0,5.0,30.0,0.0),
('Kit Kat (1un 41,5g)',539.0,59.0,7.8,30.0,0.0),
('Batata frita Airfryer (Marca Bem Brasil)',136.0,22.5,3.4,3.8,4.0),
('Nozes',654.0,13.7,15.2,65.2,6.7),
('Farinha Panko',380.0,78.7,12.3,1.7,2.7),
('Coração de frango',185.0,0.1,26.4,7.9,0.0);