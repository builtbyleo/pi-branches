/**
 * /branches — a calmer /tree: forks on the left, the selected one as a plain conversation on the right.
 *
 *   ↑↓ move · tab/←→ switch side · enter jump there · b jump back · e end of conversation · / search · r rename branch · esc close
 *
 * Search covers your messages and the agent's last replies in every branch. Clearing it
 * with esc stays on the match you had selected, with the conversation around it.
 *
 * The session is reduced to turns (your message + the agent's last reply). At each
 * fork, the most recently used side continues its branch and the others become rows
 * under it, so retrying the same prompt many times doesn't nest any deeper.
 *
 * Jumping works like /tree, including the choice to summarize what you leave: picking your
 * own message puts it back in the editor, picking a reply (or a branch) continues after it.
 * ● is where you are, ↩ is where you last jumped from (with /branches or /tree).
 */
import { BorderedLoader, type ExtensionAPI, type ExtensionCommandContext } from "@earendil-works/pi-coding-agent";
import { Input, matchesKey, truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";

type Turn = { entry: any; parent?: Turn; children: Turn[]; tip: string; latest: number };
type Branch = { turns: Turn[]; from?: Turn; prefix: string };
type Item = { id: string; turn: Turn; who: "you" | "pi"; text: string; label?: string };
type Side = "left" | "right";
/** What to do, and what was selected, so the view can reopen in the same place. */
type Action = { type: "jump" | "rename"; id: string; branch?: string; side: Side; item?: string };
type Previous = { id: string; turn: Turn };

const NARROW = 70; // below this many columns, show one side at a time

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

function textOf(entry: any): string {
	const content = entry.message.content;
	const text =
		typeof content === "string"
			? content
			: content
					.filter((c: any) => c.type === "text")
					.map((c: any) => c.text)
					.join(" ");
	const skill = text.match(/^<skill name="([^"]+)"[\s\S]*?<\/skill>\s*([\s\S]*)$/);
	return oneLine(skill ? `/skill:${skill[1]} ${skill[2]}` : text);
}

/** Entries come in the order they were written, so parents always precede children. */
function readTurns(entries: any[]) {
	const roots: Turn[] = [];
	const owner = new Map<string, Turn>();
	entries.forEach((entry, order) => {
		const parent = entry.parentId ? owner.get(entry.parentId) : undefined;
		if (entry.type === "message" && entry.message.role === "user") {
			const turn: Turn = { entry, parent, children: [], tip: entry.id, latest: order };
			(parent?.children ?? roots).push(turn);
			owner.set(entry.id, turn);
		} else if (parent) {
			parent.tip = entry.id;
			owner.set(entry.id, parent);
		}
		// only conversation counts as using a branch, not labels or extensions' bookkeeping
		if (entry.type === "message" && entry.message.role !== "system")
			for (let t = owner.get(entry.id); t; t = t.parent) t.latest = order;
	});
	return { roots, owner };
}

function readBranches(roots: Turn[]): Branch[] {
	const rows: Branch[] = [];
	const add = (start: Turn, from: Turn | undefined, prefix: string, childPrefix: string) => {
		const branch: Branch = { turns: [], from, prefix };
		rows.push(branch);
		const sides: { start: Turn; from?: Turn }[] = [];
		const pickNext = (options: Turn[], at?: Turn) => {
			const next = options.reduce((a, b) => (b.latest > a.latest ? b : a));
			for (const o of options) if (o !== next) sides.push({ start: o, from: at });
			return next;
		};
		let turn: Turn | undefined = from || rows.length > 1 ? start : pickNext(roots);
		while (turn) {
			branch.turns.push(turn);
			turn = turn.children.length > 0 ? pickNext(turn.children, turn) : undefined;
		}
		sides.forEach((side, i) => {
			const last = i === sides.length - 1;
			add(side.start, side.from, `${childPrefix}${last ? "└ " : "├ "}`, `${childPrefix}${last ? "  " : "│ "}`);
		});
	};
	if (roots[0]) add(roots[0], undefined, "", "");
	return rows;
}

