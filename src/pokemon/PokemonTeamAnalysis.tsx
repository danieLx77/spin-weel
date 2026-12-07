import { TrainerIdentity } from "./TrainerIdentity";
import type { TrainerDetails } from "./trainers";
import { createMemo, createSignal, For, Match, onMount, Show, Switch } from "solid-js";
import { cacheLoadedFeatures } from "../offline-feature";
import { allTypes, types, type Pokemon, type PokemonType } from "./catalog";
import { BASE_STAT_SCALE, multiplierOrder, type Multiplier } from "./dex-data";
import { PokemonCard, PokemonImage, TypeTag } from "./PokemonCard";
import type { Player } from "./rules";
import { analyzeTeam, comparisonPlayers, type AnalyzedMember, type TeamAnalysis } from "./team-analysis";
import "./pokemon-analysis.css";

const sections = ["Resumo", "Atributos", "Tipos e gerações", "Defesa", "Cobertura teórica", "Destaques", "Comparação"] as const;
const decimal = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 });
const multiplierNumber = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });
const number = (value: number | null) => value === null ? "—" : decimal.format(value);
const formatFactor = (value: Multiplier) => `×${multiplierNumber.format(value)}`;
const factors: Record<Multiplier, string> = {
  4: "Fraqueza", 2: "Fraqueza", 1: "Neutro", 0.5: "Resistência", 0.25: "Resistência", 0: "Imunidade",
};
const statColors = ["#a3384e", "#9c5726", "#766122", "#684bb0", "#286d75", "#346f51"];
type OpenDex = (pokemon: Pokemon, opener: HTMLButtonElement) => void;

function PokemonLink(props: { member: AnalyzedMember; openDex: OpenDex; sprite?: boolean }) {
  return (
    <button class="pk-analysis-pokemon" type="button" aria-haspopup="dialog"
      aria-label={`Ver ${props.member.pokemon.name} na Pokédex`}
      onClick={(event) => props.openDex(props.member.pokemon, event.currentTarget)}>
      <Show when={props.sprite}><PokemonImage pokemon={props.member.pokemon} size={30} /></Show>
      <span>{props.member.pokemon.name}</span>
    </button>
  );
}

function MemberLinks(props: { members: readonly AnalyzedMember[]; openDex: OpenDex; sprites?: boolean }) {
  return (
    <ul class="pk-analysis-links">
      <For each={props.members}>{(member) => <li><PokemonLink member={member} openDex={props.openDex} sprite={props.sprites} /></li>}</For>
    </ul>
  );
}

function Bar(props: { share: number; color: string }) {
  return <span class="pk-analysis-track" aria-hidden="true">
    <span style={{ width: `${props.share * 100}%`, "--analysis-bar": props.color }} />
  </span>;
}

function Summary(props: { data: TeamAnalysis; capacity: number; openDex: OpenDex }) {
  const figures = () => [
    ["Pokémon na equipe", `${number(props.data.size)} / ${number(props.capacity)}`],
    ["BST total", number(props.data.bst.total)],
    ["BST médio", number(props.data.bst.average)],
    ["Maior BST individual", number(props.data.bst.max)],
    ["Menor BST individual", number(props.data.bst.min)],
    ["Tipos distintos", number(props.data.typeCount)],
    ["Gerações representadas", number(props.data.generationCount)],
  ];
  return <>
    <dl class="pk-analysis-figures">
      <For each={figures()}>{([label, value], index) => (
        <div classList={{ "pk-analysis-featured": index() < 3 }}><dt>{label}</dt><dd>{value}</dd></div>
      )}</For>
    </dl>
    <h3>Pokémon confirmados</h3>
    <ul class="pk-analysis-roster">
      <For each={props.data.members}>{(member) => (
        <li><button class="pk-analysis-roster-button" type="button" aria-haspopup="dialog"
          aria-label={`Ver ${member.pokemon.name} na Pokédex`} onClick={(event) => props.openDex(member.pokemon, event.currentTarget)}>
          <PokemonCard pokemon={member.pokemon} showBST />
        </button></li>
      )}</For>
    </ul>
  </>;
}

