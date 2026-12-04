package dev.anveshan.skills.web;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import dev.anveshan.shared.security.CurrentUser;
import dev.anveshan.shared.web.ApiException;
import dev.anveshan.skills.app.ProfileService;
import dev.anveshan.skills.app.ProfileService.ResumeResult;
import dev.anveshan.skills.app.TargetService;
import dev.anveshan.skills.app.TargetService.TargetSummary;
import dev.anveshan.skills.app.TargetService.TargetView;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Skill Proof Engine, P21 (TECHSPEC §8.5 "Skills"): target roles, self-ratings, resume. Thin: mapping only. */
@RestController
@RequestMapping("/api/v1/skills")
class SkillsController {

	record CreateTargetRequest(@NotBlank @Size(max = 120) String roleName) {
	}

	record TargetList(List<TargetSummary> items) {
	}

	/** {@code rating} 1–5; "Not at all" is DELETE. */
	record RatingRequest(Integer rating) {
	}

	private final TargetService targets;
	private final ProfileService profile;
	private final CurrentUser currentUser;

	SkillsController(TargetService targets, ProfileService profile, CurrentUser currentUser) {
		this.targets = targets;
		this.profile = profile;
		this.currentUser = currentUser;
	}

	@PostMapping("/targets")
	ResponseEntity<TargetSummary> createTarget(@Valid @RequestBody CreateTargetRequest req) {
		return ResponseEntity.status(HttpStatus.ACCEPTED).body(targets.create(currentUser.id(), req.roleName()));
	}

	@GetMapping("/targets")
	TargetList targets() {
		return new TargetList(targets.list(currentUser.id()));
	}

	@GetMapping("/targets/{id}")
	TargetView target(@PathVariable UUID id) {
		return targets.get(currentUser.id(), id);
	}

	@DeleteMapping("/targets/{id}")
	ResponseEntity<Void> deleteTarget(@PathVariable UUID id) {
		targets.delete(currentUser.id(), id);
		return ResponseEntity.noContent().build();
	}

	@PostMapping("/targets/{id}/retry")
	ResponseEntity<TargetSummary> retry(@PathVariable UUID id) {
		return ResponseEntity.status(HttpStatus.ACCEPTED).body(targets.retry(currentUser.id(), id));
	}

	@PutMapping("/{skillId}/rating")
	ResponseEntity<Void> rate(@PathVariable UUID skillId, @RequestBody RatingRequest req) {
		profile.rate(currentUser.id(), skillId, req.rating());
		return ResponseEntity.noContent().build();
	}

	@DeleteMapping("/{skillId}/rating")
	ResponseEntity<Void> clearRating(@PathVariable UUID skillId) {
		profile.clearRating(currentUser.id(), skillId);
		return ResponseEntity.noContent().build();
	}

	@PostMapping(path = "/resume", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
	ResumeResult uploadResume(@RequestPart("file") MultipartFile file) {
		try {
			return profile.uploadResume(currentUser.id(), file.getOriginalFilename(), file.getContentType(),
					file.getBytes());
		}
		catch (IOException e) {
			throw ApiException.badRequest("The file could not be read.");
		}
	}

	@DeleteMapping("/resume")
	ResponseEntity<Void> deleteResume() {
		profile.deleteResume(currentUser.id());
		return ResponseEntity.noContent().build();
	}

}