function itemsOf(branch: Branch, ctx: ExtensionCommandContext): Item[] {
	const session = ctx.sessionManager;
	return branch.turns.flatMap((turn, i) => {
		const items: Item[] = [
			{
				id: turn.entry.id,
				turn,
				who: "you",
				text: textOf(turn.entry) || "(image)",
				label: session.getLabel(turn.entry.id),
			},
		];
		// walk back from the end of the turn to the agent's last text
		let id: string | null = branch.turns[i + 1]?.entry.parentId ?? turn.tip;
		while (id && id !== turn.entry.id) {
			const entry: any = session.getEntry(id);
			if (entry?.type === "message" && entry.message.role === "assistant" && textOf(entry)) {
				items.push({ id, turn, who: "pi", text: textOf(entry), label: session.getLabel(id) });
				break;
			}
			id = entry?.parentId ?? null;
		}
		return items;
	});
}

function age(timestamp: string): string {
	const minutes = Math.max(0, (Date.now() - Date.parse(timestamp)) / 60_000);
	if (minutes < 60) return `${Math.floor(minutes)}m`;
	if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
	return `${Math.floor(minutes / 1440)}d`;
}

const fit = (s: string, width: number) => {
	const cut = truncateToWidth(s, width, "…");
	return cut + " ".repeat(Math.max(0, width - visibleWidth(cut)));
};

const wordsOf = (query: string) => query.toLowerCase().split(/\s+/).filter(Boolean);

const matches = (text: string, words: string[]) => {
	const lower = text.toLowerCase();
	return words.every((w) => lower.includes(w));
};

/** Start long text just before the first match, so the match is on screen. */
function snippet(text: string, words: string[]): string {
	const at = Math.min(...words.map((w) => text.toLowerCase().indexOf(w)).filter((i) => i >= 0));
	return Number.isFinite(at) && at > 60 ? `…${text.slice(at - 40)}` : text;
}

/** The part of `lines` that keeps rows first..last on screen. */
function scroll(lines: string[], first: number, last: number, height: number): string[] {
	const max = Math.max(0, lines.length - height);
	const top = Math.min(max, Math.max(0, Math.min(first, Math.floor((first + last - height) / 2) + 1)));
	return lines.slice(top, top + height);
}