function Attributes(props: { data: TeamAnalysis; openDex: OpenDex }) {
  return <>
    <p class="muted">Médias por Pokémon confirmado, na escala fixa de 0 a {BASE_STAT_SCALE}.</p>
    <For each={props.data.stats}>{(stat, index) => (
      <details class="pk-analysis-stat">
        <summary>
          <span>{stat.name}</span>
          <Bar share={(stat.average ?? 0) / BASE_STAT_SCALE} color={statColors[index()]} />
          <strong>{number(stat.average)}</strong>
        </summary>
        <div class="pk-analysis-stat-detail">
          <p>Soma {number(stat.total)} · Mínimo {number(stat.min)} · Máximo {number(stat.max)}</p>
          <MemberLinks members={stat.highest} openDex={props.openDex} />
        </div>
      </details>
    )}</For>
  </>;
}

function Composition(props: {
  data: TeamAnalysis; openDex: OpenDex; includeMissing: boolean; setIncludeMissing: (value: boolean) => void;
}) {
  return <div class="pk-analysis-split">
    <section aria-labelledby="analysis-types-title">
      <h3 id="analysis-types-title">Tipos</h3>
      <p class="muted">Cada Pokémon conta em todos os seus tipos. Os percentuais podem somar mais de 100%.</p>
      <label class="pk-analysis-checkbox"><input type="checkbox" checked={props.includeMissing}
        onChange={(event) => props.setIncludeMissing(event.currentTarget.checked)} /> Mostrar tipos ausentes</label>
      <For each={props.data.distribution.filter(({ count }) => count || props.includeMissing)}>{(row) => (
        <details class="pk-analysis-stat">
          <summary><TypeTag type={row.type} /><Bar share={row.share} color={types[row.type].color} />
            <strong>{row.count} · {percent.format(row.share)}</strong></summary>
          <div class="pk-analysis-stat-detail">
            <Show when={row.count} fallback={<p>Nenhum Pokémon deste tipo.</p>}>
              <MemberLinks members={row.members} openDex={props.openDex} />
            </Show>
          </div>
        </details>
      )}</For>
    </section>
    <section aria-labelledby="analysis-generations-title">
      <h3 id="analysis-generations-title">Gerações</h3>
      <p class="muted">O catálogo usa a geração de introdução de cada forma.</p>
      <For each={props.data.generationDistribution}>{(row) => (
        <details class="pk-analysis-stat">
          <summary><span>{row.name}</span><Bar share={row.share} color="#6751a4" />
            <strong>{row.count} · {percent.format(row.share)}</strong></summary>
          <div class="pk-analysis-stat-detail">
            <Show when={row.count} fallback={<p>Nenhum Pokémon desta geração.</p>}>
              <MemberLinks members={row.members} openDex={props.openDex} />
            </Show>
          </div>
        </details>
      )}</For>
    </section>
  </div>;
}

function TypePicker(props: { label: string; value: PokemonType; change: (type: PokemonType) => void }) {
  return <label class="pk-analysis-select">
    <span>{props.label}</span>
    <select value={props.value} onChange={(event) => props.change(event.currentTarget.value as PokemonType)}>
      <For each={allTypes}>{(type) => <option value={type} selected={props.value === type}>{types[type].name}</option>}</For>
    </select>
  </label>;
}

