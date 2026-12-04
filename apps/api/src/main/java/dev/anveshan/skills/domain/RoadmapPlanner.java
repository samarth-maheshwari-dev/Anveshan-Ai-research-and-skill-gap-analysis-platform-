package dev.anveshan.skills.domain;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Roadmap order (TECHSPEC §14.6, K.3 step 5): Kahn's topological sort over the prerequisite edges among the
 * target's skills; among skills that are ready at the same time, the bigger {@code gap × priority} goes first, then
 * the name. {@code stage} is the skill's depth (1 + the deepest prerequisite) — the roadmap's vertical steps.
 * A cycle is broken at its lowest-priority edge, which is reported. Pure: same input → same roadmap.
 */
public final class RoadmapPlanner {

	public record Node(UUID id, String name, int priority, int gap) {
	}

	/** {@code skill} needs {@code requires} first. */
	public record Edge(UUID skill, UUID requires) {
	}

	public record Step(UUID skillId, int stage, int position, List<UUID> prerequisites) {
	}

	public record Plan(List<Step> steps, List<Edge> brokenEdges) {
	}

	private RoadmapPlanner() {
	}

	public static Plan plan(List<Node> nodes, List<Edge> edges) {
		Map<UUID, Node> byId = new LinkedHashMap<>();
		nodes.forEach(n -> byId.put(n.id(), n));
		Set<Edge> live = new HashSet<>();
		for (Edge e : edges) {
			if (byId.containsKey(e.skill()) && byId.containsKey(e.requires()) && !e.skill().equals(e.requires())) {
				live.add(e);
			}
		}
		Comparator<Node> order = Comparator.<Node>comparingInt(n -> -n.gap() * n.priority())
				.thenComparing(Node::name, String.CASE_INSENSITIVE_ORDER).thenComparing(n -> n.id().toString());

		List<Edge> broken = new ArrayList<>();
		Set<UUID> done = new HashSet<>();
		Map<UUID, Integer> stage = new HashMap<>();
		List<Step> steps = new ArrayList<>();
		while (done.size() < byId.size()) {
			List<Node> ready = byId.values().stream().filter(n -> !done.contains(n.id()))
					.filter(n -> live.stream().noneMatch(e -> e.skill().equals(n.id()) && !done.contains(e.requires())))
					.sorted(order).toList();
			if (ready.isEmpty()) { // a cycle: drop the edge whose skill matters least, then try again
				Edge weakest = live.stream()
						.filter(e -> !done.contains(e.skill()) && !done.contains(e.requires()))
						.min(Comparator.<Edge>comparingInt(e -> byId.get(e.skill()).priority())
								.thenComparing(e -> byId.get(e.skill()).name())
								.thenComparing(e -> byId.get(e.requires()).name()))
						.orElseThrow();
				live.remove(weakest);
				broken.add(weakest);
				continue;
			}
			Node next = ready.get(0);
			List<UUID> prereqs = live.stream().filter(e -> e.skill().equals(next.id())).map(Edge::requires)
					.sorted(Comparator.comparing(id -> byId.get(id).name())).toList();
			int s = 1 + prereqs.stream().mapToInt(id -> stage.getOrDefault(id, 0)).max().orElse(0);
			stage.put(next.id(), s);
			done.add(next.id());
			steps.add(new Step(next.id(), s, steps.size() + 1, prereqs));
		}
		return new Plan(steps, broken);
	}

	/** A template proof task per category (K-FR-22) — code, not the model. */
	public static String proofTask(String skill, String category) {
		return switch (category == null ? "" : category) {
			case "LANGUAGE" -> "Solve 5 small problems in " + skill
					+ " (strings, lists, a class, error handling) and push them to a public GitHub repo with tests.";
			case "FRAMEWORK" -> "Build a small CRUD app with " + skill
					+ " (one resource, validation, one test) and push it to GitHub with a README.";
			case "FRONTEND" -> "Build one responsive page or component with " + skill
					+ " that loads data from a public API, and deploy it for free (GitHub Pages / Vercel).";
			case "MOBILE" -> "Build a two-screen app with " + skill + " that saves data locally; share the repo.";
			case "DATABASE" -> "Design 3 related tables in " + skill
					+ ", write 5 queries (a join, a group by, an index you can explain) and commit the SQL.";
			case "DEVOPS", "CLOUD" -> "Run one of your own projects with " + skill
					+ " and write down every step in the README so someone else can repeat it.";
			case "TOOL" -> "Use " + skill + " in one of your projects and show it in the repo (config, commits or a short demo).";
			case "CONCEPT" -> "Apply " + skill
					+ " in a small project and explain one design decision in the README in your own words.";
			case "DATA" -> "Analyse a public dataset with " + skill
					+ " in a notebook: one question, one chart, one honest conclusion.";
			case "DESIGN" -> "Design 3 screens of an app in " + skill + " and explain the choices you made.";
			case "BUSINESS" -> "Do a small real case on " + skill
					+ ": pick a real company or situation, write a one-page plan (goal, steps, numbers, risks) and share it.";
			case "DOMAIN" -> "Write a one-page note on " + skill
					+ " in your own words with two real examples, and explain how it changes a decision at work.";
			case "SOFT" ->"Give one real example of " + skill.toLowerCase(java.util.Locale.ROOT)
					+ " from a project or team (what happened, what you did, the result).";
			default -> "Use " + skill + " in a small project, push it to GitHub and explain what you built.";
		};
	}

}