function show(
	ctx: ExtensionCommandContext,
	branches: Branch[],
	active: Branch | undefined,
	previous: Previous | undefined,
	last: Action | undefined,
) {
	const start = Math.max(
		0,
		branches.findIndex((b) => (last?.branch ? b.turns[0].entry.id === last.branch : b === active)),
	);
	const entries = ctx.sessionManager.getEntries() as any[];
	const name = (b: Branch) =>
		ctx.sessionManager.getLabel(b.turns[0].entry.id) ?? (textOf(b.turns[0].entry) || "(image)");

	return ctx.ui.custom<Action | undefined>(
		(tui, theme, keys, done) => {
			let rows = branches;
			let row = start;
			let side: Side = last?.side ?? "left";

			const search = new Input();
			let typing = false;
			let words: string[] = [];

			const cache = new Map<Branch, Item[]>();
			const allItems = (b: Branch) => {
				if (!cache.has(b)) cache.set(b, itemsOf(b, ctx));
				return cache.get(b)!;
			};
			const visibleItems = (b: Branch | undefined) =>
				b ? allItems(b).filter((it) => matches(`${it.label ?? ""} ${it.text}`, words)) : [];
			let items = visibleItems(rows[row]);
			let item = Math.max(
				0,
				items.findIndex((it) => it.id === last?.item),
			);

			const finish = (type: Action["type"], id: string) =>
				done({ type, id, branch: rows[row]?.turns[0].entry.id, side, item: items[item]?.id });

			const setQuery = (query: string) => {
				const branch = rows[row] ?? branches[start];
				const id = items[item]?.id;
				words = wordsOf(query);
				rows = words.length > 0 ? branches.filter((b) => visibleItems(b).length > 0) : branches;
				row = Math.max(0, rows.indexOf(branch));
				items = visibleItems(rows[row]);
				item = Math.max(
					0,
					items.findIndex((it) => it.id === id),
				);
			};
			const mark = (text: string) => {
				if (words.length === 0) return text;
				const any = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");
				// no colour here: it would end the colour of the text around the match
				return text.replace(new RegExp(any, "gi"), (m) => theme.bold(theme.underline(m)));
			};

			const left = (width: number, height: number) => {
				if (rows.length === 0) return [theme.fg("muted", "No matches")];
				const searching = words.length > 0;
				const lines = rows.map((b, i) => {
					const count = searching ? `${visibleItems(b).length} found` : `${b.turns.length}`;
					const info = ` ${count} · ${age(entries[b.turns[0].latest].timestamp).padStart(3)}`;
					const wasHere = previous && b.turns.includes(previous.turn);
					const dot = b === active ? theme.fg("success", "● ") : wasHere ? theme.fg("warning", "↩ ") : "  ";
					const title = i === row ? theme.fg("accent", theme.bold(name(b))) : name(b);
					const label = fit(
						`${dot}${theme.fg("dim", searching ? "" : b.prefix)}${title}`,
						Math.max(1, width - info.length),
					);
					const line = label + theme.fg("dim", info);
					return i === row && side === "left" ? theme.bg("selectedBg", line) : line;
				});
				return scroll(lines, row, row, height);
			};

			const right = (width: number, height: number) => {
				const lines: string[] = [];
				let first = 0;
				let last = 0;
				const from = words.length > 0 ? undefined : rows[row]?.from;
				if (from) lines.push(theme.fg("dim", fit(`↳ forked after: ${textOf(from.entry)}`, width)), "");
				items.forEach((it, i) => {
					if (it.who === "you" && i > 0) lines.push("");
					const selected = side === "right" && i === item;
					const tag = theme.fg(it.who === "you" ? "accent" : "success", it.who === "you" ? "you " : " pi ");
					const wasHere = it.turn === previous?.turn && items[i + 1]?.turn !== it.turn;
					const label = theme.fg("warning", `${wasHere ? "↩ " : ""}${it.label ? `[${it.label}] ` : ""}`);
					// long messages: two lines, more for the selected one
					const limit = selected ? 8 : 2;
					const text = mark(snippet(it.text, words).slice(0, width * 10));
					// coloured apart from the label, whose own colour would otherwise end the muted one
					const body = it.who === "you" ? text : theme.fg("muted", text);
					const wrapped = wrapTextWithAnsi(label + body, Math.max(1, width - 4));
					const shown = wrapped.slice(0, limit);
					if (wrapped.length > limit) shown[limit - 1] = `${truncateToWidth(shown[limit - 1], width - 6, "")} …`;
					if (selected) first = lines.length;
					shown.forEach((text, n) => {
						const line = fit((n === 0 ? tag : "    ") + text, width);
						lines.push(selected ? theme.bg("selectedBg", line) : line);
					});
					if (selected) last = lines.length - 1;
				});
				return scroll(lines, first, last, height);
			};

			const move = (by: number) => {
				if (side === "left") {
					row = Math.max(0, Math.min(rows.length - 1, row + by));
					items = visibleItems(rows[row]);
					item = 0;
				} else item = Math.max(0, Math.min(items.length - 1, item + by));
			};

			return {
				capturesViewportInput: true,
				invalidate() {},
				render(width: number): string[] {
					const inner = width - 4;
					const height = Math.max(5, Math.floor(tui.terminal.rows * 0.8) - 4);
					const edge = theme.fg("borderAccent", "│");
					const rule = (l: string, r: string, title = "") => {
						const head = title ? `─ ${title} ` : "";
						return theme.fg("borderAccent", l + head + "─".repeat(Math.max(0, width - 2 - visibleWidth(head))) + r);
					};

					let body: string[];
					if (inner < NARROW) {
						const lines = side === "left" ? left(inner, height) : right(inner, height);
						body = Array.from({ length: height }, (_, i) => fit(lines[i] ?? "", inner));
					} else {
						const leftWidth = Math.min(48, Math.floor(inner * 0.4));
						const rightWidth = inner - leftWidth - 3;
						const l = left(leftWidth, height);
						const r = right(rightWidth, height);
						body = Array.from(
							{ length: height },
							(_, i) => `${fit(l[i] ?? "", leftWidth)} ${theme.fg("dim", "│")} ${fit(r[i] ?? "", rightWidth)}`,
						);
					}
					const jump =
						side === "left"
							? "enter continue branch"
							: items[item]?.who === "you"
								? "enter edit & retry"
								: "enter continue here";
					const back = previous ? "b jump back · " : "";
					const hint =
						words.length > 0 ? "e end · / edit search · esc clear search" : "e end · / search · r rename · esc close";
					search.focused = typing;
					const help = typing
						? fit(search.render(inner)[0], inner)
						: theme.fg("dim", fit(`↑↓ move · tab side · ${jump} · ${back}${hint}`, inner));
					const title = words.length > 0 ? `Search: ${words.join(" ")}` : `Branches (${branches.length})`;
					return [
						rule("╭", "╮", truncateToWidth(title, Math.max(1, width - 8), "…")),
						...[...body, help].map((line) => `${edge} ${line} ${edge}`),
						rule("╰", "╯"),
					].map((line) => truncateToWidth(line, width));
				},
				handleInput(data: string) {
					const arrow = keys.matches(data, "tui.select.up") || keys.matches(data, "tui.select.down");
					if (keys.matches(data, "tui.select.cancel")) {
						if (!typing && words.length === 0) return done(undefined);
						typing = false;
						search.setValue("");
						setQuery("");
						return tui.requestRender();
					}
					if (typing && !arrow) {
						if (keys.matches(data, "tui.select.confirm") || matchesKey(data, "tab")) {
							typing = false;
							if (words.length > 0 && items.length > 0) side = "right";
						} else {
							search.handleInput(data);
							setQuery(search.getValue());
						}
						return tui.requestRender();
					}
					if (data === "/") {
						typing = true;
						side = "left";
						return tui.requestRender();
					}
					if (keys.matches(data, "tui.select.confirm")) {
						const id = side === "left" ? rows[row]?.turns.at(-1)!.tip : items[item]?.id;
						return id ? finish("jump", id) : undefined;
					}
					if (data === "b" && previous) return finish("jump", previous.id);
					if (data === "r" && rows[row]) return finish("rename", rows[row].turns[0].entry.id);
					if (data === "e" && rows[row]) {
						// the end of the whole conversation, not of the search results
						search.setValue("");
						setQuery("");
						side = "right";
						item = items.length - 1;
						return tui.requestRender();
					}
					if (keys.matches(data, "tui.select.up") || data === "k") move(-1);
					else if (keys.matches(data, "tui.select.down") || data === "j") move(1);
					else if (keys.matches(data, "tui.select.pageUp")) move(-10);
					else if (keys.matches(data, "tui.select.pageDown")) move(10);
					else if (data === "g") move(-Infinity);
					else if (data === "G") move(Infinity);
					else if (matchesKey(data, "tab")) side = side === "left" ? "right" : "left";
					else if (matchesKey(data, "left") || data === "h") side = "left";
					else if (matchesKey(data, "right") || data === "l") side = "right";
					tui.requestRender();
				},
			};
		},
		{ overlay: true, overlayOptions: { width: "90%", maxHeight: "90%" } },
	);
}

