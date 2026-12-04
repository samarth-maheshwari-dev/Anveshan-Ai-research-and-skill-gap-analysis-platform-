package dev.anveshan.research.api;

import java.util.Optional;
import java.util.UUID;

/**
 * Career Roadmap runs for the Skill Proof Engine (TECHSPEC §14.1 step 1): a normal research run with the
 * {@code CAREER_ROADMAP} template, linked to a skill target. Ownership is checked in SQL; the daily run limit applies.
 */
public interface CareerResearch {

	/**
	 * Starts a run about the skills a {@code roleName} needs, linked to {@code skillTargetId}.
	 *
	 * @return the new run's id
	 * @throws dev.anveshan.llm.api.DailyLimitException     today's runs are used up
	 * @throws dev.anveshan.llm.api.NoModelForSlotException no AI is configured on this server
	 */
	UUID start(UUID ownerId, String roleName, UUID skillTargetId);

	/** Approves the plan of the owner's run when it waits for approval (target runs skip Plan Review). */
	void approvePlan(UUID ownerId, UUID runId);

	/** The run's status name (PLANNING … COMPLETED, FAILED, CANCELLED), or empty when it isn't the owner's. */
	Optional<String> status(UUID ownerId, UUID runId);

}
