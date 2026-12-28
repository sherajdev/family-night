// The game rules from supabase/migrations, in plain JavaScript and in memory. Used by the browser demo.
// Reload the page and everything is back to the start. There is no passcode check: it is a demo.
const uid = () => crypto.randomUUID();
const iso = (ms = Date.now()) => new Date(ms).toISOString();
const fail = (m) => { throw new Error(m); };

export function createEngine(content) {
  const db = {
    images: new Map(), games: [], teams: [], answers: [], tokens: new Map(),
    questions: content.questions.map((q, i) => ({ image_id: null, ...q, id: uid(), order: i })),
    pictures: [],
  };
  content.pictures.forEach((p, i) => {
    const image_id = uid();
    db.images.set(image_id, p.src);
    db.pictures.push({ id: uid(), kind: p.kind, question: p.question || '', answer: p.answer, image_id, sort: i + 1, masks: [], order: i });
  });
  let order = 1000;

  const channels = new Set();
  const tell = (fn, arg) => { try { fn(arg); } catch (e) { /* a closed page */ } };
  function changed(table, row) {
    const key = table === 'games' ? `id=eq.${row.id}` : `game_id=eq.${row.game_id}`;
    [...channels].forEach((c) => c.subs.forEach((s) => {
      if (s.type === 'postgres_changes' && s.opts.table === table && s.opts.filter === key) tell(s.fn, { new: JSON.parse(JSON.stringify(row)) });
    }));
  }
  let stamp = 0;
  function saveGame(g, patch) {
    stamp = Math.max(stamp + 1, Date.now()); // always moves on, so watchers see every change
    Object.assign(g, patch, { updated_at: iso(stamp) });
    changed('games', g);
    return g;
  }
  const gameOf = (id) => db.games.find((g) => g.id === id) || fail('Game not found');
  const teamsOf = (gid) => db.teams.filter((t) => t.game_id === gid);
  const answersFor = (g) => db.answers.filter((a) => a.game_id === g.id && a.q_index === g.q_index);
  const question = (id) => db.questions.find((q) => q.id === id) || fail('That question was deleted. Create a new game.');
  const byOrder = (a, b) => a.sort - b.sort || a.order - b.order;
  const dropImage = (id) => { if (id && ![...db.questions, ...db.pictures].some((r) => r.image_id === id)) db.images.delete(id); };
  function upsert(list, row, defaults) {
    const old = row.id && list.find((r) => r.id === row.id);
    if (old) { Object.assign(old, row); return old.id; }
    const made = { ...defaults, ...row, id: uid(), order: order++ };
    list.push(made);
    return made.id;
  }

  const fns = {
    server_now: () => iso(),
    host_login: () => true,
    host_change_pass: () => fail('The demo has no passcode'),
    host_get_content: () => ({ schedule: content.schedule, themes: content.themes }),

    host_list_questions: () => [...db.questions].sort((a, b) => a.category.localeCompare(b.category) || byOrder(a, b)),
    host_upsert_question: ({ q }) => upsert(db.questions, q, { time_limit: 20, points: 1000, image_id: null, sort: 0, enabled: true }),
    host_delete_question: ({ qid }) => {
      const q = db.questions.find((r) => r.id === qid);
      db.questions = db.questions.filter((r) => r.id !== qid);
      dropImage(q && q.image_id);
    },
    host_save_image: ({ data }) => { const id = uid(); db.images.set(id, data); return id; },
    host_get_image: ({ iid }) => db.images.get(iid) || null,
    host_list_pictures: () => [...db.pictures].sort(byOrder),
    host_upsert_picture: ({ pic }) => upsert(db.pictures, pic, { kind: 'Who', question: '', answer: '', image_id: null, sort: 0, masks: [] }),
    host_delete_picture: ({ pid }) => {
      const p = db.pictures.find((r) => r.id === pid);
      db.pictures = db.pictures.filter((r) => r.id !== pid);
      dropImage(p && p.image_id);
    },
    host_delete_all_photos: () => {
      const n = db.images.size;
      db.pictures = [];
      db.questions.forEach((q) => (q.image_id = null));
      db.images.clear();
      return n;
    },

    host_create_game: ({ categories }) => {
      const qs = db.questions.filter((q) => q.enabled && categories.includes(q.category))
        .sort((a, b) => categories.indexOf(a.category) - categories.indexOf(b.category) || byOrder(a, b));
      if (!qs.length) fail('No questions in those rounds');
      db.games.filter((g) => g.active).forEach((g) => saveGame(g, { active: false }));
      const g = {
        id: uid(), pin: String(100000 + Math.floor(Math.random() * 900000)), active: true, phase: 'lobby', q_index: -1, q_total: qs.length,
        question_ids: qs.map((q) => q.id), question: null, answer_count: 0, q_starts_at: null, q_ends_at: null, twists: {}, created_at: iso(),
      };
      db.games.push(g);
      return saveGame(g, {});
    },
    host_current_game: () => db.games.filter((g) => g.active).pop() || null,
    host_set_twists: ({ gid, tw }) => saveGame(gameOf(gid), { twists: tw || {} }),
    host_set_phase: ({ gid, ph }) => {
      if (!['lobby', 'leaderboard', 'podium', 'ended'].includes(ph)) fail('Bad phase');
      return saveGame(gameOf(gid), { phase: ph, active: ph !== 'ended' });
    },
    host_next: ({ gid }) => {
      const g = gameOf(gid);
      const i = g.q_index + 1;
      if (i >= g.q_total) return saveGame(g, { phase: 'podium' });
      const cat = (n) => (g.question_ids[n] ? question(g.question_ids[n]).category : null);
      const q = question(g.question_ids[i]);
      const newRound = i === 0 || cat(i - 1) !== q.category;
      const final = i + 1 === g.q_total;
      const lastOfRound = final || cat(i + 1) !== q.category;
      let mult = 1;
      if (final && g.twists.final_triple) mult = 3;
      else if (g.twists.double === 'last' && lastOfRound) mult = 2;
      else if (g.twists.double === 'random' && i > 0 && Math.random() < 0.25) mult = 2;
      const start = Date.now() + (newRound ? 9 : mult > 1 ? 8 : 6) * 1000;
      return saveGame(g, {
        phase: 'question', q_index: i, answer_count: 0, q_starts_at: iso(start), q_ends_at: iso(start + q.time_limit * 1000),
        question: {
          n: i + 1, total: g.q_total, category: q.category, text: q.text, choices: q.choices, time_limit: q.time_limit, points: q.points * mult,
          image_id: q.image_id, new_round: newRound, round: new Set(g.question_ids.slice(0, i + 1).map((id) => question(id).category)).size,
          mult, final, theme: content.themes[q.category] || null,
        },
      });
    },
    host_answered: ({ gid }) => answersFor(gameOf(gid)).map((a) => db.teams.find((t) => t.id === a.team_id)?.name).filter(Boolean),
    host_reveal: ({ gid }) => {
      const g = gameOf(gid);
      if (g.phase !== 'question') return g;
      const q = question(g.question_ids[g.q_index]);
      const given = answersFor(g);
      const teams = teamsOf(gid);
      const scores = teams.map((t) => t.score);
      const min = Math.min(...scores);
      const max = Math.max(...scores);
      const fastest = given.filter((a) => a.correct).sort((a, b) => a.elapsed_ms - b.elapsed_ms)[0];
      teams.forEach((t) => {
        const a = given.find((x) => x.team_id === t.id);
        const before = t.score;
        t.last_bonus = 0;
        t.last_points = a ? a.points : 0;
        t.last_correct = a ? a.correct : null;
        t.streak = a && a.correct ? t.streak + 1 : 0;
        t.score += t.last_points;
        if (g.twists.comeback && teams.length >= 3 && min < max && t.last_correct && before === min) { t.last_bonus = 250; t.score += 250; }
      });
      saveGame(g, {
        phase: 'reveal', q_ends_at: iso(Math.min(Date.parse(g.q_ends_at), Date.now())),
        question: { ...g.question, correct: q.correct, counts: q.choices.map((_, i) => given.filter((a) => a.choice === i).length), fastest: fastest ? db.teams.find((t) => t.id === fastest.team_id)?.name : null },
      });
      if (teams[0]) changed('teams', teams[0]);
      return g;
    },
    host_add_points: ({ tid, delta }) => { const t = db.teams.find((x) => x.id === tid); t.score = Math.max(0, t.score + delta); changed('teams', t); return t.score; },
    host_remove_team: ({ tid }) => { const t = db.teams.find((x) => x.id === tid); db.teams = db.teams.filter((x) => x.id !== tid); if (t) changed('teams', t); },

    join_game: ({ pin, team_name, emoji }) => {
      const name = String(team_name || '').replace(/\s+/g, ' ').trim().slice(0, 24);
      if (!name) fail('Please type a team name');
      const g = db.games.find((x) => x.active && x.pin === String(pin).trim());
      if (!g) fail('That PIN did not work. Check the big screen.');
      if (teamsOf(g.id).some((t) => t.name.toLowerCase() === name.toLowerCase())) fail('That team name is taken. Try another!');
      const t = { id: uid(), game_id: g.id, name, emoji: emoji || '', score: 0, streak: 0, last_points: 0, last_correct: null, last_bonus: 0, joined_at: iso() };
      const token = uid();
      db.teams.push(t);
      db.tokens.set(token, t.id);
      changed('teams', t);
      return { team_id: t.id, token, game_id: g.id, name, emoji: t.emoji };
    },
    my_status: ({ tok }) => {
      const t = db.teams.find((x) => x.id === db.tokens.get(tok));
      if (!t) return null;
      const g = gameOf(t.game_id);
      const a = answersFor(g).find((x) => x.team_id === t.id);
      const all = teamsOf(g.id);
      const ahead = all.filter((x) => x.score > t.score).sort((x, y) => x.score - y.score);
      return {
        team_id: t.id, game_id: g.id, name: t.name, emoji: t.emoji, score: t.score, streak: t.streak, last_points: t.last_points,
        last_correct: t.last_correct, last_bonus: t.last_bonus, rank: ahead.length + 1, teams: all.length, answered: !!a, choice: a ? a.choice : null,
        elapsed_ms: a ? a.elapsed_ms : null, q_index: g.q_index, game_active: g.active,
        ahead_name: ahead[0] ? ahead[0].name : null, ahead_gap: ahead[0] ? ahead[0].score - t.score : null,
      };
    },
    submit_answer: ({ tok, qi, pick }) => {
      const no = (reason) => ({ ok: false, reason });
      const t = db.teams.find((x) => x.id === db.tokens.get(tok));
      if (!t) return no('unknown team');
      const g = gameOf(t.game_id);
      const start = Date.parse(g.q_starts_at);
      if (g.phase !== 'question' || g.q_index !== qi) return no('too late');
      if (Date.now() < start - 300) return no('too early');
      if (Date.now() > Date.parse(g.q_ends_at) + 800) return no('too late');
      if (answersFor(g).some((a) => a.team_id === t.id)) return no('already answered');
      const q = question(g.question_ids[qi]);
      const ms = Math.max(0, Date.now() - start);
      const correct = pick === q.correct;
      const points = correct ? Math.round(q.points * g.question.mult * (1 - Math.min(1, ms / 1000 / q.time_limit) / 2)) : 0;
      db.answers.push({ game_id: g.id, team_id: t.id, q_index: qi, choice: pick, correct, points, elapsed_ms: ms });
      saveGame(g, { answer_count: g.answer_count + 1 });
      return { ok: true, elapsed_ms: ms };
    },
  };

  return {
    call: (fn, args) => (fns[fn] ? fns[fn](args) : fail(`Not in the demo: ${fn}`)),
    read: (table) => (table === 'games' || table === 'teams' ? db[table] : []),
    game: () => fns.host_current_game(),
    teams: teamsOf,
    correctNow: () => { const g = fns.host_current_game(); return g && g.phase === 'question' ? question(g.question_ids[g.q_index]).correct : -1; },
    join: (c) => channels.add(c),
    leave: (c) => channels.delete(c),
    broadcast: (name, event, payload, from) => [...channels].forEach((c) => {
      if (c !== from && c.name === name) c.subs.forEach((s) => { if (s.type === 'broadcast') tell(s.fn, { event, payload }); });
    }),
  };
}