function Defense(props: { data: TeamAnalysis; openDex: OpenDex; attack: PokemonType; setAttack: (type: PokemonType) => void }) {
  const row = () => props.data.defense.find(({ attack }) => attack === props.attack)!;
  return <>
    <p class="muted">Tabela da Geração IX. O cálculo considera os tipos da forma. Habilidades, itens, clima, terreno, movimentos, outros efeitos e Terastalização ficam fora do cálculo.</p>
    <div class="pk-analysis-defense-summary">
      <section><h3>Fraquezas compartilhadas</h3>
        <ul class="pk-analysis-links">
          <For each={props.data.sharedWeaknesses} fallback={<li>Nenhuma fraqueza compartilhada.</li>}>{(weakness) => (
            <li><button type="button" class="pk-analysis-pokemon" aria-pressed={props.attack === weakness.attack}
              onClick={() => props.setAttack(weakness.attack)}>{types[weakness.attack].name} — {weakness.weak} vulneráveis</button></li>
          )}</For>
        </ul>
      </section>
      <section><h3>Resistências e imunidades</h3>
        <p>{props.data.resisted.length} tipos com resistência · {props.data.immune.length} tipos com imunidade</p>
        <ul class="pk-analysis-links">
          <For each={props.data.defense.filter(({ resistant, buckets }) => resistant || buckets[0].length)}>{(entry) => (
            <li><button type="button" class="pk-analysis-pokemon" aria-pressed={props.attack === entry.attack}
              onClick={() => props.setAttack(entry.attack)}>
              {types[entry.attack].name} · {entry.resistant} resistem · {entry.buckets[0].length} imunes
            </button></li>
          )}</For>
        </ul>
      </section>
    </div>
    <TypePicker label="Tipo atacante" value={props.attack} change={props.setAttack} />
    <dl class="pk-analysis-buckets">
      <For each={multiplierOrder}>{(value) => (
        <div>
          <dt><b class="pk-analysis-factor" data-factor={value}>{formatFactor(value)}</b> {factors[value]} · {row().buckets[value].length}</dt>
          <dd><Show when={row().buckets[value].length} fallback={<span class="muted">Nenhum membro</span>}>
            <MemberLinks members={row().buckets[value]} openDex={props.openDex} />
          </Show></dd>
        </div>
      )}</For>
    </dl>
    <h3 id="analysis-matrix-title">Matriz defensiva</h3>
    <ul class="pk-analysis-legend">
      <For each={multiplierOrder}>{(value) => <li><b class="pk-analysis-factor" data-factor={value}>{formatFactor(value)}</b> {factors[value]}</li>}</For>
    </ul>
    <div class="pk-analysis-scroll" role="region" tabindex="0" aria-labelledby="analysis-matrix-title">
      <table class="pk-analysis-table">
        <caption class="sr-only">Multiplicadores por tipo atacante e Pokémon confirmado</caption>
        <thead><tr><th scope="col">Tipo atacante</th>
          <For each={props.data.members}>{(member) => <th scope="col"><PokemonLink member={member} openDex={props.openDex} /></th>}</For>
        </tr></thead>
        <tbody><For each={props.data.defense}>{(entry) => (
          <tr><th scope="row"><TypeTag type={entry.attack} /></th>
            <For each={entry.cells}>{(value) => <td><b class="pk-analysis-factor" data-factor={value}>{formatFactor(value)}</b></td>}</For>
          </tr>
        )}</For></tbody>
      </table>
    </div>
  </>;
}

function Coverage(props: { data: TeamAnalysis; openDex: OpenDex; target: PokemonType; setTarget: (type: PokemonType) => void }) {
  const match = () => props.data.coverage.find(({ defending }) => defending === props.target)!;
  return <>
    <h3>Potencial ofensivo por STAB</h3>
    <p class="muted">STAB é o bônus ao usar um movimento do mesmo tipo do Pokémon. A cobertura teórica usa os tipos próprios contra um tipo defensor por vez. Ela não pressupõe que o Pokémon conheça ou aprenda um movimento.</p>
    <div class="pk-analysis-split">
      <section><h3>Vantagem potencial · {props.data.covered.length}/18</h3>
        <TypeList types={props.data.covered} />
      </section>
      <section><h3>Sem cobertura super-efetiva · {props.data.uncovered.length}/18</h3>
        <TypeList types={props.data.uncovered} />
      </section>
    </div>
    <section><h3>Tipos ofensivos presentes</h3><ul class="pk-analysis-links">
      <For each={props.data.distribution.filter(({ count }) => count)}>{(entry) =>
        <li><TypeTag type={entry.type} /> · {entry.count}</li>
      }</For>
    </ul></section>
    <TypePicker label="Tipo defensor" value={props.target} change={props.setTarget} />
    <ul class="pk-analysis-links">
      <For each={match().matching} fallback={<li>Nenhum tipo da equipe tem vantagem teórica contra {types[props.target].name}.</li>}>
        {({ member, attacks }) => <li><PokemonLink member={member} openDex={props.openDex} /> <TypeList types={attacks} /></li>}
      </For>
    </ul>
  </>;
}

function TypeList(props: { types: readonly PokemonType[] }) {
  return <span class="pk-analysis-tags"><For each={props.types} fallback={<span class="muted">Nenhum</span>}>
    {(type) => <TypeTag type={type} />}
  </For></span>;
}

function Highlights(props: { data: TeamAnalysis; openDex: OpenDex }) {
  const figures = () => [
    ...props.data.stats.map((stat) => ({ label: `Maior ${stat.name}`, value: stat.max, members: stat.highest })),
    { label: "Maior BST", value: props.data.bst.max, members: props.data.bst.highest },
    { label: "Menor BST", value: props.data.bst.min, members: props.data.bst.lowest },
  ];
  return <div class="pk-analysis-highlights">
    <For each={figures()}>{(figure) => (
      <section><h3>{figure.label} <strong>{number(figure.value)}</strong></h3>
        <Show when={figure.members.length > 1}><p class="muted">Empate · {figure.members.length} Pokémon</p></Show>
        <MemberLinks members={figure.members} openDex={props.openDex} sprites />
      </section>
    )}</For>
  </div>;
}