type Summary = { summarize: boolean; customInstructions?: string };

/** The same questions /tree asks. Undefined means the user backed out. */
async function askSummary(pi: ExtensionAPI, ctx: ExtensionCommandContext): Promise<Summary | undefined> {
	if (pi.getSettings().branchSummary?.skipPrompt) return { summarize: false };
	while (true) {
		const choice = await ctx.ui.select("Summarize branch?", [
			"No summary",
			"Summarize",
			"Summarize with custom prompt",
		]);
		if (choice === undefined) return undefined;
		if (choice !== "Summarize with custom prompt") return { summarize: choice === "Summarize" };
		const customInstructions = await ctx.ui.editor("Custom summarization instructions");
		if (customInstructions !== undefined) return { summarize: true, customInstructions };
	}
}

async function jump(ctx: ExtensionCommandContext, id: string, summary: Summary): Promise<"done" | "aborted"> {
	let aborted = false;
	let cancelled = false;
	if (summary.summarize) {
		// an overlay, because closing any other custom view would undo the editor text set by the jump
		const error = await ctx.ui.custom<unknown>(
			(tui, theme, _keys, done) => {
				const loader = new BorderedLoader(tui, theme, "Summarizing branch...");
				loader.onAbort = () => {
					aborted = true;
					ctx.abort();
				};
				ctx.navigateTree(id, summary).then((result) => {
					cancelled = result.cancelled;
					done(undefined);
				}, done);
				return loader;
			},
			{ overlay: true, overlayOptions: { width: 60 } },
		);
		if (error) throw error;
	} else ({ cancelled } = await ctx.navigateTree(id, summary));

	if (cancelled) ctx.ui.notify(aborted ? "Branch summarization cancelled" : "Navigation cancelled", "info");
	return cancelled && aborted ? "aborted" : "done";
}

