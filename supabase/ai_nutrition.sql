-- SistersFit AI nutrition lookup
-- Run this once in Supabase → SQL Editor → New query → paste → Run (after schema.sql).
-- Safe to re-run: the food list is upserted by name, so edits made here replace older values.

create extension if not exists pg_trgm with schema extensions;

-- ───────────────────────── Tables ─────────────────────────

-- Food table: nutrition per 100 g (or 100 ml) as eaten. piece_g is the weight of one
-- piece for countable foods (roti, idli, egg…), so "2 roti" always gives the same answer.
create table if not exists public.foods (
  id          bigint generated always as identity primary key,
  name        text not null unique,
  aliases     text[] not null default '{}',
  serving     text,
  piece_g     numeric,
  kcal        numeric not null,
  protein     numeric not null,
  carbs       numeric not null,
  fat         numeric not null,
  total_sugar numeric not null default 0,
  added_sugar numeric not null default 0,
  source      text not null default 'starter (approx.)'
);

-- Lookups per person per day (India time), for the daily limit. Only the Edge Function writes here.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users on delete cascade,
  day     date not null,
  count   int not null default 0,
  primary key (user_id, day)
);

alter table public.foods    enable row level security;
alter table public.ai_usage enable row level security;

drop policy if exists foods_select on public.foods;
create policy foods_select on public.foods for select to authenticated using (true);
revoke insert, update, delete on public.foods from authenticated, anon;
revoke all on public.ai_usage from authenticated, anon;

-- ───────────────────────── Functions ─────────────────────────

