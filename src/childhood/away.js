// 에른 밖 어린 시절 (62단계 도우미4): 뛰어놀기·돌아다니기·글 배우기·집안일이 에른에서만 되던 것을 어디서나 되게 한다.
// 에른에서는 actions.js의 것을 그대로 쓰고, 다른 고장에서는 그 고장 글(narrative/childhood-places.js)과 그 고장 사람으로 한다.
// 어울리는 아이는 같은 고장에 있는 아는 또래, 없으면 함께 자란 세대(peers)의 이름을 빌린다 (사람을 새로 만들지 않는다).
import { ACTIONS, jobName } from '../actions.js';
import { JOBS, SKILLS } from '../data.js';
import { playerAge, gainStat, gainSkill, me, family } from '../game.js';
import { byId, living, ageYears } from '../npc.js';
import { PLACES } from '../places.js';
import { realmOf } from '../realms/index.js';
import { L, spend, lacks, tired, stress } from '../adventure/core.js';
import { pickLine, moodLine, up, gains, join, J } from '../narrative/text.js';
import * as T from '../narrative/actions-text.js';
import { remember, meetMemory } from '../relations.js';
import { peersState } from '../peers/index.js';
import { terrainOf, PLAY_AT, NOBODY_AT, TEACHER, STUDY_AT, HELP_AT, helpKind } from '../narrative/childhood-places.js';

const here = (g) => L(g).place ?? 'ern';
const inErn = (g) => here(g) === 'ern';
const OWN_FAM = ['farmer', 'merchant', 'fallen_knight']; // actions-text.js에 집안일 글이 있는 집안
const CHILD = 16;
const locals = (g) => living(g).filter((p) => !p.isPlayer && (p.place ?? 'ern') === here(g) && !g.player.familyIds.includes(p.id));
const teacherWord = (g) => TEACHER[realmOf(here(g))] ?? null;

