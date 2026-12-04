package dev.anveshan.skills.app;

import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Component;

import dev.anveshan.skills.domain.SkillNames;
import dev.anveshan.skills.infra.SkillStore;

/** Raw skill names → catalog skills (TECHSPEC §14.1 step 3); an unknown name becomes a new skill. */
@Component
class SkillCatalog {

	private final SkillStore store;

	SkillCatalog(SkillStore store) {
		this.store = store;
	}

	List<SkillNames.Named> named() {
		return store.catalog().stream().map(s -> new SkillNames.Named(s.id(), s.name(), s.aliases())).toList();
	}

	/** The catalog id for {@code raw}, adding the skill when nothing matches. {@code catalog} grows with it. */
	UUID resolve(String raw, List<SkillNames.Named> catalog) {
		return resolve(raw, null, catalog);
	}

	/** Categories a new skill may get from the AI; anything else becomes OTHER. */
	static final java.util.Set<String> CATEGORIES = java.util.Set.of("LANGUAGE", "FRAMEWORK", "FRONTEND", "MOBILE",
			"DATABASE", "DEVOPS", "CLOUD", "TOOL", "CONCEPT", "DATA", "DESIGN", "BUSINESS", "DOMAIN", "SOFT");

	/** As {@link #resolve(String, List)}; a new skill takes {@code category} when it is a known one. */
	UUID resolve(String raw, String category, List<SkillNames.Named> catalog) {
		var hit = SkillNames.match(raw, catalog);
		if (hit.isPresent()) {
			return hit.get();
		}
		String name = SkillNames.display(raw);
		String cat = category == null ? null : category.strip().toUpperCase(java.util.Locale.ROOT);
		boolean soft = "SOFT".equals(cat) || (cat == null && SkillNames.looksSoft(name));
		if (cat == null || !CATEGORIES.contains(cat)) {
			cat = soft ? "SOFT" : "OTHER";
		}
		boolean technical = !soft && !"BUSINESS".equals(cat) && !"DOMAIN".equals(cat);
		UUID id = store.insertSkill(name, cat, soft, technical);
		catalog.add(new SkillNames.Named(id, name, List.of()));
		return id;
	}

}