export default function (pi: ExtensionAPI) {
	// where the last jump started, also when it was made with /tree
	let previousId: string | null = null;
	pi.on("session_tree", (event) => {
		if (event.oldLeafId !== event.newLeafId) previousId = event.oldLeafId;
	});

	pi.registerCommand("branches", {
		description: "Browse the forks in this session as plain conversations",
		handler: async (_args, ctx) => {
			if (ctx.mode !== "tui") return;
			let last: Action | undefined;
			while (true) {
				const { roots, owner } = readTurns(ctx.sessionManager.getEntries());
				const branches = readBranches(roots);
				if (branches.length === 0) return ctx.ui.notify("Nothing here yet. Send a message first.", "info");

				const leaf = ctx.sessionManager.getLeafId();
				const here = leaf ? owner.get(leaf) : undefined;
				const active = branches.find((b) => here && b.turns.includes(here));
				const previousTurn = previousId ? owner.get(previousId) : undefined;
				const previous = previousId && previousTurn ? { id: previousId, turn: previousTurn } : undefined;
				const action = await show(ctx, branches, active, previous, last);
				if (!action) return;
				last = action;

				if (action.type === "rename") {
					const label = await ctx.ui.input(
						"Branch name (empty to clear):",
						ctx.sessionManager.getLabel(action.id) ?? "",
					);
					if (label !== undefined) pi.setLabel(action.id, label.trim() || undefined);
					continue;
				}
				// your own message is still a jump from here: it goes back in the editor
				if (action.id === leaf && here?.entry.id !== leaf) return ctx.ui.notify("You're already here.", "info");
				if (!ctx.isIdle())
					return ctx.ui.notify("The agent is still working. Stop it or wait before jumping.", "warning");
				const summary = await askSummary(pi, ctx);
				if (!summary) continue;
				try {
					if ((await jump(ctx, action.id, summary)) === "done") return;
				} catch (error) {
					return ctx.ui.notify(error instanceof Error ? error.message : String(error), "error");
				}
			}
		},
	});
}
