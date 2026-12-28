-- Rename the Movies round to Kids Movies. GAMES.md uses the new name.
update questions set category = 'Kids Movies' where category = 'Movies';
update content set data = jsonb_set(data, '{themes}', (data->'themes') - 'Movies' || '{"Kids Movies":"kids-movies"}'::jsonb) where id = 1;