-- Counts one lookup. Returns the new count, or null when the limit is already reached.
create or replace function public.bump_ai_usage(p_user uuid, p_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into public.ai_usage as u (user_id, day, count)
  values (p_user, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (user_id, day) do update set count = u.count + 1 where u.count < p_limit
  returning u.count into n;
  return n;
end $$;

-- Gives a lookup back when the AI couldn't answer.
create or replace function public.refund_ai_usage(p_user uuid)
returns void language sql security definer set search_path = public as $$
  update public.ai_usage set count = greatest(count - 1, 0)
  where user_id = p_user and day = (now() at time zone 'Asia/Kolkata')::date
$$;

-- Best food-table match for each name (by name or alias), or nulls when nothing is close enough.
create or replace function public.match_foods(p_names text[])
returns table (
  query text, name text, piece_g numeric, kcal numeric, protein numeric, carbs numeric,
  fat numeric, total_sugar numeric, added_sugar numeric
)
language sql stable security definer set search_path = public, extensions as $$
  select q.query, m.name, m.piece_g, m.kcal, m.protein, m.carbs, m.fat, m.total_sugar, m.added_sugar
  from unnest(p_names) with ordinality as q(query, ord)
  left join lateral (
    select f.*, greatest(
      similarity(lower(q.query), f.name),
      coalesce((select max(similarity(lower(q.query), a)) from unnest(f.aliases) a), 0)
    ) as score
    from public.foods f
    order by score desc
    limit 1
  ) m on m.score >= 0.5
  order by q.ord
$$;

revoke execute on function public.bump_ai_usage(uuid, int) from public, anon, authenticated;
revoke execute on function public.refund_ai_usage(uuid) from public, anon, authenticated;
revoke execute on function public.match_foods(text[]) from public, anon;
grant execute on function public.bump_ai_usage(uuid, int) to service_role;
grant execute on function public.refund_ai_usage(uuid) to service_role;
grant execute on function public.match_foods(text[]) to authenticated, service_role;

-- ───────────────────────── Starter food list ─────────────────────────
-- Approximate values per 100 g as eaten, Indian home cooking. Check and adjust freely;
-- add your group's regular dishes the same way. Tea/coffee are without sugar: the AI
-- lists sugar as its own item.

insert into public.foods (name, aliases, serving, piece_g, kcal, protein, carbs, fat, total_sugar, added_sugar) values
-- Breads
('roti', '{chapati,chapathi,phulka,fulka,wheat roti}', '1 medium = 40 g', 40, 280, 9, 50, 5, 1.5, 0),
('paratha', '{plain paratha,parantha,lachha paratha}', '1 = 60 g', 60, 320, 7, 45, 13, 1.5, 0),
('aloo paratha', '{potato paratha}', '1 = 100 g', 100, 260, 5.5, 35, 11, 2, 0),
('gobi paratha', '{cauliflower paratha}', '1 = 100 g', 100, 240, 6, 32, 10, 2.5, 0),
('paneer paratha', '{}', '1 = 100 g', 100, 290, 10, 32, 14, 2, 0),
('methi thepla', '{thepla}', '1 = 40 g', 40, 330, 8.5, 45, 13, 2, 0),
('puri', '{poori}', '1 = 25 g', 25, 380, 7, 45, 19, 1, 0),
('naan', '{plain naan}', '1 = 90 g', 90, 290, 9, 50, 6, 3, 1),
('butter naan', '{}', '1 = 100 g', 100, 320, 8.5, 48, 10.5, 3, 1),
('bhatura', '{bhature}', '1 = 80 g', 80, 340, 7.5, 45, 15, 2, 1),
('bajra roti', '{bajra rotla,bajre ki roti}', '1 = 50 g', 50, 280, 8, 52, 5, 1, 0),
('jowar roti', '{jowar bhakri,jolada rotti}', '1 = 50 g', 50, 270, 8, 55, 3, 1, 0),
('ragi mudde', '{ragi ball,ragi sankati}', '1 ball = 150 g', 150, 120, 2.8, 26, 0.6, 0.5, 0),
('white bread', '{bread,bread slice}', '1 slice = 25 g', 25, 265, 9, 49, 3.2, 5, 4),
('brown bread', '{whole wheat bread,atta bread}', '1 slice = 28 g', 28, 250, 10, 43, 3.5, 6, 4),
('pav', '{pao,bun}', '1 = 35 g', 35, 280, 8.5, 50, 4.5, 4, 3),
-- Rice and grains
('plain rice', '{rice,white rice,steamed rice,chawal,boiled rice,cooked rice}', '1 cup = 150 g', null, 130, 2.7, 28, 0.3, 0.1, 0),
('brown rice', '{}', '1 cup = 150 g', null, 123, 2.7, 25.6, 1, 0.3, 0),
('jeera rice', '{cumin rice}', '1 cup = 150 g', null, 165, 3, 29, 4, 0.3, 0),
('veg pulao', '{pulao,pulav,vegetable pulao}', '1 cup = 150 g', null, 160, 3.5, 26, 5, 1.5, 0),
('veg biryani', '{vegetable biryani}', '1 plate = 250 g', null, 165, 4, 25, 5.5, 1.5, 0),
('chicken biryani', '{biryani}', '1 plate = 300 g', null, 180, 9, 21, 6.5, 1, 0),
('mutton biryani', '{}', '1 plate = 300 g', null, 200, 9.5, 20, 9, 1, 0),
('egg biryani', '{}', '1 plate = 300 g', null, 170, 7, 22, 6, 1, 0),
('curd rice', '{thayir sadam,dahi chawal,mosaru anna}', '1 bowl = 200 g', null, 125, 3.5, 20, 3.5, 2, 0),
('lemon rice', '{chitranna,nimbu chawal}', '1 cup = 150 g', null, 175, 3, 29, 5.5, 0.5, 0),
('tamarind rice', '{puliyogare,pulihora,puliodarai}', '1 cup = 150 g', null, 190, 3, 31, 6, 2, 0.5),
('khichdi', '{khichri,dal khichdi}', '1 bowl = 200 g', null, 120, 4.5, 20, 2.5, 0.5, 0),
('ven pongal', '{pongal,khara pongal}', '1 bowl = 200 g', null, 150, 4.5, 21, 5.5, 0.5, 0),
('bisi bele bath', '{bisibelebath}', '1 bowl = 200 g', null, 150, 4.5, 21, 5.5, 1.5, 0),
('veg fried rice', '{fried rice}', '1 plate = 250 g', null, 175, 4, 27, 6, 1.5, 0.5),
('poha', '{kanda poha,aval,avalakki}', '1 plate = 150 g', null, 160, 3, 27, 4.5, 1.5, 0.5),
('upma', '{rava upma,sooji upma,uppittu}', '1 plate = 200 g', null, 145, 3.5, 21, 5.5, 1, 0),
('semiya upma', '{vermicelli upma,shavige bath}', '1 plate = 200 g', null, 150, 3.5, 24, 4.5, 1, 0),
('sabudana khichdi', '{sabudana}', '1 plate = 200 g', null, 190, 2.5, 33, 6, 1, 0.5),
('dalia', '{daliya,broken wheat}', '1 bowl = 200 g', null, 95, 3, 17, 1.8, 0.5, 0),
('oats porridge', '{oats with milk,oatmeal,oats}', '1 bowl = 250 g', null, 95, 4, 13, 3, 4.5, 0),
('rolled oats', '{dry oats,raw oats}', '1 serving = 40 g', null, 380, 13, 66, 7, 1, 0),
('cornflakes', '{corn flakes}', '1 bowl = 30 g', null, 375, 7.5, 84, 0.9, 8, 7),
('muesli', '{}', '1 bowl = 45 g', null, 370, 10, 66, 6, 20, 12),
-- South Indian
('idli', '{idly}', '1 = 40 g', 40, 140, 4.5, 29, 0.6, 0.2, 0),
('plain dosa', '{dosa,dosai,sada dosa}', '1 = 80 g', 80, 210, 4.5, 30, 8, 0.5, 0),
('masala dosa', '{}', '1 = 180 g', 180, 190, 4, 27, 7.5, 1.5, 0),
('rava dosa', '{}', '1 = 90 g', 90, 230, 4, 30, 10, 0.5, 0),
('uttapam', '{uthappam,oothappam}', '1 = 120 g', 120, 170, 4.5, 26, 5.5, 1.5, 0),
('pesarattu', '{moong dosa}', '1 = 100 g', 100, 170, 8, 23, 5, 1, 0),
('appam', '{}', '1 = 60 g', 60, 170, 3, 32, 3, 2, 1),
('idiyappam', '{string hoppers,sevai}', '1 = 40 g', 40, 140, 2.5, 31, 0.3, 0, 0),
('puttu', '{}', '1 piece = 100 g', 100, 160, 3, 34, 1.5, 0.5, 0),
('medu vada', '{vada,uddina vade,ulundu vadai}', '1 = 50 g', 50, 300, 9.5, 28, 17, 0.5, 0),
('sambar', '{sambhar,saaru}', '1 katori = 150 g', null, 65, 3, 9, 2, 2, 0),
('rasam', '{}', '1 katori = 150 g', null, 30, 1, 4.5, 1, 1.5, 0),
('coconut chutney', '{chutney,white chutney}', '2 tbsp = 30 g', null, 230, 2.5, 8, 21, 3, 0),
('tomato chutney', '{red chutney}', '2 tbsp = 30 g', null, 110, 1.5, 9, 7.5, 5, 1),
-- Dals and legumes
('toor dal', '{dal,daal,arhar dal,yellow dal,plain dal,pappu,paruppu}', '1 katori = 150 g', null, 105, 6, 14, 2.8, 1, 0),
('dal tadka', '{dal fry,tadka dal}', '1 katori = 150 g', null, 120, 6, 14, 4.5, 1, 0),
('moong dal', '{yellow moong dal,mung dal}', '1 katori = 150 g', null, 100, 6.5, 13, 2.5, 1, 0),
('masoor dal', '{red lentil dal}', '1 katori = 150 g', null, 105, 7, 14, 2.5, 1, 0),
('chana dal', '{}', '1 katori = 150 g', null, 130, 7.5, 18, 3.5, 2, 0),
('dal makhani', '{maa ki dal}', '1 katori = 150 g', null, 170, 6.5, 15, 9.5, 1.5, 0),
('rajma curry', '{rajma,rajma masala,kidney beans curry}', '1 katori = 150 g', null, 130, 6, 16, 4.5, 1.5, 0),
('chole', '{chana masala,chickpea curry,chhole,kabuli chana}', '1 katori = 150 g', null, 160, 7, 20, 6, 2.5, 0),
('kadhi', '{kadhi pakora,majjige huli,mor kuzhambu}', '1 katori = 150 g', null, 90, 3, 7.5, 5, 3, 0),
('boiled chickpeas', '{sundal,boiled chana,chana chaat}', '1 cup = 160 g', null, 164, 8.9, 27, 2.6, 4.8, 0),
('moong sprouts', '{sprouts,sprouts salad,sprouted moong}', '1 cup = 100 g', null, 30, 3, 6, 0.2, 4, 0),
('roasted chana', '{bhuna chana,roasted gram,putani}', '1 handful = 30 g', null, 370, 22, 58, 5, 9, 0),
('misal', '{misal pav usal}', '1 bowl = 200 g', null, 130, 5.5, 14, 6, 2.5, 0),
-- Vegetables (cooked)
('aloo sabzi', '{potato sabzi,aloo fry,potato curry,aloo bhaji}', '1 katori = 150 g', null, 120, 2, 15, 6, 1.5, 0),
('aloo gobi', '{}', '1 katori = 150 g', null, 100, 2.5, 10, 6, 2.5, 0),
('aloo matar', '{matar aloo,peas curry}', '1 katori = 150 g', null, 110, 3, 13, 5, 3, 0),
('bhindi masala', '{bhindi fry,bhindi sabzi,okra fry,bendakaya fry,vendakkai poriyal}', '1 katori = 120 g', null, 110, 2.5, 9, 7.5, 2.5, 0),
('baingan bharta', '{brinjal curry,baingan sabzi,vankaya curry,ennai kathirikai}', '1 katori = 150 g', null, 95, 2, 8, 6.5, 3.5, 0),
('mixed veg curry', '{mix veg,mixed vegetable,veg curry,sabzi}', '1 katori = 150 g', null, 95, 2.5, 9, 5.5, 3, 0),
('cabbage sabzi', '{cabbage poriyal,patta gobhi,cabbage fry}', '1 katori = 150 g', null, 80, 2, 7, 5, 3, 0),
('beans sabzi', '{beans poriyal,beans fry,french beans}', '1 katori = 150 g', null, 85, 2, 7.5, 5.5, 2.5, 0),
('carrot sabzi', '{carrot poriyal,gajar sabzi}', '1 katori = 150 g', null, 90, 1.2, 9, 5.5, 4.5, 0),
('lauki sabzi', '{bottle gourd curry,dudhi,sorakaya curry}', '1 katori = 150 g', null, 55, 1, 5, 3.5, 2, 0),
('karela sabzi', '{bitter gourd fry,karela fry,kakarakaya}', '1 katori = 120 g', null, 90, 2, 8, 6, 2, 0),
('sarson ka saag', '{saag}', '1 katori = 150 g', null, 100, 3.5, 6, 7, 1.5, 0),
('palak sabzi', '{spinach curry,palak,keerai}', '1 katori = 150 g', null, 75, 3, 5, 5, 1, 0),
('veg kurma', '{vegetable korma,kurma}', '1 katori = 150 g', null, 130, 3, 9, 9.5, 3, 0),
('avial', '{aviyal}', '1 katori = 150 g', null, 120, 2.5, 8, 9, 3, 0),
('mushroom masala', '{mushroom curry}', '1 katori = 150 g', null, 100, 3, 6, 7.5, 2.5, 0),
('soya chunks curry', '{soya curry,meal maker curry}', '1 katori = 150 g', null, 140, 12, 9, 6.5, 2, 0),
('soya chunks', '{dry soya chunks,meal maker}', '1 serving = 30 g dry', null, 345, 52, 33, 0.5, 7, 0),
('pav bhaji', '{bhaji}', '1 plate bhaji = 200 g', null, 120, 2.5, 13, 6.5, 3.5, 0.5),
-- Paneer, tofu, eggs
('paneer', '{cottage cheese,raw paneer}', '100 g', null, 265, 18.5, 3.5, 20, 2, 0),
('palak paneer', '{}', '1 katori = 150 g', null, 160, 7.5, 6, 12, 2, 0),
('paneer butter masala', '{paneer makhani,butter paneer}', '1 katori = 150 g', null, 230, 8, 9, 18, 4, 1.5),
('shahi paneer', '{}', '1 katori = 150 g', null, 240, 8, 9, 19, 4, 2),
('matar paneer', '{}', '1 katori = 150 g', null, 170, 8, 9, 11.5, 3, 0),
('kadai paneer', '{}', '1 katori = 150 g', null, 190, 8.5, 7, 14.5, 3, 0),
('paneer bhurji', '{}', '1 katori = 120 g', null, 220, 12, 5, 17, 2.5, 0),
('paneer tikka', '{}', '100 g', null, 260, 15, 6, 19.5, 2.5, 0),
('tofu', '{}', '100 g', null, 120, 13, 2.5, 7, 0.5, 0),
('boiled egg', '{egg,anda,whole egg,hard boiled egg}', '1 = 50 g', 50, 155, 12.6, 1.1, 10.6, 1.1, 0),
('egg white', '{boiled egg white}', '1 = 33 g', 33, 52, 10.9, 0.7, 0.2, 0.7, 0),
('omelette', '{omelet,egg omelette,masala omelette}', '1 egg omelette = 60 g', 60, 165, 11, 2, 12.5, 1.2, 0),
('egg bhurji', '{scrambled eggs,anda bhurji}', '1 katori = 100 g', null, 180, 11, 3.5, 13.5, 1.5, 0),
('egg curry', '{anda curry}', '1 katori = 150 g', null, 140, 7.5, 5, 10, 2, 0),
-- Chicken, meat, fish
('chicken curry', '{chicken gravy,chicken masala}', '1 katori = 150 g', null, 150, 14, 4, 9, 1.5, 0),
('butter chicken', '{murgh makhani}', '1 katori = 150 g', null, 210, 14, 6, 14.5, 3, 1),
('chicken tikka', '{}', '1 piece = 30 g', 30, 160, 25, 3, 5.5, 1, 0),
('tandoori chicken', '{}', '1 leg piece = 120 g', 120, 150, 25, 3, 4.5, 1, 0),
('grilled chicken breast', '{chicken breast,boiled chicken,grilled chicken}', '100 g', null, 165, 31, 0, 3.6, 0, 0),
('fried chicken', '{chicken 65,chicken fry}', '100 g', null, 260, 20, 10, 15, 1, 0),
('mutton curry', '{goat curry,lamb curry}', '1 katori = 150 g', null, 190, 15, 4, 13, 1.5, 0),
('keema', '{mutton keema,chicken keema,kheema}', '1 katori = 150 g', null, 210, 15, 5, 14.5, 2, 0),
('fish curry', '{meen curry,machli curry}', '1 katori = 150 g', null, 130, 13, 4, 7, 1.5, 0),
('fish fry', '{fried fish}', '1 piece = 80 g', 80, 230, 20, 6, 14, 0.5, 0),
('prawn curry', '{shrimp curry,jhinga curry}', '1 katori = 150 g', null, 130, 13, 4.5, 7, 1.5, 0),
-- Dairy, fats, protein
('milk', '{toned milk,doodh,cow milk}', '1 glass = 250 ml', null, 58, 3.1, 4.7, 3, 4.7, 0),
('full cream milk', '{whole milk,buffalo milk}', '1 glass = 250 ml', null, 88, 3.3, 4.8, 6, 4.8, 0),
('skimmed milk', '{skim milk,low fat milk}', '1 glass = 250 ml', null, 35, 3.4, 5, 0.1, 5, 0),
('curd', '{dahi,yogurt,yoghurt,mosaru,thayir}', '1 katori = 150 g', null, 60, 3.1, 4.7, 3.3, 4.7, 0),
('greek yogurt', '{hung curd}', '1 cup = 150 g', null, 73, 10, 3.6, 2, 3.6, 0),
('raita', '{boondi raita,cucumber raita}', '1 katori = 100 g', null, 65, 2.8, 5, 3.5, 3.5, 0),
('buttermilk', '{chaas,chhach,majjiga,mor,neer mor}', '1 glass = 250 ml', null, 20, 1.2, 1.8, 0.8, 1.8, 0),
('sweet lassi', '{lassi}', '1 glass = 250 ml', null, 95, 3, 14, 3, 13, 9),
('cheese slice', '{cheese}', '1 slice = 20 g', 20, 300, 17, 6, 23, 3, 0),
('butter', '{}', '1 tsp = 5 g', null, 717, 0.9, 0.1, 81, 0.1, 0),
('ghee', '{clarified butter}', '1 tsp = 5 g', null, 900, 0, 0, 100, 0, 0),
('cooking oil', '{oil,sunflower oil,groundnut oil,mustard oil,coconut oil}', '1 tsp = 5 g', null, 884, 0, 0, 100, 0, 0),
('whey protein', '{protein powder,whey,protein shake}', '1 scoop = 30 g', 30, 390, 77, 8, 5, 5, 0),
('peanut butter', '{}', '1 tbsp = 16 g', null, 588, 25, 20, 50, 9, 4),
-- Drinks and sweeteners
('tea with milk', '{tea,chai,milk tea,masala chai,ginger tea}', '1 cup = 150 ml', null, 37, 1.6, 3.3, 1.8, 3.3, 0),
('coffee with milk', '{coffee,filter coffee,milk coffee,cappuccino,latte}', '1 cup = 150 ml', null, 45, 2, 4, 2.3, 4, 0),
('black coffee', '{americano,espresso}', '1 cup = 200 ml', null, 2, 0.3, 0, 0, 0, 0),
('green tea', '{}', '1 cup = 200 ml', null, 1, 0, 0.2, 0, 0, 0),
('black tea', '{lemon tea,sulaimani}', '1 cup = 200 ml', null, 1, 0, 0.3, 0, 0, 0),
('sugar', '{cheeni,white sugar,shakkar}', '1 tsp = 5 g', null, 400, 0, 100, 0, 100, 100),
('jaggery', '{gur,bellam,vellam}', '1 tsp = 6 g', null, 383, 0.4, 98, 0.1, 85, 85),
('honey', '{shahad}', '1 tsp = 7 g', null, 304, 0.3, 82, 0, 82, 82),
('coconut water', '{tender coconut,nariyal pani,elaneer}', '1 glass = 250 ml', null, 19, 0.7, 3.7, 0.2, 2.6, 0),
('fresh orange juice', '{orange juice,fresh juice,mosambi juice}', '1 glass = 250 ml', null, 45, 0.7, 10.4, 0.2, 8.4, 0),
('packaged fruit juice', '{tetra pack juice,fruit drink,maaza,frooti}', '1 pack = 200 ml', null, 52, 0.2, 13, 0, 12, 6),
('soft drink', '{cola,coke,pepsi,sprite,thums up,soda}', '1 can = 330 ml', null, 42, 0, 10.6, 0, 10.6, 10.6),
('nimbu pani', '{lemonade,shikanji,lemon juice,lime juice}', '1 glass = 250 ml', null, 30, 0, 7.5, 0, 7, 7),
('sugarcane juice', '{ganne ka ras}', '1 glass = 250 ml', null, 60, 0.2, 15, 0, 14, 0),
('banana shake', '{milkshake,banana milkshake}', '1 glass = 300 ml', null, 85, 2.8, 14, 2.3, 12, 4),
-- Fruit
('banana', '{kela,arati pandu}', '1 medium = 100 g', 100, 89, 1.1, 22.8, 0.3, 12.2, 0),
('apple', '{seb}', '1 medium = 180 g', 180, 52, 0.3, 13.8, 0.2, 10.4, 0),
('orange', '{santra,mosambi,sweet lime}', '1 medium = 130 g', 130, 47, 0.9, 11.8, 0.1, 9.4, 0),
('mango', '{aam}', '1 medium = 200 g', 200, 60, 0.8, 15, 0.4, 13.7, 0),
('papaya', '{papita}', '1 cup = 145 g', null, 43, 0.5, 10.8, 0.3, 7.8, 0),
('watermelon', '{tarbooz}', '1 cup = 150 g', null, 30, 0.6, 7.6, 0.2, 6.2, 0),
('muskmelon', '{kharbooja,cantaloupe}', '1 cup = 160 g', null, 34, 0.8, 8.2, 0.2, 7.9, 0),
('grapes', '{angoor}', '1 cup = 150 g', null, 69, 0.7, 18, 0.2, 15.5, 0),
('pomegranate', '{anar}', '1 cup = 175 g', null, 83, 1.7, 18.7, 1.2, 13.7, 0),
('guava', '{amrood,peru}', '1 = 100 g', 100, 68, 2.6, 14.3, 1, 8.9, 0),
('pineapple', '{ananas}', '1 cup = 165 g', null, 50, 0.5, 13, 0.1, 9.9, 0),
('chikoo', '{sapota,chiku}', '1 = 100 g', 100, 83, 0.4, 20, 1.1, 14.7, 0),
('pear', '{nashpati}', '1 = 180 g', 180, 57, 0.4, 15, 0.1, 9.8, 0),
('kiwi', '{}', '1 = 70 g', 70, 61, 1.1, 14.7, 0.5, 9, 0),
('fruit salad', '{mixed fruit,fruit bowl,fruits}', '1 bowl = 150 g', null, 55, 0.7, 14, 0.2, 11, 0),
('dates', '{khajur,kharjura}', '1 = 8 g', 8, 280, 2.5, 75, 0.4, 63, 0),
('raisins', '{kishmish,dry grapes}', '1 tbsp = 10 g', null, 300, 3, 79, 0.5, 59, 0),
-- Raw vegetables and simple sides
('cucumber', '{kheera,kakdi}', '1 = 150 g', 150, 15, 0.7, 3.6, 0.1, 1.7, 0),
('tomato', '{tamatar}', '1 medium = 100 g', 100, 18, 0.9, 3.9, 0.2, 2.6, 0),
('onion', '{pyaz,kanda}', '1 medium = 100 g', 100, 40, 1.1, 9.3, 0.1, 4.2, 0),
('carrot', '{gajar}', '1 = 60 g', 60, 41, 0.9, 9.6, 0.2, 4.7, 0),
('green salad', '{salad,kachumber}', '1 bowl = 150 g', null, 22, 1, 4.6, 0.2, 2.5, 0),
('boiled potato', '{potato,aloo}', '1 medium = 150 g', 150, 87, 1.9, 20, 0.1, 0.9, 0),
('sweet potato', '{shakarkandi,boiled sweet potato}', '1 = 130 g', 130, 76, 1.4, 17.7, 0.1, 5.7, 0),
('sweet corn', '{boiled corn,corn,bhutta}', '1 cup = 150 g', null, 96, 3.4, 21, 1.5, 4.5, 0),
('fresh coconut', '{coconut,nariyal}', '1 piece = 30 g', null, 354, 3.3, 15, 33, 6, 0),
('papad', '{appalam,pappadam,roasted papad}', '1 = 12 g', 12, 370, 25, 60, 3, 0.5, 0),
('pickle', '{achar,mango pickle,lime pickle}', '1 tsp = 10 g', null, 200, 1, 6, 19, 1, 0),
-- Snacks and street food
('samosa', '{}', '1 = 60 g', 60, 300, 4.5, 30, 18, 2, 0),
('pakora', '{pakoda,bhajji,bajji,onion pakoda}', '1 piece = 20 g', 20, 320, 7, 28, 20, 2, 0),
('kachori', '{}', '1 = 50 g', 50, 400, 7, 40, 24, 2, 0),
('dhokla', '{khaman}', '1 piece = 30 g', 30, 160, 6, 22, 5, 3, 2),
('vada pav', '{wada pav}', '1 = 150 g', 150, 260, 5.5, 34, 11.5, 3, 1),
('pani puri', '{golgappa,puchka,gol gappe}', '1 plate (6) = 120 g', null, 180, 3.5, 28, 6, 4, 2),
('bhel puri', '{bhel,churmuri}', '1 plate = 100 g', null, 200, 5, 32, 6, 5, 3),
('aloo tikki', '{tikki}', '1 = 60 g', 60, 210, 3, 27, 10, 1, 0),
('veg cutlet', '{cutlet}', '1 = 50 g', 50, 220, 4, 25, 12, 2, 0),
('besan chilla', '{chilla,cheela}', '1 = 70 g', 70, 200, 9, 22, 8.5, 2, 0),
('moong dal chilla', '{moong chilla}', '1 = 70 g', 70, 170, 9, 20, 6, 1, 0),
('veg momos', '{momos,steamed momos}', '1 piece = 30 g', 30, 150, 4.5, 24, 4, 1.5, 0),
('chicken momos', '{}', '1 piece = 30 g', 30, 170, 9, 20, 6, 1, 0),
('hakka noodles', '{noodles,chowmein,veg noodles}', '1 plate = 250 g', null, 170, 4, 25, 6, 2, 0.5),
('instant noodles', '{maggi,cup noodles}', '1 pack cooked = 230 g', null, 135, 2.8, 18, 5.6, 0.8, 0.5),
('veg manchurian', '{manchurian,gobi manchurian}', '1 katori = 150 g', null, 150, 3, 14, 9, 4, 2),
('pasta in white sauce', '{white sauce pasta,alfredo pasta}', '1 plate = 250 g', null, 170, 5.5, 20, 7.5, 2.5, 0.5),
('pasta in red sauce', '{pasta,red sauce pasta,arrabbiata}', '1 plate = 250 g', null, 140, 4.5, 23, 3.5, 3, 1),
('veg sandwich', '{sandwich,grilled sandwich}', '1 = 150 g', 150, 200, 6, 28, 7, 4, 2),
('veg roll', '{kathi roll,frankie,wrap}', '1 = 150 g', 150, 230, 6, 30, 9.5, 3, 1),
('chicken roll', '{chicken kathi roll,chicken wrap,shawarma}', '1 = 180 g', 180, 230, 11, 25, 9.5, 2, 0.5),
('veg pizza', '{pizza}', '1 slice = 100 g', 100, 260, 11, 32, 10, 3.5, 1.5),
('veg burger', '{burger}', '1 = 150 g', 150, 245, 6.5, 32, 10, 5, 3),
('french fries', '{fries,finger chips}', '1 medium = 110 g', null, 310, 3.4, 41, 15, 0.3, 0),
('potato chips', '{chips,wafers,lays}', '1 small pack = 30 g', null, 540, 6.5, 53, 34, 0.5, 0),
('namkeen', '{mixture,bhujia,chivda}', '1 handful = 30 g', null, 520, 13, 45, 33, 2, 0),
('roasted makhana', '{makhana,fox nuts,lotus seeds}', '1 cup = 15 g', null, 400, 9.7, 74, 5, 0.5, 0),
('popcorn', '{}', '1 bowl = 25 g', null, 450, 10, 60, 20, 1, 0),
('tomato soup', '{soup}', '1 bowl = 200 ml', null, 45, 1, 7, 1.5, 4, 2),
('sweet corn soup', '{corn soup}', '1 bowl = 200 ml', null, 50, 1.4, 9, 1, 3, 1.5),
-- Nuts
('peanuts', '{groundnuts,moongphali,roasted peanuts,verkadalai}', '1 handful = 30 g', null, 585, 24, 21, 50, 4, 0),
('almonds', '{badam}', '1 = 1.2 g', 1.2, 580, 21, 22, 50, 4.4, 0),
('cashews', '{kaju,cashew nuts}', '1 = 1.5 g', 1.5, 555, 18, 30, 44, 6, 0),
('walnuts', '{akhrot}', '1 half = 2 g', 2, 654, 15, 14, 65, 2.6, 0),
-- Sweets and bakery
('gulab jamun', '{}', '1 = 40 g', 40, 320, 4.5, 50, 12, 38, 34),
('rasgulla', '{rosogolla}', '1 = 50 g', 50, 186, 4, 40, 1.7, 37, 34),
('jalebi', '{}', '1 = 25 g', 25, 400, 2.5, 66, 15, 45, 44),
('kheer', '{payasam,rice kheer,payesh,semiya payasam}', '1 katori = 150 g', null, 145, 4, 21, 5, 15, 9),
('sooji halwa', '{halwa,sheera,kesari,rava kesari}', '1 katori = 100 g', null, 330, 4, 45, 15.5, 25, 22),
('gajar halwa', '{carrot halwa}', '1 katori = 100 g', null, 240, 5, 30, 11, 25, 18),
('besan ladoo', '{ladoo,laddu}', '1 = 40 g', 40, 470, 9, 55, 24, 33, 30),
('barfi', '{burfi,kaju katli}', '1 = 30 g', 30, 400, 9, 55, 16, 45, 35),
('ice cream', '{}', '1 scoop = 60 g', 60, 207, 3.5, 24, 11, 21, 17),
('dark chocolate', '{}', '1 square = 10 g', 10, 550, 7.8, 46, 35, 24, 23),
('milk chocolate', '{chocolate,dairy milk}', '1 small bar = 25 g', null, 535, 7.6, 59, 30, 52, 47),
('cake', '{pastry}', '1 slice = 70 g', 70, 370, 5, 53, 15, 35, 32),
('marie biscuit', '{marie,biscuit}', '1 = 7 g', 7, 440, 7.5, 76, 11, 22, 21),
('digestive biscuit', '{digestive}', '1 = 15 g', 15, 480, 7, 65, 21, 17, 16),
('cream biscuit', '{bourbon,oreo}', '1 = 12 g', 12, 490, 5, 70, 21, 35, 34),
('rusk', '{toast rusk}', '1 = 12 g', 12, 410, 11, 72, 8, 15, 14),
('jam', '{}', '1 tbsp = 20 g', null, 270, 0.4, 69, 0.1, 49, 45),
('tomato ketchup', '{ketchup,sauce}', '1 tbsp = 15 g', null, 110, 1.1, 26, 0.1, 22, 18),
('mayonnaise', '{mayo}', '1 tbsp = 15 g', null, 680, 1, 0.6, 75, 0.6, 0.5)
on conflict (name) do update set
  aliases = excluded.aliases, serving = excluded.serving, piece_g = excluded.piece_g,
  kcal = excluded.kcal, protein = excluded.protein, carbs = excluded.carbs, fat = excluded.fat,
  total_sugar = excluded.total_sugar, added_sugar = excluded.added_sugar;
