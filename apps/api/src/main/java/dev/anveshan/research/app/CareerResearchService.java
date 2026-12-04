package dev.anveshan.research.app;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;

import dev.anveshan.research.api.CareerResearch;
import dev.anveshan.research.domain.ResearchEnums.RunStatus;
import dev.anveshan.research.domain.RunOptions.Depth;
import dev.anveshan.research.infra.RunStore;

/** {@link CareerResearch} on top of the normal run flow: same validation, limits, plan and steps as any run. */
@Service
class CareerResearchService implements CareerResearch {

	static final String TEMPLATE = "CAREER_ROADMAP";

	private final RunService runs;
	private final PlanService plans;
	private final RunStore store;

	CareerResearchService(RunService runs, PlanService plans, RunStore store) {
		this.runs = runs;
		this.plans = plans;
		this.store = store;
	}

	@Override
	public UUID start(UUID ownerId, String roleName, UUID skillTargetId) {
		String topic = "Skills, tools and levels employers expect from a " + roleName.strip()
				+ " today, and how to prove them";
		RunConfig options = new RunConfig(null, null, Depth.QUICK, null, null, null, null, null, null, null, null,
				TEMPLATE, null,
				"List concrete technical and soft skills with the level expected (beginner to expert) and how often "
						+ "job descriptions ask for each. Prefer real job postings and official roadmaps.",
				null, null);
		UUID runId = runs.create(ownerId, new RunService.CreateCommand(topic, options), null).run().id();
		store.linkSkillTarget(ownerId, runId, skillTargetId);
		return runId;
	}

	@Override
	public void approvePlan(UUID ownerId, UUID runId) {
		store.findOwned(ownerId, runId).filter(r -> r.status() == RunStatus.AWAITING_APPROVAL)
				.ifPresent(r -> plans.approve(ownerId, runId, r.version()));
	}

	@Override
	public Optional<String> status(UUID ownerId, UUID runId) {
		return store.findOwned(ownerId, runId).map(r -> r.status().name());
	}

}