function greet(g, p, text) {
  p.known = true; p.affection = Math.max(p.affection ?? 0, 10);
  p.history.push({ y: g.date.year, m: g.date.month, text: `${J(g.player.name, '과/와')} 처음 알게 되었다.` });
  meetMemory(g, p, text);
}
/** 오늘 같이 논 아이 한 줄 */
function mate(g, rng) {
  const age = playerAge(g), kids = locals(g).filter((p) => ageYears(p) >= 3 && Math.abs(ageYears(p) - age) <= 3);
  const fresh = kids.filter((p) => !p.known);
  if (fresh.length && rng.chance(0.45)) {
    const p = rng.pick(fresh); greet(g, p, '아이들 틈에서 처음 어울려 놀았다');
    return `그날 처음 어울린 ${J(`${p.name}(${ageYears(p)}살)`, '과/와')} 해 질 녘까지 붙어 다녔다.`;
  }
  if (!rng.chance(0.5)) return '';
  const known = kids.filter((p) => p.known);
  const peers = (peersState(g).list ?? []).filter((c) => c.alive && c.pid == null && c.place === here(g) && !g.people.some((p) => !p.alive && p.name === c.name)); // 죽은 사람과 이름이 같은 또래는 헷갈리니 뺀다
  if (known.length && (!peers.length || rng.chance(0.6))) {
    const p = rng.pick(known);
    p.affection = Math.min(100, p.affection + rng.int(2, 5));
    remember(g, p, '골목과 들판을 함께 뛰어다녔다', 1, { tag: 'play' });
    return `${J(p.name, '이/가')} 끝까지 옆에 있었다. 헤어질 때 내일도 나오라고 했다.`;
  }
  if (!peers.length) return '';
  const c = rng.pick(peers);
  return rng.pick([`같은 해 난 ${J(c.name, '이/가')} 내 편이었다. 이기지는 못했다.`, `${J(c.name, '과/와')} 한참 다투다가 누가 먼저랄 것 없이 웃었다.`, `${J(c.name, '은/는')} 집에서 부르는 소리를 세 번이나 못 들은 척했다.`]);
}
const AWAY = {
  play(g, rng) {
    tired(g, 8); stress(g, -12);
    const a = gainStat(g, 'agi', 0.9), s = gainStat(g, 'str', 0.5), c = gainStat(g, 'cha', 0.3);
    return join(pickLine(g, rng, PLAY_AT[terrainOf(here(g))]), mate(g, rng), moodLine(g, rng), gains(up('민첩', a), up('힘', s), up('매력', c)));
  },
  wander(g, rng) {
    tired(g, 5); stress(g, -4);
    const c = gainStat(g, 'cha', 0.5), sn = gainStat(g, 'sen', 0.3);
    const fresh = locals(g).filter((p) => !p.known);
    if (!fresh.length || rng.chance(0.4)) return join(pickLine(g, rng, NOBODY_AT[terrainOf(here(g))]), gains(up('매력', c), up('감각', sn)));
    const p = rng.pick(fresh);
    greet(g, p, '길을 돌아다니다 처음 말을 섞었다');
    const t = p.traits.find((x) => T.WANDER_TRAIT[x] && x !== 'ambitious');
    const who = `${p.name}(${ageYears(p)}살, ${jobName(p)})`;
    return join(`${rng.pick(['길을 돌아다니다', '문간에 앉아 있던', '짐을 나르던'])} ${who}${J(p.name, '과/와').slice(p.name.length)} 처음 말을 섞었다.`, t ? T.WANDER_TRAIT[t] : '', gains(up('매력', c), up('감각', sn)));
  },
  study(g, rng) {
    if (!spend(g, 1)) return '수업료가 없어 문 앞에서 발길을 돌렸다.';
    tired(g, 8); stress(g, 5);
    const k = gainSkill(g, 'letters', 2.0, 'int'), i = gainStat(g, 'int', 0.8), w = gainStat(g, 'wil', 0.3);
    const priest = teacherWord(g) ? null : locals(g).find((p) => p.job === 'priest');
    if (priest) { if (!priest.known) greet(g, priest, '예배당에서 처음 글을 배웠다'); priest.affection += 1; remember(g, priest, '예배당에서 글을 배웠다', 1, { tag: 'pupil' }); }
    return join(pickLine(g, rng, STUDY_AT[realmOf(here(g))] ?? T.STUDY), moodLine(g, rng), gains(up('글과 학문', k), up('지능', i), up('의지', w)));
  },
  help_home(g, rng) {
    tired(g, 12); stress(g, 4);
    const m = me(g), folks = [m.fatherId, m.motherId].map((id) => byId(g, id)).filter((p) => p?.alive && !p.away);
    // 할멈 손에 크는 아이는 할멈의 일을 거든다 (할멈이 살아 있는 동안)
    const granny = g.player.familyId === 'slum_orphan' && !folks.length && byId(g, g.origins?.ties?.fence)?.alive && !(g.adopt?.guardian);
    const kind = granny ? 'orphan' : helpKind(folks.map((p) => p.job), (j) => JOBS[j]?.skill);
    const H = HELP_AT[kind];
    const k = H.sk ? gainSkill(g, H.sk, 1.2, H.stat) : 0, s = gainStat(g, H.stat, 0.5), w = H.stat === 'wil' ? 0 : gainStat(g, 'wil', 0.4);
    g.player.familyMoney += 1;
    return join(pickLine(g, rng, H.lines), moodLine(g, rng), gains(up(SKILLS.find((x) => x.id === H.sk)?.name ?? '', k), up({ str: '힘', agi: '민첩', int: '지능', cha: '매력', sen: '감각', wil: '의지' }[H.stat], s), up('의지', w)));
  },
};
const patch = (id, away, extra = {}) => {
  const a = ACTIONS.find((x) => x.id === id), run = a.run, avail = a.available, block = a.block;
  a.run = (g, rng, c) => (away(g) ? AWAY[id](g, rng) : run.call(a, g, rng, c));
  if (extra.available) a.available = (g) => (inErn(g) ? avail(g) : extra.available(g));
  if (extra.block) a.block = (g) => (inErn(g) ? block?.(g) ?? null : extra.block(g));
};
const out = (g) => !inErn(g);
patch('play', out);
// 어른은 그 고장의 할 일이 이미 많다. 에른 밖에서는 아이만 (글은 아직 서툰 어른도)
patch('wander', out, { available: (g) => playerAge(g) >= 4 && playerAge(g) < CHILD });
patch('study', out, {
  available: (g) => playerAge(g) >= 6 && (playerAge(g) < CHILD || (g.player.skills.letters ?? 0) < 20) && !!PLACES[here(g)] && !/황무지|늪지|고원|벌판|고갯마루|외딴 섬|해적|초소|야영지|잊힌/.test(PLACES[here(g)].kind ?? ''),
  block: (g) => lacks(g, 1, '수업료'),
});
patch('help_home', (g) => out(g) || !OWN_FAM.includes(family(g).id));