function PlayerPicker(props: { players: readonly Player[]; chosen: Player; label: string; color: string; select: (id: string) => void }) {
  return <label class="pk-analysis-select" style={{ "--analysis-player": props.color }}>
    <span>{props.label}</span>
    <select value={props.chosen.id} onChange={(event) => props.select(event.currentTarget.value)}>
      <For each={props.players}>{(player) => <option value={player.id} selected={player.id === props.chosen.id}>{player.name}</option>}</For>
    </select>
  </label>;
}

function Comparison(props: {
  profile: (player: Player) => TrainerDetails;
  players: readonly Player[]; first: Player; second: Player; left: TeamAnalysis; right: TeamAnalysis; capacity: number;
  selectFirst: (id: string) => void; selectSecond: (id: string) => void;
}) {
  const colors = ["#9d3151", "#265b9a"];
  const sameSize = () => props.left.size === props.right.size;
  const summary = (team: TeamAnalysis) => [
    `${team.size} / ${props.capacity}`, team.size ? number(team.bst.total) : "—", number(team.bst.average),
    String(team.typeCount), String(team.generationCount), team.size ? `${team.covered.length} de 18` : "—",
  ];
  return <>
    <div class="pk-analysis-split">
      <PlayerPicker players={props.players} chosen={props.first} label="Primeira equipe" color={colors[0]} select={props.selectFirst} />
      <PlayerPicker players={props.players} chosen={props.second} label="Segunda equipe" color={colors[1]} select={props.selectSecond} />
    </div>
    <Show when={!sameSize()}><p class="pk-analysis-note">Equipes com tamanhos diferentes. O BST total depende do número de membros. As médias facilitam a comparação por Pokémon.</p></Show>
    <Show when={!props.left.size || !props.right.size}><p class="muted">Equipes vazias ficam sem barras de atributos ou cobertura.</p></Show>
    <div class="pk-analysis-scroll" role="region" tabindex="0" aria-label="Resumo comparativo">
      <table class="pk-analysis-table pk-analysis-comparison">
        <caption class="sr-only">Indicadores das equipes selecionadas</caption>
        <thead><tr><th scope="col">Indicador</th><th scope="col"><TrainerIdentity name={props.first.name} profile={props.profile(props.first)} /></th><th scope="col"><TrainerIdentity name={props.second.name} profile={props.profile(props.second)} /></th></tr></thead>
        <tbody><For each={["Pokémon na equipe", "BST total", "BST médio", "Tipos distintos", "Gerações representadas", "Cobertura teórica"]}>{(label, index) => (
          <tr><th scope="row">{label}</th><td>{summary(props.left)[index()]}</td><td>{summary(props.right)[index()]}</td></tr>
        )}</For></tbody>
      </table>
    </div>
    <h3>Médias dos seis atributos</h3>
    <p class="muted">Escala de 0 a {BASE_STAT_SCALE} para as duas equipes.</p>
    <For each={props.left.stats}>{(stat, index) => (
      <div class="pk-analysis-compare-stat">
        <strong>{stat.name}</strong>
        <For each={[{ player: props.first, stat }, { player: props.second, stat: props.right.stats[index()] }]}>{(side, sideIndex) => (
          <div><span>{side.player.name}</span>
            <Show when={side.stat.average !== null} fallback={<span class="pk-analysis-track-empty" aria-hidden="true" />}>
              <Bar share={side.stat.average! / BASE_STAT_SCALE} color={colors[sideIndex()]} />
            </Show>
            <b>{number(side.stat.average)}</b>
          </div>
        )}</For>
      </div>
    )}</For>
    <div class="pk-analysis-split"><For each={[{ player: props.first, data: props.left }, { player: props.second, data: props.right }]}>{(entry) => (
      <section class="pk-analysis-compare-types">
        <h3><TrainerIdentity name={entry.player.name} profile={props.profile(entry.player)} /></h3>
        <Show when={entry.data.size} fallback={<p>Equipe vazia.</p>}>
          <dl>
            <dt>Fraquezas compartilhadas</dt>
            <dd><For each={entry.data.sharedWeaknesses} fallback="Nenhuma">
              {({ attack, weak }) => <span><TypeTag type={attack} /> {weak}</span>}
            </For></dd>
            <dt>Tipos com resistência</dt>
            <dd><For each={entry.data.resisted} fallback="Nenhum">
              {({ attack, resistant }) => <span><TypeTag type={attack} /> {resistant}</span>}
            </For></dd>
            <dt>Tipos com imunidade</dt>
            <dd><For each={entry.data.immune} fallback="Nenhum">
              {({ attack, buckets }) => <span><TypeTag type={attack} /> {buckets[0].length}</span>}
            </For></dd>
            <dt>Vantagem teórica por tipo</dt><dd><TypeList types={entry.data.covered} /></dd>
            <dt>Sem cobertura super-efetiva</dt><dd><TypeList types={entry.data.uncovered} /></dd>
          </dl>
        </Show>
      </section>
    )}</For></div>
  </>;
}

export default function PokemonTeamAnalysis(props: {
  profile: (player: Player) => TrainerDetails;
  players: readonly Player[]; player: Player; capacity: number; openDex: OpenDex;
}) {
  onMount(cacheLoadedFeatures);
  const [section, setSection] = createSignal(0);
  const [showMissing, setShowMissing] = createSignal(false);
  const [attack, setAttack] = createSignal<PokemonType>("rock");
  const [target, setTarget] = createSignal<PokemonType>("grass");
  const [firstId, setFirstId] = createSignal(props.player.id);
  const [secondId, setSecondId] = createSignal("");
  const pair = createMemo(() => comparisonPlayers(props.players, firstId(), secondId()));
  const cache = new WeakMap<Player["team"], TeamAnalysis>();
  const analysis = (team: Player["team"]) => {
    const previous = cache.get(team);
    if (previous) return previous;
    const result = analyzeTeam(team);
    cache.set(team, result);
    return result;
  };
  const current = createMemo(() => analysis(props.player.team));
  const tabs: HTMLButtonElement[] = [];

  function moveTab(event: KeyboardEvent, index: number) {
    let next: number;
    switch (event.key) {
      case "ArrowRight": next = (index + 1) % sections.length; break;
      case "ArrowLeft": next = (index + sections.length - 1) % sections.length; break;
      case "Home": next = 0; break;
      case "End": next = sections.length - 1; break;
      default: return;
    }
    event.preventDefault();
    setSection(next);
    tabs[next]?.focus();
  }

  return <div class="pk-analysis-body">
    <div class="pk-analysis-tabs" role="tablist" aria-label="Seções da análise">
      <For each={sections}>{(name, index) => (
        <button ref={(element) => { tabs[index()] = element; }} id={`analysis-tab-${index()}`} type="button"
          role="tab" aria-controls="analysis-content" aria-selected={section() === index()}
          tabindex={section() === index() ? 0 : -1} onClick={() => setSection(index())}
          onKeyDown={(event) => moveTab(event, index())}>{name}</button>
      )}</For>
    </div>
    <div id="analysis-content" role="tabpanel" tabindex="0" aria-labelledby={`analysis-tab-${section()}`} class="pk-analysis-content">
      <Switch>
        <Match when={section() === 6}>
          <Show when={pair().first && pair().second} fallback={<p>São necessárias duas equipes para comparar.</p>}>
            <Comparison profile={props.profile} players={props.players} first={pair().first!} second={pair().second!}
              left={analysis(pair().first!.team)} right={analysis(pair().second!.team)} capacity={props.capacity}
              selectFirst={(id) => {
                if (id === pair().second?.id) setSecondId(pair().first?.id ?? "");
                setFirstId(id);
              }}
              selectSecond={(id) => {
                if (id === pair().first?.id) setFirstId(pair().second?.id ?? "");
                setSecondId(id);
              }} />
          </Show>
        </Match>
        <Match when={!current().size}>
          <p class="pk-analysis-empty">Equipe vazia · 0 de {props.capacity} vagas preenchidas. Adicione um Pokémon confirmado para analisar esta equipe.</p>
        </Match>
        <Match when={section() === 0}><Summary data={current()} capacity={props.capacity} openDex={props.openDex} /></Match>
        <Match when={section() === 1}><Attributes data={current()} openDex={props.openDex} /></Match>
        <Match when={section() === 2}><Composition data={current()} openDex={props.openDex} includeMissing={showMissing()} setIncludeMissing={setShowMissing} /></Match>
        <Match when={section() === 3}><Defense data={current()} openDex={props.openDex} attack={attack()} setAttack={setAttack} /></Match>
        <Match when={section() === 4}><Coverage data={current()} openDex={props.openDex} target={target()} setTarget={setTarget} /></Match>
        <Match when={section() === 5}><Highlights data={current()} openDex={props.openDex} /></Match>
      </Switch>
    </div>
  </div>;
}
